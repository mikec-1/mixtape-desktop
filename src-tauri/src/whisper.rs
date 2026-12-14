// Whisper tiny, for remixes the lyrics can't be fit to: what's sung, roughly, and when, so lyrics.ts can
// find which sections of the real lyrics those are. The words it hears are never shown.

use crate::align::{decode_pcm, fetch, is_cancelled, unpack, ACTIVE_GEN, BUSY};
use ort::session::builder::GraphOptimizationLevel;
use ort::session::Session;
use ort::value::Tensor;
use serde::{Deserialize, Serialize};
use std::sync::atomic::Ordering;
use std::sync::Mutex;
use tauri::ipc::Request;
use tauri::{AppHandle, Runtime};

const BASE: &str = "https://huggingface.co/Xenova/whisper-tiny/resolve/main/";
const RATE: usize = 16_000;
const N_FFT: usize = 400;
const HOP: usize = 160;
const MELS: usize = 80;
const FRAMES: usize = 3000; // 30 s
const CHUNK: usize = RATE * 30;
const EOT: i64 = 50257;
const SOT: i64 = 50258;
const LANGS: std::ops::Range<i64> = 50259..50358;
const TRANSCRIBE: i64 = 50359;
const TS: i64 = 50364; // <|0.00|>, then one a 20 ms step to <|30.00|>
const MAX_TOKENS: usize = 224;

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct WhisperSegment {
    start: f32,
    end: f32,
    text: String,
}

#[derive(Deserialize)]
struct Payload {
    #[serde(default, rename = "gen")]
    generation: Option<u64>,
    #[serde(default)]
    format: Option<String>,
}

struct Model {
    encoder: Session,
    decoder: Session,
    vocab: Vec<String>,
}

static MODEL: Mutex<Option<Model>> = Mutex::new(None);

/// What's sung in the song (16 kHz mono, same body layout as align_words), a segment at a time.
#[tauri::command]
pub async fn transcribe_segments<R: Runtime>(app: AppHandle<R>, request: Request<'_>) -> Result<Vec<WhisperSegment>, String> {
    let (meta, raw) = unpack(&request)?;
    let Payload { generation, format } = serde_json::from_slice(meta).map_err(|e| e.to_string())?;
    if let Some(g) = generation {
        ACTIVE_GEN.fetch_max(g, Ordering::Relaxed);
    }
    if is_cancelled(generation) {
        return Err("cancelled".into());
    }
    let pcm = decode_pcm(raw, format.as_deref());
    let _busy = BUSY.lock().await;
    if is_cancelled(generation) {
        return Err("cancelled".into());
    }
    let encoder = fetch(&app, &format!("{BASE}onnx/encoder_model_quantized.onnx"), "whisper-tiny-encoder-int8.onnx").await?;
    let decoder = fetch(&app, &format!("{BASE}onnx/decoder_model_quantized.onnx"), "whisper-tiny-decoder-int8.onnx").await?;
    let tokenizer = fetch(&app, &format!("{BASE}tokenizer.json"), "whisper-tiny-tokenizer.json").await?;
    if is_cancelled(generation) {
        return Err("cancelled".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        if is_cancelled(generation) {
            return Err("cancelled".into());
        }
        let mut model = MODEL.lock().unwrap_or_else(|e| e.into_inner());
        if model.is_none() {
            let env = crate::align::env()?;
            let threads = std::thread::available_parallelism().map(|n| (n.get() / 2).clamp(2, 4)).unwrap_or(2);
            let open = |path: &std::path::Path| -> Result<Session, String> {
                Session::builder(&env)
                    .map_err(|e| e.to_string())?
                    .with_optimization_level(GraphOptimizationLevel::Level3)
                    .map_err(|e| e.to_string())?
                    .with_intra_threads(threads)
                    .map_err(|e| e.to_string())?
                    .commit_from_file(path)
                    .map_err(|e| {
                        let _ = std::fs::remove_file(path);
                        e.to_string()
                    })
            };
            let vocab = vocab(&std::fs::read_to_string(&tokenizer).map_err(|e| e.to_string())?)?;
            *model = Some(Model { encoder: open(&encoder)?, decoder: open(&decoder)?, vocab });
        }
        let model = model.as_mut().unwrap();
        let mut out = Vec::new();
        for (i, chunk) in pcm.chunks(CHUNK).enumerate() {
            if is_cancelled(generation) {
                return Err("cancelled".into());
            }
            if chunk.len() < RATE / 2 {
                break;
            }
            let tokens = listen(model, chunk, generation)?;
            out.extend(segments(&tokens, &model.vocab, (i * 30) as f32, chunk.len() as f32 / RATE as f32));
        }
        Ok(out)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// The tokens Whisper hears in up to 30 s, greedily, with timestamps.
fn listen(model: &mut Model, chunk: &[f32], generation: Option<u64>) -> Result<Vec<i64>, String> {
    let out = model
        .encoder
        .run(ort::inputs![Tensor::from_array(([1usize, MELS, FRAMES], mel(chunk).into_boxed_slice())).map_err(|e| e.to_string())?])
        .map_err(|e| e.to_string())?;
    let (shape, hidden) = out[0].try_extract_tensor::<f32>().map_err(|e| e.to_string())?;
    let (shape, hidden): (Vec<usize>, Vec<f32>) = (shape.iter().map(|&d| d as usize).collect(), hidden.to_vec());
    drop(out);
    let enc = Tensor::from_array((shape, hidden.into_boxed_slice())).map_err(|e| e.to_string())?;
    let mut step = |ids: &[i64]| -> Result<Vec<f32>, String> {
        let out = model
            .decoder
            .run(ort::inputs![
                "input_ids" => Tensor::from_array(([1usize, ids.len()], ids.to_vec().into_boxed_slice())).map_err(|e| e.to_string())?,
                "encoder_hidden_states" => &enc,
            ])
            .map_err(|e| e.to_string())?;
        let (s, logits) = out[0].try_extract_tensor::<f32>().map_err(|e| e.to_string())?;
        let v = s[2] as usize;
        Ok(logits[logits.len() - v..].to_vec())
    };
    if is_cancelled(generation) {
        return Err("cancelled".into());
    }
    // The language first: whichever language token it likes most.
    let first = step(&[SOT])?;
    let lang = LANGS.max_by(|&a, &b| first[a as usize].total_cmp(&first[b as usize])).unwrap_or(LANGS.start);
    let mut ids = vec![SOT, lang, TRANSCRIBE];
    let begin = ids.len();
    while ids.len() - begin < MAX_TOKENS {
        if is_cancelled(generation) {
            return Err("cancelled".into());
        }
        let next = pick(step(&ids)?, &ids[begin..]);
        if next == EOT {
            break;
        }
        ids.push(next);
    }
    Ok(ids.split_off(begin))
}

/// The next token, kept to Whisper's timestamp rules: text comes between a pair of timestamps, which never go back.
fn pick(mut logits: Vec<f32>, seq: &[i64]) -> i64 {
    let ts = TS as usize;
    let (ninf, len) = (f32::NEG_INFINITY, logits.len());
    logits[SOT as usize..ts].fill(ninf); // the prompt's special tokens and <|notimestamps|>
    let last_ts = seq.last().is_some_and(|&t| t >= TS);
    let before_ts = seq.len() < 2 || seq[seq.len() - 2] >= TS;
    if last_ts {
        if before_ts {
            logits[ts..].fill(ninf);
        } else {
            logits[..EOT as usize].fill(ninf);
        }
    }
    if let Some(&last) = seq.iter().rev().find(|&&t| t >= TS) {
        let from = if last_ts && !before_ts { last } else { last + 1 };
        logits[ts..(from as usize).min(len)].fill(ninf);
    }
    if seq.is_empty() {
        logits[..ts].fill(ninf);
    }
    // A timestamp whenever all of them together are likelier than any one word.
    let max = logits.iter().cloned().fold(ninf, f32::max);
    let sum = logits.iter().map(|x| (x - max).exp()).sum::<f32>().ln() + max;
    let ts_sum = logits[ts..].iter().map(|x| (x - max).exp()).sum::<f32>().ln() + max;
    if ts_sum - sum > logits[..ts].iter().cloned().fold(ninf, f32::max) - sum {
        logits[..ts].fill(ninf);
    }
    logits.iter().enumerate().max_by(|a, b| a.1.total_cmp(b.1)).map_or(EOT, |(i, _)| i as i64)
}

/// `<|a|> words <|b|>` pairs as segments, `offset` seconds into the song; a last one cut off ends at `length`.
fn segments(tokens: &[i64], vocab: &[String], offset: f32, length: f32) -> Vec<WhisperSegment> {
    let mut out = Vec::new();
    let (mut start, mut text): (Option<f32>, Vec<i64>) = (None, Vec::new());
    for &t in tokens {
        if t >= TS {
            let at = (t - TS) as f32 * 0.02;
            match start {
                Some(s) if !text.is_empty() => {
                    out.push(WhisperSegment { start: offset + s, end: offset + at, text: decode(vocab, &text).trim().to_string() });
                    text.clear();
                    start = None;
                }
                _ => start = Some(at),
            }
        } else if t < EOT {
            text.push(t);
        }
    }
    if let (Some(s), false) = (start, text.is_empty()) {
        out.push(WhisperSegment { start: offset + s, end: offset + length, text: decode(vocab, &text).trim().to_string() });
    }
    out.retain(|s| !s.text.is_empty());
    out
}

/// GPT-2 spells each byte as a printable character; this undoes that, so German and Russian come back whole.
fn decode(vocab: &[String], ids: &[i64]) -> String {
    let mut back = [0u8; 512];
    for (b, c) in byte_chars().into_iter().enumerate() {
        back[c as usize] = b as u8;
    }
    let bytes: Vec<u8> = ids.iter().filter_map(|&i| vocab.get(i as usize)).flat_map(|w| w.chars()).filter_map(|c| back.get(c as usize).copied()).collect();
    String::from_utf8_lossy(&bytes).into_owned()
}

/// The character GPT-2 writes for each byte.
fn byte_chars() -> Vec<char> {
    let printable = |b: usize| (b'!' as usize..=b'~' as usize).contains(&b) || (0xA1..=0xAC).contains(&b) || (0xAE..=0xFF).contains(&b);
    let mut next = 256;
    (0..256)
        .map(|b| {
            if printable(b) {
                char::from_u32(b as u32).unwrap()
            } else {
                next += 1;
                char::from_u32(next - 1).unwrap()
            }
        })
        .collect()
}

/// Each token's text by id, from tokenizer.json.
fn vocab(json: &str) -> Result<Vec<String>, String> {
    let v: serde_json::Value = serde_json::from_str(json).map_err(|e| e.to_string())?;
    let map = v["model"]["vocab"].as_object().ok_or("no vocab")?;
    let mut out = vec![String::new(); map.len().max(EOT as usize)];
    for (word, id) in map {
        if let Some(id) = id.as_u64().map(|i| i as usize).filter(|&i| i < out.len()) {
            out[id] = word.clone();
        }
    }
    Ok(out)
}

/// Whisper's log-Mel spectrogram of up to 30 s: 80 bands by 3000 frames of 10 ms, band after band.
fn mel(audio: &[f32]) -> Vec<f32> {
    let bins = N_FFT / 2 + 1;
    let window: Vec<f32> = (0..N_FFT).map(|n| 0.5 - 0.5 * (std::f32::consts::TAU * n as f32 / N_FFT as f32).cos()).collect();
    let (cos_base, sin_base): (Vec<f32>, Vec<f32>) = (0..N_FFT).map(|k| (std::f32::consts::TAU * k as f32 / N_FFT as f32).sin_cos()).map(|(s, c)| (c, s)).unzip();
    let mut cos_table = vec![0.0f32; bins * N_FFT];
    let mut sin_table = vec![0.0f32; bins * N_FFT];
    for k in 0..bins {
        let row = k * N_FFT;
        for n in 0..N_FFT {
            let j = (k * n) % N_FFT;
            cos_table[row + n] = cos_base[j];
            sin_table[row + n] = sin_base[j];
        }
    }
    // 30 s, centred: reflected half a window either end.
    let mut padded = vec![0.0f32; CHUNK + N_FFT];
    let half = N_FFT / 2;
    padded[half..half + audio.len().min(CHUNK)].copy_from_slice(&audio[..audio.len().min(CHUNK)]);
    for i in 0..half {
        padded[half - 1 - i] = padded[half + 1 + i];
        padded[half + CHUNK + i] = padded[half + CHUNK - 2 - i];
    }
    let filters = filters(bins);
    let mut out = vec![0.0f32; MELS * FRAMES];
    let mut x = vec![0.0f32; N_FFT];
    let mut power = vec![0.0f32; bins];
    for f in 0..FRAMES {
        let frame = &padded[f * HOP..f * HOP + N_FFT];
        if frame.iter().all(|&s| s == 0.0) {
            continue; // silence (and the padding after a short clip) is all zero
        }
        for n in 0..N_FFT {
            x[n] = frame[n] * window[n];
        }
        for k in 0..bins {
            let cs = &cos_table[k * N_FFT..(k + 1) * N_FFT];
            let sn = &sin_table[k * N_FFT..(k + 1) * N_FFT];
            let (mut re, mut im) = (0.0f32, 0.0f32);
            for n in 0..N_FFT {
                re += x[n] * cs[n];
                im -= x[n] * sn[n];
            }
            power[k] = re * re + im * im;
        }
        for m in 0..MELS {
            out[m * FRAMES + f] = filters[m * bins..(m + 1) * bins].iter().zip(&power).map(|(w, p)| w * p).sum();
        }
    }
    for v in out.iter_mut() {
        *v = v.max(1e-10).log10();
    }
    let top = out.iter().cloned().fold(f32::NEG_INFINITY, f32::max);
    for v in out.iter_mut() {
        *v = (v.max(top - 8.0) + 4.0) / 4.0;
    }
    out
}

/// Slaney-style Mel filterbank (as librosa and Whisper make it), 0–8 kHz.
fn filters(bins: usize) -> Vec<f32> {
    const SP: f32 = 200.0 / 3.0;
    let step = 6.4f32.ln() / 27.0;
    let to_mel = |hz: f32| if hz >= 1000.0 { 15.0 + (hz / 1000.0).ln() / step } else { hz / SP };
    let to_hz = |m: f32| if m >= 15.0 { 1000.0 * (step * (m - 15.0)).exp() } else { m * SP };
    let top = to_mel(RATE as f32 / 2.0);
    let points: Vec<f32> = (0..MELS + 2).map(|i| to_hz(top * i as f32 / (MELS + 1) as f32)).collect();
    let mut out = vec![0.0f32; MELS * bins];
    for m in 0..MELS {
        let norm = 2.0 / (points[m + 2] - points[m]);
        for k in 0..bins {
            let hz = k as f32 * RATE as f32 / N_FFT as f32;
            let lower = (hz - points[m]) / (points[m + 1] - points[m]);
            let upper = (points[m + 2] - hz) / (points[m + 2] - points[m + 1]);
            out[m * bins + k] = lower.min(upper).max(0.0) * norm;
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mel_is_80_by_3000_and_silence_is_flat() {
        let silent = mel(&vec![0.0; RATE]);
        assert_eq!(silent.len(), MELS * FRAMES);
        assert!(silent.iter().all(|&v| (v + 1.5).abs() < 1e-6)); // log10(1e-10) = -10, so (-10 + 4) / 4
        // A 440 Hz tone is loudest in a low band, and only where it plays.
        let tone: Vec<f32> = (0..RATE).map(|i| (std::f32::consts::TAU * 440.0 * i as f32 / RATE as f32).sin()).collect();
        let m = mel(&tone);
        let loudest = (0..MELS).max_by(|&a, &b| m[a * FRAMES + 50].total_cmp(&m[b * FRAMES + 50])).unwrap();
        assert!((5..15).contains(&loudest), "band {loudest}");
        assert!(m[loudest * FRAMES + 50] > m[loudest * FRAMES + 500]);
    }

    #[test]
    fn filterbank_is_slaney() {
        let f = filters(201);
        assert!(f.iter().all(|&w| w >= 0.0));
        assert!((0..MELS).all(|m| f[m * 201..(m + 1) * 201].iter().any(|&w| w > 0.0)), "every band hears something");
    }

    #[test]
    fn decodes_gpt2_bytes_in_any_language() {
        let chars = byte_chars();
        let spell = |s: &str| s.bytes().map(|b| chars[b as usize]).collect::<String>();
        assert_eq!(spell(" hi"), "Ġhi");
        let vocab: Vec<String> = [" Привет", " Grüße", ",", " yeah"].iter().map(|w| spell(w)).collect();
        assert_eq!(decode(&vocab, &[0, 2, 1, 3]), " Привет, Grüße yeah");
        // A letter split across two tokens still comes back whole.
        let ü = "ü".as_bytes();
        let split = vec![chars[ü[0] as usize].to_string(), chars[ü[1] as usize].to_string()];
        assert_eq!(decode(&split, &[0, 1]), "ü");
    }

    #[test]
    fn pairs_timestamps_into_segments() {
        let chars = byte_chars();
        let vocab: Vec<String> = [" la", " da"].iter().map(|w| w.bytes().map(|b| chars[b as usize]).collect()).collect();
        let tokens = [TS, 0, 1, TS + 100, TS + 150, 1, TS + 200, TS + 300, 0];
        assert_eq!(
            segments(&tokens, &vocab, 30.0, 29.0),
            vec![
                WhisperSegment { start: 30.0, end: 32.0, text: "la da".into() },
                WhisperSegment { start: 33.0, end: 34.0, text: "da".into() },
                WhisperSegment { start: 36.0, end: 59.0, text: "la".into() },
            ]
        );
    }

    #[test]
    fn keeps_to_timestamp_rules() {
        let mut logits = vec![0.0f32; 51865];
        logits[100] = 5.0; // a word it likes
        assert!(pick(logits.clone(), &[]) >= TS, "starts on a timestamp");
        assert_eq!(pick(logits.clone(), &[TS]), 100, "then words");
        let mut intro = vec![0.0f32; 51865];
        intro[TS as usize + 500] = 10.0; // first singing 10 s into a chunk with an instrumental intro
        assert_eq!(pick(intro, &[]), TS + 500, "allows initial timestamps after 1.0 s");
        let mut ts = logits.clone();
        ts[TS as usize + 10] = 50.0;
        ts[TS as usize + 25] = 40.0;
        ts[TS as usize + 30] = 30.0;
        assert_eq!(pick(ts.clone(), &[TS + 20, 100]), TS + 25, "never back in time");
        assert_eq!(pick(ts, &[TS, 100, TS + 30]), TS + 30, "a segment's end is the next one's start");
    }

    // The real model: WHISPER_DIR=folder with the three files, ALIGN_WAV=speech.wav (16 kHz f32)
    // cargo test --lib whisper::tests::real_speech -- --ignored --nocapture
    #[test]
    #[ignore]
    fn real_speech() {
        let dir = std::path::PathBuf::from(std::env::var("WHISPER_DIR").unwrap());
        let wav = std::fs::read(std::env::var("ALIGN_WAV").unwrap()).unwrap();
        let data = wav.windows(4).position(|w| w == b"data").unwrap() + 8;
        let pcm: Vec<f32> = wav[data..].chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect();
        let env = crate::align::env().unwrap();
        let open = |f: &str| Session::builder(&env).unwrap().commit_from_file(dir.join(f)).unwrap();
        let vocab = vocab(&std::fs::read_to_string(dir.join("tokenizer.json")).unwrap()).unwrap();
        let mut model = Model { encoder: open("encoder_model_quantized.onnx"), decoder: open("decoder_model_quantized.onnx"), vocab };
        let at = std::time::Instant::now();
        let tokens = listen(&mut model, &pcm[..pcm.len().min(CHUNK)], None).unwrap();
        let got = segments(&tokens, &model.vocab, 0.0, pcm.len() as f32 / RATE as f32);
        println!("{got:#?} in {:?}", at.elapsed());
        assert!(!got.is_empty());
    }
}
