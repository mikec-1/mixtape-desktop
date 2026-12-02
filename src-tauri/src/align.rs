//! Word timings from the song itself (lyrics.ts useAligned): each line's words are pinned to the audio
//! inside the line's own time by forced alignment, which finds where a speech model hears each letter
//! when it already knows the words. The model (wav2vec2, English letters, 95 MB) is fetched the first
//! time it's needed and kept in the app's data folder. The whole song is heard once, and the lyrics are
//! first slid as one to where they fit (they're often timed to another upload).

use ort::session::builder::GraphOptimizationLevel;
use ort::session::Session;
use ort::value::Tensor;
use serde::Deserialize;
use std::collections::VecDeque;
use std::io::Write;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, LazyLock, Mutex};
use tauri::ipc::{InvokeBody, Request};
use tauri::{AppHandle, Manager, Runtime};

const MODEL: &str = "https://huggingface.co/Xenova/wav2vec2-base-960h/resolve/main/onnx/model_quantized.onnx";
const RATE: f32 = 16_000.0;
const MAX_META_BYTES: usize = 4_000_000;
const MAX_PCM_SAMPLES: usize = 16_000 * 1200; // 20 minutes
const MAX_PATH_CELLS: usize = 1_000_000;
const BLANK: usize = 0;
const SPACE: usize = 4; // "|", between words
// The model's letters, in its vocabulary's order from id 5.
const LETTERS: &[u8] = b"ETAONIHSRDLUMWCFGYPBVK'XJQZ";
const LETTER_LUT: [u8; 256] = {
    let mut t = [0u8; 256];
    let mut i = 0usize;
    while i < LETTERS.len() {
        t[LETTERS[i] as usize] = (i + 5) as u8;
        i += 1;
    }
    t
};
// A line whose letters the model hears this badly on average (log probability) wasn't found: it keeps the estimate.
const WORST: f32 = -6.0;
// Acoustic emission onset lead (s) with full CTC token spans (positive pulls highlights slightly earlier so lyrics feel responsive).
const LEAD: f32 = 0.18;
// After a pause this long (s), a word uses AFTER_PAUSE instead of LEAD so it doesn't light early during silence.
const PAUSE: f32 = 0.5;
const AFTER_PAUSE: f32 = 0.10;
// Maximum distance after a word's last letter that a trailing space token may extend its end (prevents hanging words across pauses).
const MAX_SPACE_TAIL: f32 = 0.35;
// The most a word's letters can sit apart (s) before earlier noise is trimmed.
const GAP: f32 = 0.85;
// Extra padding (s) either side of a line's timestamps when aligning its words vs scoring global slide.
const PAD: f32 = 0.6;
const PAD_FIT: f32 = 0.3;
// One frame of the model's output (s): it hears 320 samples at a time.
const FRAME: f32 = 0.02;
// Lyrics can be off from the song by a few seconds (timed to another upload, or an intro cut), so they're
// tried this far either way (s) and slid to where their lines fit the singing best.
const SLIDE: f32 = 8.0;
// How much better (log probability a letter) another copy of the lyrics has to fit the song to be taken instead.
const BETTER: f32 = 1.0;

/// Contiguous frame-major log-probabilities (`[frames, vocab]`).
#[derive(Clone)]
struct LogProbs {
    data: Vec<f32>,
    frames: usize,
    vocab: usize,
}

impl LogProbs {
    #[inline]
    fn frame(&self, t: usize) -> &[f32] {
        let start = t * self.vocab;
        &self.data[start..start + self.vocab]
    }
    #[inline]
    fn is_empty(&self) -> bool {
        self.frames == 0
    }
}

/// A line to time: from start to end (seconds), each word/syllable as the model's letters (A–Z and ', with optional trailing space for word breaks).
#[derive(Clone, Deserialize)]
pub struct Line {
    start: f32,
    end: f32,
    words: Vec<String>,
}

#[derive(Deserialize)]
struct AlignPayload {
    lines: Vec<Line>,
    alt: Option<Vec<Line>>,
    #[serde(default)]
    slide_only: bool,
    #[serde(default, rename = "gen")]
    generation: Option<u64>,
    #[serde(default)]
    format: Option<String>,
    #[serde(default)]
    sample_only: bool,
}

struct PreparedLine {
    start: f32,
    end: f32,
    tokens: Vec<usize>,
}

#[derive(Default)]
struct FitScratch {
    prev: Vec<f32>,
    curr: Vec<f32>,
}

static SESSION: Mutex<Option<(Session, ort::environment::Environment)>> = Mutex::new(None);
// One song at a time, so the model downloads once and alignment never fights the music for the CPU.
static BUSY: LazyLock<tauri::async_runtime::Mutex<()>> = LazyLock::new(Default::default);
// Cache last 2 full songs' log-probabilities so judge() + align() reuse a single ONNX pass.
static LAST_LP: LazyLock<Mutex<VecDeque<(u64, Arc<LogProbs>)>>> = LazyLock::new(Default::default);
static ACTIVE_GEN: AtomicU64 = AtomicU64::new(0);
static HTTP: LazyLock<reqwest::Client> = LazyLock::new(|| {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(120))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new())
});

#[inline]
fn is_cancelled(generation: Option<u64>) -> bool {
    generation.is_some_and(|g| g < ACTIVE_GEN.load(Ordering::Relaxed))
}

#[tauri::command]
pub fn cancel_align(generation: u64) {
    ACTIVE_GEN.fetch_max(generation, Ordering::Relaxed);
}

fn hash_pcm(pcm: &[f32]) -> u64 {
    let mut h = 0xcbf29ce484222325u64 ^ (pcm.len() as u64);
    let step = (pcm.len() / 2048).max(1);
    for &s in pcm.iter().step_by(step) {
        let bits = if s == 0.0 { 0 } else { s.to_bits() };
        h ^= bits as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    h
}

fn cached_lp(key: u64) -> Option<Arc<LogProbs>> {
    LAST_LP.lock().ok()?.iter().find(|(k, _)| *k == key).map(|(_, v)| Arc::clone(v))
}

fn store_lp(key: u64, lp: Arc<LogProbs>) {
    if let Ok(mut q) = LAST_LP.lock() {
        q.retain(|(k, _)| *k != key);
        if q.len() >= 2 {
            q.pop_front();
        }
        q.push_back((key, lp));
    }
}

fn decode_pcm(bytes: &[u8], format: Option<&str>) -> Vec<f32> {
    if format == Some("i16") {
        let count = (bytes.len() / 2).min(MAX_PCM_SAMPLES);
        bytes[..count * 2]
            .chunks_exact(2)
            .map(|b| i16::from_le_bytes([b[0], b[1]]) as f32 / 32768.0)
            .collect()
    } else {
        let count = (bytes.len() / 4).min(MAX_PCM_SAMPLES);
        bytes[..count * 4]
            .chunks_exact(4)
            .map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]]))
            .collect()
    }
}

/// Body layout: `[u32_le meta_len][utf8 JSON { lines, alt?, slide_only?, gen?, format?, sample_only? }][16 kHz mono pcm bytes]`.
/// Comes back as how far the lyrics sit from the song (s, positive: the song is later), each line's
/// words' `(start, end)` in the lyrics' own time, or `None` where it couldn't be found, and whether those
/// are the other copy's, as the song fit it clearly better.
#[tauri::command]
pub async fn align_words<R: Runtime>(app: AppHandle<R>, request: Request<'_>) -> Result<(f32, Vec<Option<Vec<(f32, f32)>>>, bool), String> {
    let InvokeBody::Raw(bytes) = request.body() else { return Err("no audio".into()) };
    if bytes.len() < 4 {
        return Err("missing alignment metadata".into());
    }
    let meta_len = u32::from_le_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]) as usize;
    if meta_len > MAX_META_BYTES || 4usize.saturating_add(meta_len) > bytes.len() {
        return Err("invalid alignment metadata".into());
    }
    let AlignPayload { lines, alt, slide_only, generation, format, sample_only } =
        serde_json::from_slice(&bytes[4..4 + meta_len]).map_err(|e| e.to_string())?;
    if let Some(g) = generation {
        ACTIVE_GEN.fetch_max(g, Ordering::Relaxed);
    }
    if is_cancelled(generation) {
        return Err("cancelled".into());
    }
    let pcm = decode_pcm(&bytes[4 + meta_len..], format.as_deref());
    let _busy = BUSY.lock().await;
    if is_cancelled(generation) {
        return Err("cancelled".into());
    }
    let path = model(&app).await?;
    if is_cancelled(generation) {
        return Err("cancelled".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        if is_cancelled(generation) {
            return Err("cancelled".into());
        }
        let mut session = SESSION.lock().unwrap_or_else(|e| e.into_inner()); // one song failing mid-run leaves the model usable
        if session.is_none() {
            let env = ort::init().build().map_err(|e| e.to_string())?;
            let threads = std::thread::available_parallelism().map(|n| (n.get() / 2).clamp(2, 4)).unwrap_or(2);
            let mut builder = Session::builder(&env)
                .map_err(|e| e.to_string())?
                .with_optimization_level(GraphOptimizationLevel::Level3)
                .map_err(|e| e.to_string())?
                .with_intra_threads(threads)
                .map_err(|e| e.to_string())?;
            let committed = match builder.commit_from_file(&path) {
                Ok(s) => s,
                Err(e) => {
                    let _ = std::fs::remove_file(&path);
                    return Err(e.to_string());
                }
            };
            *session = Some((committed, env));
        }
        let (session, _) = session.as_mut().unwrap();
        let pcm_key = hash_pcm(&pcm);
        if slide_only && sample_only && cached_lp(pcm_key).is_none() {
            let (sampled_lines, sampled_lp) = hear_sampled(session, &pcm, &lines, generation)?;
            let by = if sampled_lines.len() >= 2 && !sampled_lp.is_empty() {
                slide(&sampled_lp, &sampled_lines)
            } else {
                0.0
            };
            return Ok((by, Vec::new(), false));
        }
        let lp = match cached_lp(pcm_key) {
            Some(hit) => hit,
            None => {
                let heard = Arc::new(hear_all(session, &pcm, generation)?);
                if !heard.is_empty() {
                    store_lp(pcm_key, Arc::clone(&heard));
                }
                heard
            }
        };
        if is_cancelled(generation) {
            return Err("cancelled".into());
        }
        let by = slide(&lp, &lines);
        if slide_only {
            return Ok((by, Vec::new(), false));
        }
        let (lines, by, other) = match alt {
            Some(alt) => {
                let alt_by = slide(&lp, &alt);
                if per_letter(&lp, &alt, alt_by) - per_letter(&lp, &lines, by) > BETTER { (alt, alt_by, true) } else { (lines, by, false) }
            }
            None => (lines, by, false),
        };
        Ok((by, lines.iter().map(|l| align(&lp, l, by)).collect(), other))
    })
    .await
    .map_err(|e| e.to_string())?
}

async fn model<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("models");
    let path = dir.join("wav2vec2-base-960h-int8.onnx");
    if path.exists() {
        return Ok(path);
    }
    let mut resp = HTTP.get(MODEL).send().await.and_then(|r| r.error_for_status()).map_err(|e| e.to_string())?;
    let (tx, rx) = std::sync::mpsc::sync_channel::<Vec<u8>>(4);
    let tmp = dir.join(format!("wav2vec2-base-960h-int8.onnx.part.{}", std::process::id()));
    let path_out = path.clone();
    let dir_out = dir.clone();
    let writer = tauri::async_runtime::spawn_blocking(move || -> Result<(), String> {
        std::fs::create_dir_all(&dir_out).map_err(|e| e.to_string())?;
        let mut f = std::fs::File::create(&tmp).map_err(|e| e.to_string())?;
        let res = (|| {
            while let Ok(chunk) = rx.recv() {
                if chunk.is_empty() {
                    f.flush().map_err(|e| e.to_string())?;
                    return std::fs::rename(&tmp, &path_out).map_err(|e| e.to_string());
                }
                f.write_all(&chunk).map_err(|e| e.to_string())?;
            }
            Err("model download aborted".into())
        })();
        if res.is_err() {
            let _ = std::fs::remove_file(&tmp);
        }
        res
    });
    while let Some(chunk) = resp.chunk().await.map_err(|e| e.to_string())? {
        if !chunk.is_empty() && tx.send(chunk.to_vec()).is_err() {
            break;
        }
    }
    let _ = tx.send(Vec::new());
    writer.await.map_err(|e| e.to_string())??;
    Ok(path)
}

/// The line's words or syllables in the song heard as lp, with the lyrics slid by `by` seconds.
fn align(lp: &LogProbs, line: &Line, by: f32) -> Option<Vec<(f32, f32)>> {
    if !line.start.is_finite() || !line.end.is_finite() || !by.is_finite() || line.end <= line.start {
        return None;
    }
    // Search slightly either side of line boundaries, as community timestamps vary.
    let a = (((line.start + by - PAD).max(0.0) / FRAME) as usize).min(lp.frames);
    let b = (((line.end + by + PAD).max(0.0) / FRAME) as usize).min(lp.frames);
    if b.saturating_sub(a) < 12 {
        return None;
    }
    let at = |frame: usize| (a + frame) as f32 * FRAME;
    let (tokens, owner, has_spaces) = spell(&line.words);
    let spans = path(lp, a, b, &tokens)?;
    let mut out = vec![None::<(usize, usize)>; line.words.len()];
    let mut sung = vec![0; line.words.len()];
    let mut prev_w: Option<usize> = None;
    for (k, &(s_f, e_f)) in spans.iter().enumerate() {
        match owner[k] {
            Some(w) => {
                prev_w = Some(w);
                let span = out[w].get_or_insert((s_f, e_f));
                // Trim leading noise if earlier letter landed more than GAP seconds before subsequent letters of this unit.
                if at(s_f) - at(span.1.saturating_sub(1)) > GAP {
                    span.0 = s_f;
                }
                span.1 = span.1.max(e_f);
                sung[w] = sung[w].max(e_f);
            }
            None => {
                if let Some(w) = prev_w {
                    if let Some(span) = out[w].as_mut() {
                        // Extend only slightly into trailing SPACE; never stretch across a mid-line pause.
                        let capped = if at(e_f) - at(sung[w]) <= MAX_SPACE_TAIL { e_f } else { (sung[w] + 6).min(e_f) };
                        span.1 = span.1.max(capped);
                    }
                }
            }
        }
    }
    // Convert frames to seconds using a single consistent lead per word so short post-pause words keep their duration.
    let (mut last, mut heard, mut floor, mut word_lead) = (0, 0, 0.0f32, LEAD);
    let mut res: Vec<(f32, f32)> = out
        .into_iter()
        .zip(sung)
        .enumerate()
        .map(|(i, (s, h))| {
            let (s, e) = s.unwrap_or((last, last));
            let word_start = i == 0 || !has_spaces || line.words[i - 1].ends_with(' ');
            if word_start {
                word_lead = if i > 0 && at(s) - at(heard) > PAUSE { AFTER_PAUSE } else { LEAD };
            }
            (last, heard) = (e, h.max(s));
            let start = (at(s) - word_lead - by).max(floor).max(0.0);
            floor = start;
            let end = (at(e) - word_lead - by).max(start + 0.08);
            (start, end)
        })
        .collect();
    if has_spaces && res.len() > 1 {
        for i in 0..res.len() - 1 {
            let next_start = res[i + 1].0;
            if !line.words[i].ends_with(' ') {
                res[i].1 = next_start.max(res[i].0 + 0.05);
            } else if next_start > res[i].0 + 0.05 {
                res[i].1 = res[i].1.min(next_start);
            }
        }
    }
    Some(res)
}

/// The whole song heard 20 s at a time, each piece with a second either side so no word is cut at a seam:
/// frame k is the song at k × FRAME seconds.
fn hear_all(session: &mut Session, pcm: &[f32], generation: Option<u64>) -> Result<LogProbs, String> {
    if pcm.len() < 400 {
        return Ok(LogProbs { data: Vec::new(), frames: 0, vocab: 0 });
    }
    let (step, pad) = (20 * RATE as usize, RATE as usize);
    let n = (pcm.len() as f32 / RATE / FRAME) as usize;
    let mut data: Vec<f32> = Vec::new();
    let mut vocab = 0usize;
    let mut frames = 0usize;
    for c in (0..pcm.len()).step_by(step) {
        if is_cancelled(generation) {
            return Err("cancelled".into());
        }
        let (a, b) = (c.saturating_sub(pad), (c + step + pad).min(pcm.len()));
        let lp = hear(session, &pcm[a..b]).map_err(|e| e.to_string())?;
        if lp.is_empty() {
            continue;
        }
        if vocab == 0 {
            vocab = lp.vocab;
            data.reserve(n * vocab);
        }
        let per = (b - a) as f32 / lp.frames as f32;
        while frames < n && (frames as f32 * FRAME * RATE) < (c + step) as f32 {
            let i = ((frames as f32 * FRAME * RATE - a as f32) / per) as usize;
            let row = lp.frame(i.min(lp.frames - 1));
            data.extend_from_slice(&row[..vocab.min(row.len())]);
            frames += 1;
        }
    }
    Ok(LogProbs { data, frames, vocab })
}

/// Only hears 20 s chunks needed for up to 12 evenly distributed lines when running `slide_only` without cache.
fn hear_sampled(session: &mut Session, pcm: &[f32], lines: &[Line], generation: Option<u64>) -> Result<(Vec<Line>, LogProbs), String> {
    if pcm.len() < 400 {
        return Ok((Vec::new(), LogProbs { data: Vec::new(), frames: 0, vocab: 0 }));
    }
    let (step, pad) = (20 * RATE as usize, RATE as usize);
    let n = (pcm.len() as f32 / RATE / FRAME) as usize;
    let end_s = n as f32 * FRAME;
    let valid: Vec<Line> = lines
        .iter()
        .filter(|l| l.start.is_finite() && l.end.is_finite() && l.end > l.start && l.start - SLIDE - PAD_FIT >= 0.0 && l.end + SLIDE + PAD_FIT <= end_s)
        .cloned()
        .collect();
    if valid.len() < 2 {
        return Ok((Vec::new(), LogProbs { data: Vec::new(), frames: 0, vocab: 0 }));
    }
    let count = valid.len().min(12);
    let mut sampled = Vec::with_capacity(count);
    for idx in 0..count {
        let pick = if count == 1 { 0 } else { idx * (valid.len() - 1) / (count - 1) };
        sampled.push(valid[pick].clone());
    }
    let num_chunks = (pcm.len() + step - 1) / step;
    let mut need = vec![false; num_chunks];
    let chunk_sec = step as f32 / RATE;
    for l in &sampled {
        let lo = ((l.start - SLIDE - PAD_FIT).max(0.0) / chunk_sec) as usize;
        let hi = (((l.end + SLIDE + PAD_FIT) / chunk_sec) as usize).min(num_chunks.saturating_sub(1));
        for k in lo..=hi {
            need[k] = true;
        }
    }
    let mut data: Vec<f32> = Vec::new();
    let mut vocab = 0usize;
    for (chunk_idx, c) in (0..pcm.len()).step_by(step).enumerate() {
        if !need[chunk_idx] {
            continue;
        }
        if is_cancelled(generation) {
            return Err("cancelled".into());
        }
        let (a, b) = (c.saturating_sub(pad), (c + step + pad).min(pcm.len()));
        let lp = hear(session, &pcm[a..b]).map_err(|e| e.to_string())?;
        if lp.is_empty() {
            continue;
        }
        if vocab == 0 {
            vocab = lp.vocab;
            data.resize(n * vocab, -10.0);
        }
        let per = (b - a) as f32 / lp.frames as f32;
        let f_start = ((c as f32 / RATE / FRAME).ceil() as usize).min(n);
        let f_end = (((c + step) as f32 / RATE / FRAME).ceil() as usize).min(n);
        for f in f_start..f_end {
            let i = ((f as f32 * FRAME * RATE - a as f32) / per) as usize;
            let row = lp.frame(i.min(lp.frames - 1));
            let dst = &mut data[f * vocab..f * vocab + vocab];
            dst.copy_from_slice(&row[..vocab]);
        }
    }
    Ok((sampled, LogProbs { data, frames: if vocab > 0 { n } else { 0 }, vocab }))
}

fn prepare_inside(lp: &LogProbs, lines: &[Line]) -> Vec<PreparedLine> {
    let end = lp.frames as f32 * FRAME;
    lines
        .iter()
        .filter(|l| l.start.is_finite() && l.end.is_finite() && l.end > l.start && l.start - SLIDE - PAD_FIT >= 0.0 && l.end + SLIDE + PAD_FIT <= end)
        .map(|l| PreparedLine { start: l.start, end: l.end, tokens: spell(&l.words).0 })
        .collect()
}

/// How far (s) the lyrics sit from the song: 2-stage coarse-to-fine search within ±SLIDE.
/// Only taken when it fits clearly better than none so poorly heard songs stay unmoved.
fn slide(lp: &LogProbs, lines: &[Line]) -> f32 {
    let prep = prepare_inside(lp, lines);
    if prep.is_empty() {
        return 0.0;
    }
    let mut scratch = FitScratch::default();
    let coarse_steps = (SLIDE * 4.0) as i32; // 0.25 s steps
    let mut coarse: Vec<(f32, f32)> = (-coarse_steps..=coarse_steps)
        .map(|i| {
            let s = i as f32 / 4.0;
            (s, fits_prepared(lp, &prep, s, &mut scratch))
        })
        .collect();
    coarse.sort_by(|a, b| b.1.total_cmp(&a.1));
    let mut peaks: Vec<f32> = Vec::new();
    for (s, _) in coarse {
        if peaks.iter().all(|&p| (p - s).abs() >= 0.75) {
            peaks.push(s);
            if peaks.len() >= 2 {
                break;
            }
        }
    }
    if !peaks.iter().any(|&p| p.abs() < 0.75) {
        peaks.push(0.0);
    }
    let mut best = (0.0f32, f32::NEG_INFINITY);
    for center in peaks {
        for i in -7..=7 {
            let s = ((center * 20.0).round() as i32 + i) as f32 / 20.0;
            if s.abs() <= SLIDE {
                let score = fits_prepared(lp, &prep, s, &mut scratch);
                if score > best.1 {
                    best = (s, score);
                }
            }
        }
    }
    if best.1 - fits_prepared(lp, &prep, 0.0, &mut scratch) > 4.0 { best.0 } else { 0.0 }
}

fn fits_prepared(lp: &LogProbs, lines: &[PreparedLine], by: f32, scratch: &mut FitScratch) -> f32 {
    if lines.is_empty() {
        return 0.0;
    }
    let sum: f32 = lines.iter().map(|l| fit_tokens(lp, l.start, l.end, &l.tokens, by, scratch)).sum();
    sum / lines.len() as f32
}

/// The same, a letter: so two copies of the lyrics compare fairly however long their lines are, and lines
/// that aren't sung (a skit, another version's verse) drag a copy down.
fn per_letter(lp: &LogProbs, lines: &[Line], by: f32) -> f32 {
    let prep = prepare_inside(lp, lines);
    let mut scratch = FitScratch::default();
    let (mut sum, mut letters) = (0.0f32, 0usize);
    for l in &prep {
        sum += fit_tokens(lp, l.start, l.end, &l.tokens, by, &mut scratch);
        letters += l.tokens.len();
    }
    sum / letters.max(1) as f32
}

/// How well one line's letters fit its time in the song slid by `by` (true CTC Viterbi log probability).
fn fit_tokens(lp: &LogProbs, start: f32, end: f32, tokens: &[usize], by: f32, scratch: &mut FitScratch) -> f32 {
    if !start.is_finite() || !end.is_finite() || !by.is_finite() || end <= start {
        return f32::NEG_INFINITY;
    }
    let a = (((start + by - PAD_FIT).max(0.0) / FRAME) as usize).min(lp.frames);
    let b = (((end + by + PAD_FIT).max(0.0) / FRAME) as usize).min(lp.frames);
    if tokens.is_empty() || b.saturating_sub(a) < tokens.len() {
        return -1e4;
    }
    let s_len = 2 * tokens.len() + 1;
    scratch.prev.resize(s_len, f32::NEG_INFINITY);
    scratch.curr.resize(s_len, f32::NEG_INFINITY);
    scratch.prev[..s_len].fill(f32::NEG_INFINITY);
    let first = lp.frame(a);
    scratch.prev[0] = first[BLANK];
    scratch.prev[1] = first[tokens[0]];
    for t in (a + 1)..b {
        let frame = lp.frame(t);
        scratch.curr[0] = scratch.prev[0] + frame[BLANK];
        for s in 1..s_len {
            if s % 2 == 0 {
                scratch.curr[s] = scratch.prev[s].max(scratch.prev[s - 1]) + frame[BLANK];
            } else {
                let k = s / 2;
                let tok = tokens[k];
                let skip = if k > 0 && tok != tokens[k - 1] { scratch.prev[s - 2] } else { f32::NEG_INFINITY };
                scratch.curr[s] = scratch.prev[s].max(scratch.prev[s - 1]).max(skip) + frame[tok];
            }
        }
        std::mem::swap(&mut scratch.prev, &mut scratch.curr);
    }
    scratch.prev[s_len - 1].max(scratch.prev[s_len - 2]).max(-1e4)
}

#[cfg(test)]
fn fit(lp: &LogProbs, l: &Line, by: f32) -> f32 {
    let mut scratch = FitScratch::default();
    fit_tokens(lp, l.start, l.end, &spell(&l.words).0, by, &mut scratch)
}

/// Log probabilities of each letter (and blank) for each 20 ms of audio.
fn hear(session: &mut Session, clip: &[f32]) -> ort::Result<LogProbs> {
    if clip.is_empty() {
        return Ok(LogProbs { data: Vec::new(), frames: 0, vocab: 0 });
    }
    // The model wants zero mean and unit variance.
    let mean = clip.iter().sum::<f32>() / clip.len() as f32;
    let sd = (clip.iter().map(|x| (x - mean).powi(2)).sum::<f32>() / clip.len() as f32).sqrt().max(1e-5);
    let input: Vec<f32> = clip.iter().map(|x| (x - mean) / sd).collect();
    let out = session.run(ort::inputs![Tensor::from_array(([1usize, input.len()], input.into_boxed_slice()))?])?;
    let (shape, logits) = out[0].try_extract_tensor::<f32>()?;
    if shape.len() != 3 || shape[2] < 32 {
        return Err(ort::Error::new("unexpected model output shape"));
    }
    let frames = shape[1] as usize;
    let v = shape[2] as usize;
    let mut data = Vec::with_capacity(logits.len());
    for row in logits.chunks_exact(v) {
        let max = row.iter().cloned().fold(f32::MIN, f32::max);
        let sum = row.iter().map(|x| (x - max).exp()).sum::<f32>().ln() + max;
        for &x in row {
            data.push(x - sum);
        }
    }
    Ok(LogProbs { data, frames, vocab: v })
}

/// The words/syllables as the model's tokens, with "|" between words (only after entries ending with space when spaces are supplied), and which entry each token belongs to.
fn spell(words: &[String]) -> (Vec<usize>, Vec<Option<usize>>, bool) {
    let has_spaces = words.iter().any(|w| w.ends_with(' '));
    let (mut tokens, mut owner) = (Vec::with_capacity(words.len() * 5), Vec::with_capacity(words.len() * 5));
    let mut prev_space = false;
    for (w, word) in words.iter().enumerate() {
        let start = tokens.len();
        let mut saw = false;
        for b in word.bytes() {
            let tok = LETTER_LUT[b as usize];
            if tok != 0 {
                if !saw && !tokens.is_empty() && (!has_spaces || prev_space) {
                    tokens.push(SPACE);
                    owner.push(None);
                }
                saw = true;
                tokens.push(tok as usize);
                owner.push(Some(w));
            }
        }
        if !saw && word.ends_with(' ') && !tokens.is_empty() {
            prev_space = true;
        } else if tokens.len() > start {
            prev_space = word.ends_with(' ');
        }
    }
    (tokens, owner, has_spaces)
}

/// The frame span (start_inclusive, end_exclusive) each token is heard over: true CTC Viterbi path
/// allowing repeated frames on both BLANK and token states. None if it can't fit or the model barely hears them.
fn path(lp: &LogProbs, a: usize, b: usize, tokens: &[usize]) -> Option<Vec<(usize, usize)>> {
    let (t_len, j_len) = (b.saturating_sub(a), tokens.len());
    let s_len = 2 * j_len + 1;
    if j_len == 0 || t_len < j_len || t_len.saturating_mul(s_len) > MAX_PATH_CELLS {
        return None;
    }
    let mut prev = vec![f32::NEG_INFINITY; s_len];
    let mut curr = vec![f32::NEG_INFINITY; s_len];
    let mut back = vec![0u8; t_len * s_len];
    let f0 = lp.frame(a);
    prev[0] = f0[BLANK];
    prev[1] = f0[tokens[0]];
    for t in 1..t_len {
        let row_off = t * s_len;
        let frame = lp.frame(a + t);
        curr[0] = prev[0] + frame[BLANK];
        back[row_off] = 0;
        for s in 1..s_len {
            if s % 2 == 0 {
                let (v0, v1) = (prev[s], prev[s - 1]);
                if v0 >= v1 {
                    curr[s] = v0 + frame[BLANK];
                    back[row_off + s] = 0;
                } else {
                    curr[s] = v1 + frame[BLANK];
                    back[row_off + s] = 1;
                }
            } else {
                let k = s / 2;
                let tok = tokens[k];
                let v0 = prev[s];
                let v1 = prev[s - 1];
                let v2 = if k > 0 && tok != tokens[k - 1] { prev[s - 2] } else { f32::NEG_INFINITY };
                if v0 >= v1 && v0 >= v2 {
                    curr[s] = v0 + frame[tok];
                    back[row_off + s] = 0;
                } else if v1 >= v2 {
                    curr[s] = v1 + frame[tok];
                    back[row_off + s] = 1;
                } else {
                    curr[s] = v2 + frame[tok];
                    back[row_off + s] = 2;
                }
            }
        }
        std::mem::swap(&mut prev, &mut curr);
    }
    let mut s = if prev[s_len - 1] >= prev[s_len - 2] { s_len - 1 } else { s_len - 2 };
    if !prev[s].is_finite() {
        return None;
    }
    let mut spans: Vec<Option<(usize, usize)>> = vec![None; j_len];
    let mut heard_sum = 0.0f32;
    let mut heard_frames = 0usize;
    for t in (0..t_len).rev() {
        if s % 2 == 1 {
            let k = s / 2;
            let span = spans[k].get_or_insert((t, t + 1));
            span.0 = span.0.min(t);
            span.1 = span.1.max(t + 1);
            if tokens[k] != SPACE {
                heard_sum += lp.frame(a + t)[tokens[k]];
                heard_frames += 1;
            }
        }
        if t > 0 {
            s -= back[t * s_len + s] as usize;
        }
    }
    if heard_frames == 0 || heard_sum / heard_frames as f32 <= WORST {
        return None;
    }
    spans.into_iter().collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mk_lp(frames: &[Vec<f32>]) -> LogProbs {
        let vocab = frames.first().map(|f| f.len()).unwrap_or(32);
        let mut data = Vec::with_capacity(frames.len() * vocab);
        for f in frames {
            data.extend_from_slice(f);
        }
        LogProbs { data, frames: frames.len(), vocab }
    }

    fn hot_frame(hot: usize) -> Vec<f32> {
        (0..32).map(|i| if i == hot { -0.1 } else { -5.0 }).collect()
    }

    #[test]
    fn handles_bad_and_boundary_timestamps_without_panicking() {
        let lp = mk_lp(&vec![hot_frame(BLANK); 100]);
        let bad = vec![
            Line { start: 1.5, end: 1.0, words: vec!["HI".into()] },
            Line { start: f32::NAN, end: 1.5, words: vec!["HI".into()] },
            Line { start: 0.0, end: f32::INFINITY, words: vec!["HI".into()] },
        ];
        for l in &bad {
            assert_eq!(align(&lp, l, 0.0), None);
            let _ = fit(&lp, l, SLIDE);
        }
        let boundary = Line { start: 0.0, end: lp.frames as f32 * FRAME, words: vec!["HI".into()] };
        let _ = align(&lp, &boundary, 0.0);
        let _ = fit(&lp, &boundary, SLIDE);
        assert_eq!(slide(&lp, &bad), 0.0);
    }

    #[test]
    fn spells_words_with_gaps() {
        let (tokens, owner, has_spaces) = spell(&["HI".into(), "—".into(), "YO".into()]);
        assert!(!has_spaces);
        assert_eq!(tokens, vec![11, 10, SPACE, 22, 8]);
        assert_eq!(owner, vec![Some(0), Some(0), None, Some(2), Some(2)]);
    }

    #[test]
    fn syllables_within_word_omit_internal_space() {
        let (tokens, owner, has_spaces) = spell(&["BEAU".into(), "TI".into(), "FUL ".into(), "DAY".into()]);
        assert!(has_spaces);
        assert!(owner.iter().enumerate().all(|(k, o)| *o != None || (k > 0 && owner[k - 1] == Some(2) && owner[k + 1] == Some(3))));
        assert_eq!(tokens.iter().filter(|&&t| t == SPACE).count(), 1);
    }

    #[test]
    fn finds_tokens_in_order() {
        // Blank, held A over two frames, blank, B. Path keeps full span for held token.
        let lp = mk_lp(&[hot_frame(BLANK), hot_frame(7), hot_frame(7), hot_frame(BLANK), hot_frame(24)]);
        assert_eq!(path(&lp, 0, lp.frames, &[7, 24]), Some(vec![(1, 3), (4, 5)]));
        assert_eq!(path(&lp, 0, lp.frames, &[7, 24, 7, 24, 7, 24]), None);
    }

    #[test]
    fn space_does_not_stretch_word_across_pause() {
        // Word "A" at 0.6s, 2.0s pause, word "B" at 2.6s..2.8s.
        let mut frames = vec![hot_frame(BLANK); 200];
        for f in 30..35 { frames[f] = hot_frame(7); } // A at 0.60..0.70s
        for f in 128..130 { frames[f] = hot_frame(SPACE); } // SPACE right before B at 2.56s
        for f in 130..140 { frames[f] = hot_frame(24); } // B at 2.60..2.80s
        let lp = mk_lp(&frames);
        let line = Line { start: 0.5, end: 3.0, words: vec!["A ".into(), "B".into()] };
        let res = align(&lp, &line, 0.0).unwrap();
        // Word 0 must not stretch past ~1.1s (never near 2.5s where SPACE sits)
        assert!(res[0].1 < 1.1, "word 0 hung across pause: {:?}", res[0]);
        // Word 1 after pause must keep positive duration despite shorter span + AFTER_PAUSE
        assert!(res[1].1 - res[1].0 >= 0.08, "word 1 collapsed: {:?}", res[1]);
    }

    #[test]
    fn slides_lyrics_to_the_song() {
        // 30 s of nothing, with "AB" said at 12 s and 16 s; the lyrics have those lines at 10 s and 14 s.
        let mut frames = vec![hot_frame(BLANK); 1500];
        for (f, token) in [(600, 7), (605, 24), (800, 7), (805, 24)] {
            frames[f] = hot_frame(token);
        }
        let lp = mk_lp(&frames);
        let lines: Vec<Line> = [10.0, 14.0].iter().map(|&start| Line { start, end: start + 0.2, words: vec!["AB".into()] }).collect();
        let by = slide(&lp, &lines);
        assert!((1.7..=2.3).contains(&by), "slid {by}");
        assert_eq!(align(&lp, &lines[0], by).unwrap()[0].0, 12.0 - LEAD - by);
        // Nothing said, nothing slid.
        assert_eq!(slide(&mk_lp(&vec![hot_frame(BLANK); 1500]), &lines), 0.0);
    }

    #[test]
    fn decodes_i16_and_checks_cancellation() {
        let raw = [0i16, 16384i16, -16384i16].into_iter().flat_map(|s| s.to_le_bytes()).collect::<Vec<u8>>();
        let pcm = decode_pcm(&raw, Some("i16"));
        assert!((pcm[0] - 0.0).abs() < 1e-4);
        assert!((pcm[1] - 0.5).abs() < 1e-4);
        assert!((pcm[2] + 0.5).abs() < 1e-4);
        cancel_align(10);
        assert!(is_cancelled(Some(9)));
        assert!(!is_cancelled(Some(10)));
        assert!(!is_cancelled(None));
    }

    // The real model on real audio: ALIGN_MODEL=model.onnx ALIGN_WAV=speech.wav (16 kHz f32, from `say`)
    // cargo test --lib real_speech -- --ignored --nocapture
    #[test]
    #[ignore]
    fn real_speech() {
        let wav = std::fs::read(std::env::var("ALIGN_WAV").unwrap()).unwrap();
        let data = wav.windows(4).position(|w| w == b"data").unwrap() + 8;
        let pcm: Vec<f32> = wav[data..].chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect();
        let env = ort::init().build().unwrap();
        let mut session = Session::builder(&env).unwrap().commit_from_file(std::env::var("ALIGN_MODEL").unwrap()).unwrap();
        let words: Vec<String> = "HELLO DARKNESS MY OLD FRIEND I'VE COME TO TALK WITH YOU AGAIN".split(' ').map(String::from).collect();
        let line = Line { start: 0.0, end: pcm.len() as f32 / RATE, words: words.clone() };
        let lp = hear_all(&mut session, &pcm, None).unwrap();
        let got = align(&lp, &line, 0.0).expect("found");
        for (w, (s, e)) in words.iter().zip(&got) {
            println!("{w:>10} {s:.2}-{e:.2}");
        }
        assert!(got[0].0 + LEAD > 0.6 && got[0].0 + LEAD < 1.1, "hello starts after the 0.8 s silence");
        assert!(got.windows(2).all(|p| p[0].0 <= p[1].0));
        // Words that aren't there aren't found.
        let wrong = Line { start: 0.0, end: line.end, words: "XYLOPHONE QUARTZ JUKEBOX ZEBRA".split(' ').map(String::from).collect() };
        println!("wrong: {:?}", align(&lp, &wrong, 0.0));
    }
    // A whole song: ALIGN_LINES=lines.json (each line's start, end, words, as lyrics.ts sends them) too.
    #[test]
    #[ignore]
    fn real_song() {
        let wav = std::fs::read(std::env::var("ALIGN_WAV").unwrap()).unwrap();
        let data = wav.windows(4).position(|w| w == b"data").unwrap() + 8;
        let pcm: Vec<f32> = wav[data..].chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect();
        let lines: Vec<Line> = serde_json::from_str(&std::fs::read_to_string(std::env::var("ALIGN_LINES").unwrap()).unwrap()).unwrap();
        let env = ort::init().build().unwrap();
        let mut session = Session::builder(&env).unwrap().commit_from_file(std::env::var("ALIGN_MODEL").unwrap()).unwrap();
        let at = std::time::Instant::now();
        let lp = hear_all(&mut session, &pcm, None).unwrap();
        println!("heard in {:?}", at.elapsed());
        let by = slide(&lp, &lines);
        println!("\nslid {by} in {:?}", at.elapsed());
        let got: Vec<_> = lines.iter().map(|l| align(&lp, l, by)).collect();
        println!("{} of {} lines in {:?}", got.iter().flatten().count(), lines.len(), at.elapsed());
        for (l, g) in lines.iter().zip(&got) {
            let w = g.as_ref().map(|g| l.words.iter().zip(g).map(|(w, (s, _))| format!("{w}@{s:.2}")).collect::<Vec<_>>().join(" "));
            println!("{:6.2}-{:6.2} {}", l.start, l.end, w.unwrap_or("-".into()));
        }
        // ALIGN_COPIES=a.json,b.json: how well other copies of the lyrics fit, to compare against BETTER.
        for file in std::env::var("ALIGN_COPIES").unwrap_or_default().split(',').filter(|f| !f.is_empty()) {
            let copy: Vec<Line> = serde_json::from_str(&std::fs::read_to_string(file).unwrap()).unwrap();
            let by = slide(&lp, &copy);
            println!("{file}: slid {by}, {:.2} a letter (these lyrics {:.2})", per_letter(&lp, &copy, by), per_letter(&lp, &lines, slide(&lp, &lines)));
        }
    }
}
