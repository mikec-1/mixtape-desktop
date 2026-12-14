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
use tauri::{AppHandle, Emitter, Manager, Runtime};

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
    #[serde(default)]
    max_slide: Option<f32>,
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
pub(crate) static BUSY: LazyLock<tauri::async_runtime::Mutex<()>> = LazyLock::new(Default::default);
// Cache last 2 full songs' log-probabilities so judge() + align() reuse a single ONNX pass.
static LAST_LP: LazyLock<Mutex<VecDeque<(u64, Arc<LogProbs>)>>> = LazyLock::new(Default::default);
pub(crate) static ACTIVE_GEN: AtomicU64 = AtomicU64::new(0);
static HTTP: LazyLock<reqwest::Client> = LazyLock::new(|| {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(120))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new())
});

#[inline]
pub(crate) fn is_cancelled(generation: Option<u64>) -> bool {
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

pub(crate) fn decode_pcm(bytes: &[u8], format: Option<&str>) -> Vec<f32> {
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

/// Splits the raw body `[u32_le meta_len][utf8 JSON][16 kHz mono pcm bytes]` into its JSON and pcm.
pub(crate) fn unpack<'a>(request: &'a Request<'a>) -> Result<(&'a [u8], &'a [u8]), String> {
    let InvokeBody::Raw(bytes) = request.body() else { return Err("no audio".into()) };
    if bytes.len() < 4 {
        return Err("missing alignment metadata".into());
    }
    let meta_len = u32::from_le_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]) as usize;
    if meta_len > MAX_META_BYTES || 4usize.saturating_add(meta_len) > bytes.len() {
        return Err("invalid alignment metadata".into());
    }
    Ok((&bytes[4..4 + meta_len], &bytes[4 + meta_len..]))
}

/// ONNX Runtime allows one environment a process, shared by every model.
pub(crate) fn env() -> Result<ort::environment::Environment, String> {
    static ENV: Mutex<Option<ort::environment::Environment>> = Mutex::new(None);
    let mut env = ENV.lock().unwrap_or_else(|e| e.into_inner());
    if env.is_none() {
        *env = Some(ort::init().build().map_err(|e| e.to_string())?);
    }
    Ok(env.clone().unwrap())
}

/// Runs `f` with the model loaded (once, then kept).
fn with_session<T>(path: &std::path::Path, f: impl FnOnce(&mut Session) -> Result<T, String>) -> Result<T, String> {
    let mut session = SESSION.lock().unwrap_or_else(|e| e.into_inner()); // one song failing mid-run leaves the model usable
    if session.is_none() {
        let env = env()?;
        let threads = std::thread::available_parallelism().map(|n| (n.get() / 2).clamp(2, 4)).unwrap_or(2);
        let mut builder = Session::builder(&env)
            .map_err(|e| e.to_string())?
            .with_optimization_level(GraphOptimizationLevel::Level3)
            .map_err(|e| e.to_string())?
            .with_intra_threads(threads)
            .map_err(|e| e.to_string())?;
        let committed = match builder.commit_from_file(path) {
            Ok(s) => s,
            Err(e) => {
                let _ = std::fs::remove_file(path);
                return Err(e.to_string());
            }
        };
        *session = Some((committed, env));
    }
    f(&mut session.as_mut().unwrap().0)
}

/// How far a long step of the lyric work is (0–1), for the lyrics view's corner: "listen" (hearing the song) or "model" (its download).
pub(crate) fn tell<R: Runtime>(app: &AppHandle<R>, what: &str, done: f32) {
    let _ = app.emit("lyric-work", (what, done));
}

/// The whole song heard, or the last time's hearing of it.
fn song_lp(session: &mut Session, pcm: &[f32], key: u64, generation: Option<u64>, on: &dyn Fn(f32)) -> Result<Arc<LogProbs>, String> {
    if let Some(hit) = cached_lp(key) {
        return Ok(hit);
    }
    let heard = Arc::new(hear_all(session, pcm, generation, on)?);
    if !heard.is_empty() {
        store_lp(key, Arc::clone(&heard));
    }
    Ok(heard)
}

/// Body layout: `[u32_le meta_len][utf8 JSON { lines, alt?, slide_only?, gen?, format?, sample_only? }][16 kHz mono pcm bytes]`.
/// Comes back as how far the lyrics sit from the song (s, positive: the song is later), each line's
/// words' `(start, end)` in the lyrics' own time, or `None` where it couldn't be found, and whether those
/// are the other copy's, as the song fit it clearly better.
#[tauri::command]
pub async fn align_words<R: Runtime>(app: AppHandle<R>, request: Request<'_>) -> Result<(f32, Vec<Option<Vec<(f32, f32)>>>, bool), String> {
    let (meta, raw) = unpack(&request)?;
    let AlignPayload { lines, alt, slide_only, generation, format, sample_only, max_slide } = serde_json::from_slice(meta).map_err(|e| e.to_string())?;
    let limit = max_slide.unwrap_or(SLIDE).clamp(0.0, SLIDE);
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
    let path = model(&app).await?;
    if is_cancelled(generation) {
        return Err("cancelled".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        if is_cancelled(generation) {
            return Err("cancelled".into());
        }
        let on = |p| tell(&app, "listen", p);
        with_session(&path, |session| {
            let pcm_key = hash_pcm(&pcm);
            if slide_only && sample_only && cached_lp(pcm_key).is_none() {
                let (sampled_lines, sampled_lp) = hear_sampled(session, &pcm, &lines, generation)?;
                let by = if sampled_lines.len() >= 2 && !sampled_lp.is_empty() { slide_within(&sampled_lp, &sampled_lines, limit) } else { 0.0 };
                return Ok((by, Vec::new(), false));
            }
            let lp = song_lp(session, &pcm, pcm_key, generation, &on)?;
            if is_cancelled(generation) {
                return Err("cancelled".into());
            }
            let by = slide_within(&lp, &lines, limit);
            if slide_only {
                return Ok((by, Vec::new(), false));
            }
            let (lines, by, other) = match alt {
                Some(alt) => {
                    let alt_by = slide_within(&lp, &alt, limit);
                    if per_letter(&lp, &alt, alt_by) - per_letter(&lp, &lines, by) > BETTER { (alt, alt_by, true) } else { (lines, by, false) }
                }
                None => (lines, by, false),
            };
            Ok((by, align_all(&lp, &lines, by), other))
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(Deserialize)]
struct Section {
    id: usize,
    lines: Vec<Line>,
}

#[derive(Deserialize)]
struct ResequencePayload {
    lines: Vec<Line>,
    sections: Vec<Section>,
    /// Each section's id and written start, every time the lyrics write it (a hook three times).
    #[serde(default)]
    order: Vec<(usize, f32)>,
    #[serde(default)]
    force: bool,
    #[serde(default, rename = "gen")]
    generation: Option<u64>,
    #[serde(default)]
    format: Option<String>,
}

#[derive(Clone, Debug, PartialEq, serde::Serialize)]
pub struct PlacedSection {
    section_id: usize,
    offset: f32,
    score: f32,
}

#[derive(serde::Serialize)]
pub struct Resequenced {
    placed: Vec<PlacedSection>,
    /// The order found fits the song clearly better than the lyrics as written.
    reordered: bool,
    /// The lyrics as written already fit well, so nothing was searched.
    strong: bool,
    rigid: f32,
    score: f32,
    /// Most sections are sung well away from anywhere the lyrics write them (and fit better there): the song is
    /// sung in another order even when that fits only a little better per letter, as rap fits most spots a little.
    moved: bool,
}

/// Per letter, a fit this good means the lyrics as written are sung as written.
/// ponytail: fixed threshold from real songs (good lines ~-3.5, wrong ones ~-11); only a shortcut, the real test is BETTER.
const STRONG: f32 = -4.0;
/// How far (s) from anywhere it's written, after the usual slide, a section is sung to count as moved.
/// ponytail: from 9 songs: a remix's sections sat 9–28 s off, normal songs' ≤ 0.8 s (a hook 2.8 s); tune with more.
const MOVED: f32 = 3.0;
/// Below this a letter isn't heard at all, wherever it's put.
const FLOOR: f32 = -9.0;
/// Most peaks kept for each section, so a hook sung many times still fits but the search stays small.
const PEAKS: usize = 12;
/// How far above the section's median a spot must fit when you ask for Auto-Sync (and at least half as far
/// as its best spot). Real sections, even the right ones, beat their median by only 0.3–1.0 a letter,
/// so BETTER alone finds nothing to place.
const ASKED: f32 = 0.25;

/// For a remix or edit whose sections are moved, repeated or cut: where each section of the lyrics is sung.
/// Same body layout as align_words, with JSON `{ lines, sections: [{ id, lines }], force?, gen?, format? }`.
#[tauri::command]
pub async fn resequence_remix<R: Runtime>(app: AppHandle<R>, request: Request<'_>) -> Result<Resequenced, String> {
    let (meta, raw) = unpack(&request)?;
    let ResequencePayload { lines, sections, order, force, generation, format } = serde_json::from_slice(meta).map_err(|e| e.to_string())?;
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
    let path = model(&app).await?;
    if is_cancelled(generation) {
        return Err("cancelled".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let lp = with_session(&path, |session| song_lp(session, &pcm, hash_pcm(&pcm), generation, &|p| tell(&app, "listen", p)))?;
        if is_cancelled(generation) {
            return Err("cancelled".into());
        }
        Ok(resequence(&lp, &lines, &sections, &order, force))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// One section of the lyrics as resequence() measures it: its lines from its own start, and how well it fits the
/// song every half second from `lo` (the coarse curve) against its median there.
struct Measured {
    id: usize,
    first: f32,
    rel: Vec<(f32, f32, Vec<usize>)>,
    letters: usize,
    length: f32,
    lo: f32,
    hi: f32,
    coarse: Vec<f32>,
    median: f32,
}

impl Measured {
    fn fit(&self, lp: &LogProbs, o: f32, scratch: &mut FitScratch) -> f32 {
        let o = o.clamp(self.lo, self.hi);
        self.rel.iter().map(|(s, e, t)| fit_tokens(lp, *s, *e, t, o, scratch)).sum::<f32>() / self.letters as f32
    }
    /// The coarse curve at `o`, or nothing where the section doesn't fit in the song.
    fn curve(&self, o: f32) -> Option<f32> {
        (o >= self.lo - 0.25 && o <= self.hi + 0.25).then(|| self.coarse[(((o - self.lo) / 0.5).round().max(0.0) as usize).min(self.coarse.len() - 1)])
    }
}

/// Per letter, what leaving a written section out costs the chain: a section fitting less than this under its
/// median is taken to be cut from the edit.
const CUT: f32 = 1.0;
/// Per letter of the section after it, what moving the rest of the lyrics to another shift costs, so the chain
/// only jumps (an edit that cuts or pads in the middle) when the sections after it clearly fit better there.
const JUMP: f32 = 0.5;
/// Most shifts of the whole lyrics the chain may use.
const SHIFTS: usize = 4;
/// How much more like a placed section (cosine of what the model hears, over its median everywhere) a spot must
/// sound to be another copy of it: a hook sung again where its words are drowned out.
const ECHO: f32 = 0.2;

// ponytail: the chain keeps the lyrics' written order (cuts and moved blocks, plus repeats it hears); a remix
// that swaps whole sections only gets sections the chain missed placed by their own best spots.
fn resequence(lp: &LogProbs, lines: &[Line], sections: &[Section], order: &[(usize, f32)], force: bool) -> Resequenced {
    let mut scratch = FitScratch::default();
    let by = slide(lp, lines);
    let (rigid, has_letters) = {
        let (mut sum, mut letters) = (0.0, 0);
        for l in lines.iter().filter(|l| l.end > l.start) {
            let tokens = spell(&l.words).0;
            if !tokens.is_empty() {
                sum += fit_tokens(lp, l.start, l.end, &tokens, by, &mut scratch);
                letters += tokens.len();
            }
        }
        (sum / letters.max(1) as f32, letters > 0)
    };
    if !has_letters {
        return Resequenced { placed: Vec::new(), reordered: false, strong: false, rigid: FLOOR, score: FLOOR, moved: false };
    }
    if rigid > STRONG && !force {
        return Resequenced { placed: Vec::new(), reordered: false, strong: true, rigid, score: rigid, moved: false };
    }
    let song = lp.frames as f32 * FRAME;
    let mut secs: Vec<Measured> = Vec::new();
    for sec in sections {
        let Some(first) = sec.lines.iter().map(|l| l.start).filter(|s| s.is_finite()).reduce(f32::min) else { continue };
        let rel: Vec<(f32, f32, Vec<usize>)> =
            sec.lines.iter().filter(|l| l.end > l.start).map(|l| (l.start - first, l.end - first, spell(&l.words).0)).filter(|(_, _, t)| !t.is_empty()).collect();
        let letters: usize = rel.iter().map(|(_, _, t)| t.len()).sum();
        let length = rel.iter().map(|(_, e, _)| *e).fold(0.0, f32::max);
        // Only where the whole section fits in the song, padding too: a window cut short by an end looks better than it is.
        let (lo, hi) = (PAD_FIT, song - length - PAD_FIT);
        if letters == 0 || length <= 0.0 || hi < lo {
            continue;
        }
        let mut m = Measured { id: sec.id, first, rel, letters, length, lo, hi, coarse: Vec::new(), median: 0.0 };
        m.coarse = (0..=((hi - lo) / 0.5) as usize).map(|i| m.fit(lp, lo + i as f32 * 0.5, &mut scratch)).collect();
        let mut sorted = m.coarse.clone();
        sorted.sort_by(f32::total_cmp);
        m.median = sorted[sorted.len() / 2];
        secs.push(m);
    }
    let all_letters: usize = secs.iter().map(|s| s.letters).sum();
    // Each section as written (by its first line), every time it's written; without an order, each once.
    let mut occ: Vec<(usize, f32)> = order.iter().filter_map(|&(id, at)| secs.iter().position(|s| s.id == id).map(|k| (k, at))).collect();
    if occ.is_empty() {
        occ = secs.iter().enumerate().map(|(k, s)| (k, s.first)).collect();
    }
    occ.sort_by(|a, b| a.1.total_cmp(&b.1));

    // Shifts of the whole lyrics, by how many letters fit better than their section's median once moved by them.
    let votes = |d: f32| occ.iter().map(|&(k, w)| secs[k].curve(w + d).map_or(0.0, |f| (f - secs[k].median).max(0.0) * secs[k].letters as f32)).sum::<f32>();
    let grid: Vec<(f32, f32)> = (-(song / 0.5) as i32..=(song / 0.5) as i32).map(|i| i as f32 * 0.5).map(|d| (d, votes(d))).collect();
    let mut peaks: Vec<(f32, f32)> = (0..grid.len()).filter(|&i| grid[i].1 > 0.0 && (i == 0 || grid[i].1 >= grid[i - 1].1) && grid.get(i + 1).is_none_or(|g| grid[i].1 > g.1)).map(|i| grid[i]).collect();
    peaks.sort_by(|a, b| b.1.total_cmp(&a.1));
    let mut shifts: Vec<f32> = vec![by];
    for (d, _) in peaks {
        if shifts.len() > SHIFTS {
            break;
        }
        if shifts.iter().all(|s| (s - d).abs() >= 2.0) {
            // To the tenth of a second, by the exact fit of every section it moves into the song.
            let exact = |d: f32, scratch: &mut FitScratch| occ.iter().filter(|&&(k, w)| secs[k].curve(w + d).is_some()).map(|&(k, w)| (secs[k].fit(lp, w + d, scratch) - secs[k].median).max(0.0) * secs[k].letters as f32).sum::<f32>();
            let best = (-4..=4).map(|i| d + i as f32 * 0.1).map(|d| (d, exact(d, &mut scratch))).max_by(|a, b| a.1.total_cmp(&b.1)).unwrap();
            shifts.push(best.0);
        }
    }

    // The chain: each written section either kept at one of the shifts, in order and not overlapping, or cut.
    // z: how much better than its median it fits there, in letters.
    let (n, ks) = (occ.len(), shifts.len());
    let z: Vec<Vec<Option<(f32, f32)>>> = occ
        .iter()
        .map(|&(k, w)| shifts.iter().map(|d| secs[k].curve(w + d).map(|_| secs[k].fit(lp, w + d, &mut scratch)).map(|f| ((f - secs[k].median) * secs[k].letters as f32, f))).collect())
        .collect();
    let mut cut_before = vec![0.0f32; n + 1];
    for i in 0..n {
        cut_before[i + 1] = cut_before[i] + CUT * secs[occ[i].0].letters as f32;
    }
    let mut best = vec![vec![f32::NEG_INFINITY; ks]; n];
    let mut from: Vec<Vec<Option<(usize, usize)>>> = vec![vec![None; ks]; n];
    for i in 0..n {
        let (k, w) = occ[i];
        for s in 0..ks {
            let Some((zi, _)) = z[i][s] else { continue };
            let start = w + shifts[s];
            let (mut b, mut f) = (-cut_before[i], None);
            for j in 0..i {
                for t in 0..ks {
                    if best[j][t] == f32::NEG_INFINITY || occ[j].1 + shifts[t] + secs[occ[j].0].length > start + 0.25 {
                        continue;
                    }
                    let v = best[j][t] - (cut_before[i] - cut_before[j + 1]) - if t != s { JUMP * secs[k].letters as f32 } else { 0.0 };
                    if v > b {
                        (b, f) = (v, Some((j, t)));
                    }
                }
            }
            (best[i][s], from[i][s]) = (b + zi, f);
        }
    }
    let mut end = None;
    let mut top = -cut_before[n];
    for i in 0..n {
        for s in 0..ks {
            let v = best[i][s] - (cut_before[n] - cut_before[i + 1]);
            if v > top {
                (top, end) = (v, Some((i, s)));
            }
        }
    }
    let mut chain: Vec<(usize, f32, f32, f32)> = Vec::new(); // section index, offset, per-letter fit, z
    let mut written: Vec<usize> = Vec::new(); // each chain item's place in `occ`
    while let Some((i, s)) = end {
        written.push(i);
        let (k, o) = (occ[i].0, occ[i].1 + shifts[s]);
        // Each to the tenth of a second on its own, as a shift that suits the whole song can be off for one section (ties stay put).
        let (o, f) = [3, -3, 2, -2, 1, -1, 0].iter().map(|&j| (o + j as f32 * 0.1).clamp(secs[k].lo, secs[k].hi)).map(|o| (o, secs[k].fit(lp, o, &mut scratch))).max_by(|a, b| a.1.total_cmp(&b.1)).unwrap();
        chain.push((k, o, f, (f - secs[k].median) * secs[k].letters as f32));
        end = from[i][s];
    }
    chain.reverse();
    written.reverse();

    // ponytail: chain items weigh more than anything else can, so extras only fill the gaps between them.
    let mut candidates: Vec<(f32, f32, f32, usize, f32)> = Vec::new(); // start, end, weight, section index, per-letter fit
    let mut doubted: Vec<usize> = Vec::new(); // chain items that fit worse than usual and don't sound like their section's best copy
    // Another copy of a placed section: where the song sounds like it (a hook whose words the beat drowns out).
    let pool = 5usize;
    let step = FRAME * pool as f32;
    let heard: Vec<Vec<f32>> = (0..lp.frames / pool)
        .map(|i| {
            let mut v = vec![0f32; lp.vocab];
            for t in i * pool..(i + 1) * pool {
                for (c, x) in lp.frame(t).iter().enumerate() {
                    if c != BLANK {
                        v[c] += x.exp();
                    }
                }
            }
            v
        })
        .collect();
    let loud: Vec<f32> = heard.iter().map(|v| v.iter().map(|x| x * x).sum::<f32>().sqrt()).collect();
    let heard: Vec<Vec<f32>> = heard.iter().zip(&loud).map(|(v, n)| v.iter().map(|x| x / n.max(1e-9)).collect()).collect();
    for (k, m) in secs.iter().enumerate() {
        let Some(&(_, at, _, _)) = chain.iter().filter(|c| c.0 == k && c.3 > 0.0).max_by(|a, b| a.3.total_cmp(&b.3)) else {
            // Any chain copy of this section fit no better than median (e.g., a cut unique verse/outro over an instrumental):
            // doubt it so it isn't locked in at weight 1e6 (a genuinely sung faint verse between two kept neighbors is still
            // restored by the closed-in gap filler below).
            for (c, x) in chain.iter().enumerate() {
                if x.0 == k && x.3 <= 0.0 {
                    doubted.push(c);
                }
            }
            // Not in the chain: its own best spots, as long as they clearly beat its median.
            let gate = if force { ASKED.max((m.coarse.iter().copied().fold(f32::NEG_INFINITY, f32::max) - m.median) / 2.0) } else { BETTER };
            let mut spots: Vec<(f32, f32)> = Vec::new();
            for i in 0..m.coarse.len() {
                let s = m.coarse[i];
                if s >= *m.coarse.get(i.wrapping_sub(1)).unwrap_or(&f32::NEG_INFINITY) && s > *m.coarse.get(i + 1).unwrap_or(&f32::NEG_INFINITY) && s > FLOOR && s - m.median > gate {
                    let o = m.lo + i as f32 * 0.5;
                    spots.push((-4..=4).map(|j| (o + j as f32 * 0.1).clamp(m.lo, m.hi)).map(|o| (o, m.fit(lp, o, &mut scratch))).max_by(|a, b| a.1.total_cmp(&b.1)).unwrap());
                }
            }
            spots.sort_by(|a, b| b.1.total_cmp(&a.1));
            let mut kept: Vec<(f32, f32)> = Vec::new();
            for p in spots {
                if kept.len() < PEAKS && kept.iter().all(|q| (q.0 - p.0).abs() >= (m.length / 2.0).max(1.0)) {
                    kept.push(p);
                }
            }
            candidates.extend(kept.into_iter().map(|(o, s)| (o, o + m.length, (s - m.median) * m.letters as f32, k, s)));
            continue;
        };
        // The whole window the fit could have used, so the template holds the section's sound wherever in it that was;
        // each moment by how alike it sounds, counted by how much is sung in the template then (not the quiet around it).
        let at_index = |o: f32| ((o - PAD_FIT).max(0.0) / step).round() as usize;
        let len = (((m.length + 2.0 * PAD_FIT) / step) as usize).max(1);
        let like_of = |at: f32| {
            let from = at_index(at);
            (from + len <= heard.len()).then(|| {
                let weight: f32 = loud[from..from + len].iter().sum::<f32>().max(1e-9);
                let like: Vec<f32> = (0..=heard.len() - len).map(|o| (0..len).map(|j| loud[from + j] * heard[from + j].iter().zip(&heard[o + j]).map(|(a, b)| a * b).sum::<f32>()).sum::<f32>() / weight).collect();
                let mut sorted = like.clone();
                sorted.sort_by(f32::total_cmp);
                let (median, p90) = (sorted[sorted.len() / 2], sorted[sorted.len() * 9 / 10]);
                (from, like, median, ECHO.max(3.0 * (p90 - median)))
            })
        };
        let Some((_, like, median, gate)) = like_of(at) else { continue };
        // A written repeat the lyrics' order puts somewhere it fits worse than usual stays only if it sounds like this copy.
        for (c, &(_, o, _, zc)) in chain.iter().enumerate().filter(|c| c.1 .0 == k) {
            let i = at_index(o).min(like.len() - 1);
            let near = like[i.saturating_sub(2)..(i + 3).min(like.len())].iter().copied().fold(f32::NEG_INFINITY, f32::max);
            if zc <= 0.0 && near - median <= gate / 2.0 {
                doubted.push(c);
            }
        }
        let placed: Vec<f32> = chain.iter().enumerate().filter(|(c, x)| x.0 == k && !doubted.contains(c)).map(|(_, x)| x.1).collect();
        let mut kept: Vec<f32> = placed.clone();
        // Echoes of every copy that stays, not just the best-fitting one: a repeat often sounds most like its neighbour
        // (a remix's intro hook sung twice, with only the second written).
        for t in placed {
            let Some((from, like, median, gate)) = like_of(t) else { continue };
            let mut spots: Vec<(f32, f32)> = (0..like.len())
                .filter(|&o| like[o] - median > gate && (o == 0 || like[o] >= like[o - 1]) && like.get(o + 1).is_none_or(|&n| like[o] > n))
                .map(|o| (t + (o as f32 - from as f32) * step, like[o] - median))
                .collect();
            spots.sort_by(|a, b| b.1.total_cmp(&a.1));
            for (o, s) in spots {
                if o >= m.lo && o <= m.hi && kept.iter().all(|q| (q - o).abs() >= m.length / 2.0) {
                    kept.push(o);
                    let (o, f) = (-4..=4).map(|j| (o + j as f32 * 0.1).clamp(m.lo, m.hi)).map(|o| (o, m.fit(lp, o, &mut scratch))).max_by(|a, b| a.1.total_cmp(&b.1)).unwrap();
                    candidates.push((o, o + m.length, s * m.letters as f32, k, f));
                }
            }
        }
    }
    // Each kept one runs at most to the next, so tuning each to the tenth of a second can't make two overlap.
    let kept: Vec<(usize, f32, f32, usize)> = chain.iter().enumerate().filter(|(c, _)| !doubted.contains(c)).map(|(c, &(k, o, f, _))| (k, o, f, written[c])).collect();
    let base = candidates.len();
    candidates.extend(kept.iter().enumerate().map(|(c, &(k, o, f, _))| (o, (o + secs[k].length).min(kept.get(c + 1).map_or(f32::INFINITY, |n| n.1)), 1e6, k, f)));
    let picked = schedule(&candidates.iter().map(|c| (c.0, c.1, c.2)).collect::<Vec<_>>());
    let mut placed: Vec<(usize, f32, f32)> = picked.iter().map(|&i| (candidates[i].3, candidates[i].0, candidates[i].4)).collect();
    // A written section cut from the chain but sung where the lyrics put it beside a kept one, in a gap it fills
    // (a verse that fits worse than usual, between a hook and the next verse): its lyrics, not a blank.
    let k_of = |w: usize| occ[w].0;
    let used: Vec<usize> = picked.iter().filter(|&&i| i >= base).map(|&i| kept[i - base].3).collect();
    for &i in &picked {
        let Some(&(_, o, _, w)) = (i >= base).then(|| &kept[i - base]) else { continue };
        for n in [w.wrapping_sub(1), w + 1] {
            let Some(&(k, at)) = occ.get(n) else { continue };
            if used.contains(&n) {
                continue;
            }
            let start = o + at - occ[w].1;
            // Free, and closed in: something sung just before it ends and just after it starts (not a cut end of the song).
            let (len, ends) = (secs[k].length, |&(q, s, _): &(usize, f32, f32)| s + secs[q].length);
            let free = |a: f32| placed.iter().all(|p| ends(p) <= a + 1.0 || p.1 >= a + len - 1.0) && placed.iter().any(|p| (ends(p) - a).abs() <= 1.5) && placed.iter().any(|p| (p.1 - a - len).abs() <= 1.5);
            let Some((s, f)) = (-3..=3).map(|j| start + j as f32 * 0.1).filter(|&s| s >= secs[k].lo && s <= secs[k].hi && free(s)).map(|s| (s, secs[k].fit(lp, s, &mut scratch))).max_by(|a, b| a.1.total_cmp(&b.1)) else { continue };
            placed.push((k, s, f));
        }
        // A section written twice in a row (a hook) that kept only one of the two: the other goes beside it too, an end of
        // the song or not, where about as much is sung as in the kept one (its words drowned out, not cut).
        let much = |o: f32| {
            let (a, b) = (((o / step) as usize).min(loud.len()), (((o + secs[k_of(w)].length) / step).ceil() as usize).min(loud.len()));
            loud[a..b].iter().filter(|&&x| x > 0.5).count() as f32
        };
        for n in [w.wrapping_sub(1), w + 1] {
            let Some(&(k, at)) = occ.get(n).filter(|x| x.0 == k_of(w) && !used.contains(&n)) else { continue };
            let (by, len) = ((at - occ[w].1).abs(), secs[k].length);
            // On either side, as which of two alike sections the chain took is down to chance; the editor leaves 1.5 s after
            // a section put in twice, so right beside it counts too.
            let fits = |s: f32| s >= secs[k].lo && s <= secs[k].hi && much(s) > 0.0 && much(s) >= much(o) / 2.0 && placed.iter().all(|&(q, p, _)| p + secs[q].length <= s + 1.0 || p >= s + len - 1.0);
            let spot = [o - by, o - len, o + by, o + len].into_iter().filter(|&s| (by - len).abs() <= 1.6 && fits(s)).map(|s| (s, secs[k].fit(lp, s, &mut scratch))).max_by(|a, b| a.1.total_cmp(&b.1));
            placed.extend(spot.map(|(s, f)| (k, s, f)));
        }
    }
    // The fit can't tell a few tenths of a second apart (its windows are padded), so each section then moves to where
    // its lines are heard starting (the middle one of them). A line heard in the first half of its lead-in doesn't count:
    // over a beat the path hugs its window's start, which pulled whole sections 0.3–0.6 s early.
    for p in &mut placed {
        let mut off: Vec<f32> = secs[p.0]
            .rel
            .iter()
            .filter_map(|(s, e, t)| {
                let frame = |x: f32| ((x.max(0.0) / FRAME) as usize).min(lp.frames);
                let (a, b) = (frame(p.1 + s - PAD), frame(p.1 + e + LEAD));
                let heard = path(lp, a, b, t)?.first()?.0;
                (heard as f32 * FRAME > PAD / 2.0).then(|| (a + heard) as f32 * FRAME - LEAD - p.1 - s)
            })
            .collect();
        off.sort_by(f32::total_cmp);
        if off.len() >= 2 {
            let mid = (off[(off.len() - 1) / 2] + off[off.len() / 2]) / 2.0;
            p.1 = (p.1 + mid.clamp(-0.75, 0.75)).max(0.0);
        }
    }
    placed.sort_by(|a, b| a.1.total_cmp(&b.1));
    let placed: Vec<PlacedSection> = placed.into_iter().map(|(k, offset, score)| PlacedSection { section_id: secs[k].id, offset, score }).collect();
    let letters_of = |id: usize| secs.iter().find(|s| s.id == id).map_or(0, |s| s.letters);
    let placed_letters: usize = placed.iter().map(|p| letters_of(p.section_id)).sum();
    let score = placed.iter().map(|p| p.score * letters_of(p.section_id) as f32).sum::<f32>() / placed_letters.max(1) as f32;
    // ponytail: a few strong sections alone can't win; half the lyrics' letters must be placed (repeats count),
    // and multi-section remixes must retain diverse section coverage with real vocal matches rather than noise.
    // Also compare `score` against ONLY the placed sections at their written times (`placed_rigid`), so dropping
    // noisy EDM drop/chop sections cannot make unchanged verses look better than `rigid`.
    let mut seen_ids: Vec<usize> = placed.iter().filter(|p| p.score > WORST).map(|p| p.section_id).collect();
    seen_ids.sort_unstable();
    seen_ids.dedup();
    let unique_letters: usize = seen_ids.iter().map(|&id| letters_of(id)).sum();
    let unique_ok = force || secs.len() < 3 || (seen_ids.len() >= 2 && unique_letters * 5 >= all_letters * 2);
    let written_fit = |id: usize, scratch: &mut FitScratch| {
        let Some(k) = secs.iter().position(|s| s.id == id) else { return FLOOR };
        occ.iter()
            .filter(|&&(ok, _)| ok == k)
            .filter_map(|&(_, w)| secs[k].curve(w + by).map(|_| secs[k].fit(lp, w + by, scratch)))
            .fold(f32::NEG_INFINITY, f32::max)
            .max(FLOOR)
    };
    let placed_rigid = placed
        .iter()
        .map(|p| written_fit(p.section_id, &mut scratch) * letters_of(p.section_id) as f32)
        .sum::<f32>()
        / placed_letters.max(1) as f32;
    let baseline = rigid.max(placed_rigid);
    let added_hook = placed.len() > occ.len()
        && placed.iter().any(|p| {
            p.score > STRONG && order.iter().filter(|o| o.0 == p.section_id).all(|o| (o.1 + by - p.offset).abs() > MOVED)
        });
    let far = placed.iter().map(|p| order.iter().filter(|o| o.0 == p.section_id).map(|o| (o.1 + by - p.offset).abs()).fold(f32::INFINITY, f32::min)).filter(|d| d.is_finite() && *d > MOVED).count();
    let moved = score > WORST && score - baseline > BETTER * 0.6 && !placed.is_empty() && far * 3 >= placed.len() * 2;
    let reordered = !placed.is_empty() && placed_letters * 2 >= all_letters && unique_ok && (force || score - baseline > BETTER || moved || added_hook);
    Resequenced { placed, reordered, strong: false, rigid, score, moved }
}

/// The heaviest set of non-overlapping `(start, end, weight)` intervals (weighted interval scheduling),
/// as indices in time order. Intervals may touch or overlap by a quarter second, as sections run into each other.
fn schedule(items: &[(f32, f32, f32)]) -> Vec<usize> {
    let mut order: Vec<usize> = (0..items.len()).filter(|&i| items[i].2 > 0.0).collect();
    order.sort_by(|&a, &b| items[a].1.total_cmp(&items[b].1));
    let ends: Vec<f32> = order.iter().map(|&i| items[i].1).collect();
    let mut best = vec![0.0f32; order.len() + 1];
    let mut take = vec![false; order.len()];
    let prev: Vec<usize> = order.iter().map(|&i| ends.partition_point(|&e| e <= items[i].0 + 0.25)).enumerate().map(|(k, p)| p.min(k)).collect();
    for k in 0..order.len() {
        let with = items[order[k]].2 + best[prev[k]];
        take[k] = with > best[k];
        best[k + 1] = if take[k] { with } else { best[k] };
    }
    let mut out = Vec::new();
    let mut k = order.len();
    while k > 0 {
        if take[k - 1] {
            out.push(order[k - 1]);
            k = prev[k - 1];
        } else {
            k -= 1;
        }
    }
    out.reverse();
    out
}

async fn model<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    fetch(app, MODEL, "wav2vec2-base-960h-int8.onnx").await
}

/// A model file in the app's data folder, downloaded the first time.
pub(crate) async fn fetch<R: Runtime>(app: &AppHandle<R>, url: &str, name: &str) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("models");
    let path = dir.join(name);
    if path.exists() {
        return Ok(path);
    }
    let mut resp = HTTP.get(url).send().await.and_then(|r| r.error_for_status()).map_err(|e| e.to_string())?;
    let (size, mut got, mut said) = (resp.content_length().unwrap_or(0) as f32, 0usize, 0u32);
    let (tx, rx) = std::sync::mpsc::sync_channel::<Vec<u8>>(4);
    let tmp = dir.join(format!("{name}.part.{}", std::process::id()));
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
        got += chunk.len();
        let done = (got as f32 / size.max(1.0) * 100.0) as u32;
        if size > 0.0 && done > said {
            said = done;
            tell(app, "model", got as f32 / size);
        }
    }
    let _ = tx.send(Vec::new());
    writer.await.map_err(|e| e.to_string())??;
    Ok(path)
}

/// The line's words or syllables in the song heard as lp, with the lyrics slid by `by` seconds.
fn align(lp: &LogProbs, line: &Line, by: f32) -> Option<Vec<(f32, f32)>> {
    align_after(lp, line, by, 0.0)
}

/// align, with no word before `after` (where the line before ended).
fn align_after(lp: &LogProbs, line: &Line, by: f32, after: f32) -> Option<Vec<(f32, f32)>> {
    if !line.start.is_finite() || !line.end.is_finite() || !by.is_finite() || line.end <= line.start {
        return None;
    }
    // Search slightly before the line, as community timestamps vary, but not into the next one: it takes over at its
    // own time, so words found there would never show and the line would stall on its last word shown, then jump.
    let a = (((line.start + by - PAD).max(after + by + LEAD).max(0.0) / FRAME) as usize).min(lp.frames);
    let b = (((line.end + by + LEAD).max(0.0) / FRAME) as usize).min(lp.frames);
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
    let (mut last, mut heard, mut floor, mut word_lead) = (0, 0, after, LEAD);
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
    // A first word heard well before its line, with a pause after it, is the end of the line before (or noise): it starts with the line.
    if res.len() > 1 && res[0].0 < line.start - 0.3 && res[1].0 - res[0].0 > 0.3 {
        res[0] = ((res[1].0 - 0.2).min(line.start).max(res[0].0), res[1].0);
    }
    smooth_bunches(res, &line.words)
}

const SEAM: f32 = 0.65;

/// Each line aligned together with the line it runs straight into, keeping its own words and starting where the
/// line before ended: one path decides where a line hands over to the next, so a line's last word and the next one's
/// first never claim the same sound (which cut a line off before its last word, as the next one took over at its first).
/// Seam spillover and carried `after` are bounded by SEAM so a repeated phrase cannot cascade subsequent lines late.
fn align_all(lp: &LogProbs, lines: &[Line], by: f32) -> Vec<Option<Vec<(f32, f32)>>> {
    let mut after = 0.0f32;
    (0..lines.len())
        .map(|i| {
            let l = &lines[i];
            if i > 0 && (lines[i - 1].end - l.start).abs() >= 0.05 {
                after = 0.0;
            }
            let line_after = after.min(l.start + SEAM);
            let got = match lines.get(i + 1).filter(|n| (l.end - n.start).abs() < 0.05) {
                Some(n) => {
                    // The line's last word ends a word, as it would at a space.
                    let mut words = l.words.clone();
                    if let Some(w) = words.last_mut().filter(|w| !w.ends_with(' ')) {
                        w.push(' ');
                    }
                    words.extend(n.words.iter().cloned());
                    align_after(lp, &Line { start: l.start, end: n.end, words }, by, line_after)
                        .map(|w| w[..l.words.len()].to_vec())
                        .filter(|w| {
                            !w.first().is_some_and(|x| x.0 >= l.end - 0.15)
                                && !w.last().is_some_and(|x| x.1 > l.end + SEAM)
                        })
                }
                None => None,
            }
            .or_else(|| align_after(lp, l, by, line_after))
            .or_else(|| align(lp, l, by));
            if let Some(w) = &got {
                after = w.last().map_or(after, |w| w.1).min(l.end + SEAM);
            }
            got
        })
        .collect()
}

fn word_weight(word: &str) -> f32 {
    word.bytes().filter(|&b| LETTER_LUT[b as usize] != 0).count().max(1) as f32
}

/// Un-bunches runs of words crammed into <65 ms steps after a mid-line CTC stall (or drops totally collapsed lines).
fn smooth_bunches(mut res: Vec<(f32, f32)>, words: &[String]) -> Option<Vec<(f32, f32)>> {
    let n = res.len();
    if n < 3 || n != words.len() {
        return Some(res);
    }
    let weights: Vec<f32> = words.iter().map(|w| word_weight(w)).collect();
    let dt: Vec<f32> = (0..n).map(|i| if i + 1 < n { res[i + 1].0 - res[i].0 } else { res[i].1 - res[i].0 }).collect();
    let collapsed = dt.iter().filter(|&&d| d < 0.065).count();
    if collapsed >= 3 && collapsed * 2 >= n {
        return None;
    }
    let mut i = 0;
    while i < n {
        if dt[i] >= 0.065 {
            i += 1;
            continue;
        }
        let lo = i;
        while i + 1 < n && dt[i + 1] < 0.065 {
            i += 1;
        }
        let hi = i;
        i += 1;
        if hi - lo + 1 < 2 {
            continue;
        }
        let preceded = lo > 0 && res[lo].0 - res[lo - 1].0 > 0.45;
        let followed = hi + 1 < n && res[hi + 1].0 - res[hi].0 > 0.45;
        let (span_start, span_end) = if preceded {
            let s0 = res[lo - 1].0 + (weights[lo - 1] * 0.055).clamp(0.14, 0.35);
            let s1 = if hi + 1 < n { res[hi + 1].0 } else { res[hi].1 };
            (s0, s1)
        } else if followed {
            let run_w: f32 = weights[lo..=hi].iter().sum();
            (res[lo].0, res[hi + 1].0.min(res[lo].0 + run_w * 0.09 + 0.15))
        } else {
            continue;
        };
        let count = (hi - lo + 1) as f32;
        if span_end <= span_start || span_end - span_start < 0.08 * count {
            continue;
        }
        let total_w: f32 = weights[lo..=hi].iter().sum::<f32>().max(1.0);
        let mut cur = span_start;
        for j in lo..=hi {
            let dur = (span_end - span_start) * (weights[j] / total_w);
            let end = if j + 1 == n { (cur + dur).max(cur + 0.08) } else { cur + dur };
            res[j] = (cur, end);
            cur += dur;
        }
        if preceded {
            res[lo - 1].1 = res[lo - 1].1.min(span_start).max(res[lo - 1].0 + 0.05);
        }
    }
    Some(res)
}

/// The whole song heard 20 s at a time, each piece with a second either side so no word is cut at a seam:
/// frame k is the song at k × FRAME seconds.
fn hear_all(session: &mut Session, pcm: &[f32], generation: Option<u64>, on: &dyn Fn(f32)) -> Result<LogProbs, String> {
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
        on(b as f32 / pcm.len() as f32);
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

/// How far (s) the lyrics sit from the song: 2-stage coarse-to-fine search within ±limit (clamped to SLIDE).
/// Requires strong audibility, a solid per-letter & per-line margin, and majority line consensus
/// so reverby/noisy songs never get falsely shifted away from accurate synced timestamps.
fn slide(lp: &LogProbs, lines: &[Line]) -> f32 {
    slide_within(lp, lines, SLIDE)
}

fn slide_within(lp: &LogProbs, lines: &[Line], limit: f32) -> f32 {
    let limit = limit.clamp(0.0, SLIDE);
    if limit < 0.1 {
        return 0.0;
    }
    let prep = prepare_inside(lp, lines);
    if prep.is_empty() {
        return 0.0;
    }
    let mut scratch = FitScratch::default();
    let coarse_steps = (limit * 4.0) as i32; // 0.25 s steps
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
            if s.abs() <= limit {
                let score = fits_prepared(lp, &prep, s, &mut scratch);
                if score > best.1 {
                    best = (s, score);
                }
            }
        }
    }
    if best.0 == 0.0 {
        return 0.0;
    }
    let base_scores: Vec<f32> = prep.iter().map(|l| fit_tokens(lp, l.start, l.end, &l.tokens, 0.0, &mut scratch)).collect();
    let best_scores: Vec<f32> = prep.iter().map(|l| fit_tokens(lp, l.start, l.end, &l.tokens, best.0, &mut scratch)).collect();
    let total_tokens: usize = prep.iter().map(|l| l.tokens.len()).sum::<usize>().max(1);
    let base_sum: f32 = base_scores.iter().sum();
    let best_sum: f32 = best_scores.iter().sum();
    let base_avg = base_sum / prep.len() as f32;
    let best_avg = best_sum / prep.len() as f32;
    let base_per_letter = base_sum / total_tokens as f32;
    let best_per_letter = best_sum / total_tokens as f32;
    let improved = base_scores.iter().zip(&best_scores).filter(|&(b, n)| n > b).count();
    let consensus = prep.len() < 4 || improved * 5 >= prep.len() * 3;
    if best_per_letter > -5.5 && best_per_letter - base_per_letter > 0.35 && best_avg - base_avg > 6.0 && consensus {
        best.0
    } else {
        0.0
    }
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
        assert!(slide_within(&lp, &lines, 1.0).abs() <= 1.0);
        assert_eq!(align(&lp, &lines[0], by).unwrap()[0].0, 12.0 - LEAD - by);
        // Nothing said, nothing slid.
        assert_eq!(slide(&mk_lp(&vec![hot_frame(BLANK); 1500]), &lines), 0.0);

        // Murky/noisy reverb audio where one minority line prefers an offset must not falsely shift accurate lyrics.
        let murk = |hot: Option<usize>| -> Vec<f32> {
            (0..32).map(|i| if i == BLANK { -0.4 } else if Some(i) == hot { -4.5 } else { -5.8 }).collect()
        };
        let mut noisy = vec![murk(None); 1500];
        // Give just line 0 a tiny hint +2s later while lines 1..4 sit flat/inaudible.
        for (k, tok) in spell(&["ABCDEF".into()]).0.into_iter().enumerate() {
            noisy[((12.0 / FRAME) as usize) + k] = murk(Some(tok));
        }
        let many: Vec<Line> = [10.0, 14.0, 18.0, 22.0, 26.0]
            .iter()
            .map(|&start| Line { start, end: start + 0.5, words: vec!["ABCDEF".into()] })
            .collect();
        assert_eq!(slide(&mk_lp(&noisy), &many), 0.0);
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

    #[test]
    fn smooth_bunches_rescues_stalled_rap_line_and_drops_collapsed_lines() {
        let words: Vec<String> = ["YEAH ", "WE ", "GO ", "FAST"].into_iter().map(String::from).collect();
        // Normal pacing passes straight through.
        let normal = vec![(0.0, 0.35), (0.35, 0.65), (0.65, 0.95), (0.95, 1.35)];
        assert_eq!(smooth_bunches(normal.clone(), &words), Some(normal));

        // Stalled first word followed by a bunched tail is smoothly redistributed.
        let stalled = vec![(0.0, 1.50), (1.50, 1.52), (1.52, 1.54), (1.54, 1.66)];
        let fixed = smooth_bunches(stalled, &words).expect("rescued stalled run");
        assert!(fixed[0].1 <= fixed[1].0 + 1e-4 && fixed[0].1 <= 0.36);
        assert!(fixed[1].1 - fixed[1].0 > 0.3);
        assert!(fixed[2].1 - fixed[2].0 > 0.3);
        assert_eq!(fixed[3].0, 1.54);

        // Totally collapsed line falls back to None so proportional estimateWords runs instead.
        let collapsed = vec![(0.0, 0.02), (0.02, 0.04), (0.04, 0.06), (0.06, 0.10)];
        assert_eq!(smooth_bunches(collapsed, &words), None);
    }

    #[test]
    fn schedules_the_heaviest_non_overlapping_sections() {
        // Two light sections beat one heavy one that overlaps both; touching sections are fine.
        let items = [(0.0, 10.0, 5.0), (0.0, 5.0, 3.0), (5.0, 10.0, 3.0), (10.0, 12.0, 1.0), (11.0, 13.0, 0.5), (20.0, 21.0, -1.0)];
        assert_eq!(schedule(&items), vec![1, 2, 3]);
        assert_eq!(schedule(&[]), Vec::<usize>::new());
    }

    fn sung(at: &[(f32, &str)]) -> LogProbs {
        let mut frames = vec![hot_frame(BLANK); 3000]; // a minute
        for &(t, word) in at {
            for (k, tok) in spell(&[word.to_string()]).0.into_iter().enumerate() {
                frames[(t / FRAME) as usize + k * 5] = hot_frame(tok);
            }
        }
        mk_lp(&frames)
    }

    fn sections(lines: &[Line]) -> Vec<Section> {
        lines.iter().enumerate().map(|(id, l)| Section { id, lines: vec![l.clone()] }).collect()
    }

    #[test]
    fn follows_a_remix_that_opens_on_the_hook_and_cuts_the_end() {
        // Written: "AB", hook "CD", "EF", hook "CD". The remix starts 5 s later, opens on the hook, and ends before the last hook.
        let lines: Vec<Line> = [(10.0, "AB"), (20.0, "CD"), (30.0, "EF")].iter().map(|&(start, w)| Line { start, end: start + 0.2, words: vec![w.into()] }).collect();
        let order = [(0, 10.0), (1, 20.0), (2, 30.0), (1, 40.0)];
        let lp = sung(&[(2.0, "CD"), (15.0, "AB"), (25.0, "CD"), (35.0, "EF")]);
        let got = resequence(&lp, &lines, &sections(&lines), &order, true);
        assert_eq!(got.placed.iter().map(|p| p.section_id).collect::<Vec<_>>(), vec![1, 0, 1, 2]);
        for (p, at) in got.placed.iter().zip([2.0, 15.0, 25.0, 35.0]) {
            assert!((p.offset - at).abs() <= 0.5, "{p:?} should sit near {at}");
        }
    }

    #[test]
    fn drops_cut_unique_outro_section_not_heard_in_remix() {
        let lines: Vec<Line> = [(10.0, "AB"), (20.0, "CD"), (30.0, "EF")].iter().map(|&(start, w)| Line { start, end: start + 0.2, words: vec![w.into()] }).collect();
        let order = [(0, 10.0), (1, 20.0), (2, 30.0)];
        let lp = sung(&[(15.0, "AB"), (25.0, "CD")]);
        let got = resequence(&lp, &lines, &sections(&lines), &order, true);
        assert_eq!(got.placed.iter().map(|p| p.section_id).collect::<Vec<_>>(), vec![0, 1]);
    }

    #[test]
    fn keeps_both_of_a_hook_sung_twice_to_open_on() {
        // Written: the hook twice, then a verse. The first hook's words are drowned out (other letters are heard there).
        let hook = |t: f32| vec![Line { start: t, end: t + 2.0, words: vec!["ABCD".into()] }, Line { start: t + 2.0, end: t + 3.6, words: vec!["DCBA".into()] }];
        let verse = vec![Line { start: 14.0, end: 16.0, words: vec!["HIJK".into()] }, Line { start: 16.0, end: 18.0, words: vec!["LMNO".into()] }];
        let lines: Vec<Line> = [hook(6.0), hook(10.0), verse.clone()].concat();
        let secs = [Section { id: 0, lines: hook(6.0) }, Section { id: 1, lines: verse }];
        let order = [(0, 6.0), (0, 10.0), (1, 14.0)];
        let rest = [(10.2, "ABCD"), (12.2, "DCBA"), (14.2, "HIJK"), (16.2, "LMNO")];
        let got = resequence(&sung(&[&[(6.2, "QXZQ"), (8.2, "ZXQZ")][..], &rest].concat()), &lines, &secs, &order, true);
        assert_eq!(got.placed.iter().map(|p| p.section_id).collect::<Vec<_>>(), vec![0, 0, 1]);
        // Each where its lines are heard, less the lead they're shown with.
        for (p, at) in got.placed.iter().zip([6.0, 10.2 - LEAD, 14.2 - LEAD]) {
            assert!((p.offset - at).abs() <= 0.5 && (at == 6.0 || (p.offset - at).abs() <= 0.05), "{p:?} should sit at {at}");
        }
        // Nothing sung there: the edit cut it.
        assert_eq!(resequence(&sung(&rest), &lines, &secs, &order, true).placed.iter().map(|p| p.section_id).collect::<Vec<_>>(), vec![0, 1]);
    }

    #[test]
    fn finds_an_unwritten_hook_by_the_copy_it_sounds_like() {
        // Written: hook, verse, hook. The remix opens on the hook twice, both half drowned out the same way; one of them is
        // written, and the other sounds too unlike the clean hook at the end to pass as its echo, but just like its neighbour.
        let hook = |t: f32| vec![Line { start: t, end: t + 2.0, words: vec!["ABCD".into()] }, Line { start: t + 2.0, end: t + 3.6, words: vec!["DCBA".into()] }];
        let verse = vec![Line { start: 20.0, end: 22.0, words: vec!["HIJK".into()] }, Line { start: 22.0, end: 24.0, words: vec!["LMNO".into()] }];
        let lines: Vec<Line> = [hook(10.0), verse.clone(), hook(30.0)].concat();
        let secs = [Section { id: 0, lines: hook(10.0) }, Section { id: 1, lines: verse }];
        let order = [(0, 10.0), (1, 20.0), (0, 30.0)];
        let drowned = |t: f32| [(t + 0.2, "AQZD"), (t + 2.2, "DZQA")];
        let lp = sung(&[&drowned(4.0)[..], &drowned(10.0), &[(20.2, "HIJK"), (22.2, "LMNO"), (30.2, "ABCD"), (32.2, "DCBA")]].concat());
        let got = resequence(&lp, &lines, &secs, &order, true);
        assert_eq!(got.placed.iter().map(|p| p.section_id).collect::<Vec<_>>(), vec![0, 0, 1, 0]);
        for (p, at) in got.placed.iter().zip([4.0, 10.0]) {
            assert!((p.offset - at).abs() <= 0.5, "{p:?} should sit near {at}");
        }
    }

    #[test]
    fn a_first_word_stranded_before_its_line_starts_with_it() {
        let line = Line { start: 10.0, end: 12.0, words: vec!["A ".into(), "B".into()] };
        let got = align(&sung(&[(9.5, "A"), (10.6, "B")]), &line, 0.0).unwrap();
        assert!((got[0].0 - 10.0).abs() < 0.01, "{got:?}");
        // A pickup sung straight into the line keeps its time.
        assert!(align(&sung(&[(9.5, "A"), (9.75, "B")]), &line, 0.0).unwrap()[0].0 < 9.4);
    }

    #[test]
    fn leaves_lyrics_sung_as_written_alone() {
        let lines: Vec<Line> = [(10.0, "AB"), (20.0, "HI")].iter().map(|&(start, w)| Line { start, end: start + 0.2, words: vec![w.into()] }).collect();
        let got = resequence(&sung(&[(10.0, "AB"), (20.0, "HI")]), &lines, &sections(&lines), &[], false);
        assert!(got.strong && !got.reordered && got.placed.is_empty());
        // Forced, it still finds them where they're written.
        let forced = resequence(&sung(&[(10.0, "AB"), (20.0, "HI")]), &lines, &sections(&lines), &[], true);
        assert_eq!(forced.placed.iter().map(|p| p.section_id).collect::<Vec<_>>(), vec![0, 1]);
    }

    #[test]
    fn auto_sync_places_sections_heard_only_faintly() {
        // A real mix: every letter is a little likely everywhere, and where it's sung only a bit more so,
        // so the right spot beats the rest by ~0.6 a letter. Only an asked-for Auto-Sync goes that low.
        let murk = |hot: Option<usize>| -> Vec<f32> { (0..32).map(|i| if i == BLANK { -0.5 } else if Some(i) == hot { -2.0 } else { -2.6 }).collect() };
        let mut frames = vec![murk(None); 3000];
        for (t, word) in [(30.0, "ABCDEFGH"), (40.0, "IJKLMNOP")] {
            for (k, tok) in spell(&[word.to_string()]).0.into_iter().enumerate() {
                frames[(t / FRAME) as usize + k * 5] = murk(Some(tok));
            }
        }
        let lp = mk_lp(&frames);
        let lines: Vec<Line> = [(10.0, "ABCDEFGH"), (20.0, "IJKLMNOP")].iter().map(|&(start, w)| Line { start, end: start + 1.0, words: vec![w.into()] }).collect();
        assert!(!resequence(&lp, &lines, &sections(&lines), &[], false).reordered);
        let got = resequence(&lp, &lines, &sections(&lines), &[], true);
        assert!(got.reordered, "rigid {} score {}", got.rigid, got.score);
        assert_eq!(got.placed.iter().map(|p| p.section_id).collect::<Vec<_>>(), vec![0, 1]);
        for (p, at) in got.placed.iter().zip([30.0, 40.0]) {
            assert!((p.offset - at).abs() <= 0.5, "{p:?} should sit near {at}");
        }
    }

    #[test]
    fn align_all_does_not_cascade_across_repeated_lines() {
        let lp = sung(&[(10.2, "AB"), (11.2, "CD"), (16.5, "CD"), (18.5, "EF")]);
        let lines = vec![
            Line { start: 10.0, end: 14.0, words: vec!["AB ".into(), "CD".into()] },
            Line { start: 14.0, end: 18.0, words: vec!["CD".into()] },
            Line { start: 18.0, end: 21.0, words: vec!["EF".into()] },
        ];
        let got = align_all(&lp, &lines, 0.0);
        let l0 = got[0].as_ref().expect("line 0 aligned");
        let l2 = got[2].as_ref().expect("line 2 aligned");
        assert!(l0.last().unwrap().1 <= 14.0 + SEAM, "line 0 overflowed past seam: {l0:?}");
        assert!(l2[0].0 < 18.8, "line 2 cascaded late: {l2:?}");
    }

    #[test]
    fn non_latin_empty_tokens_are_not_marked_strong() {
        let lines: Vec<Line> = [(10.0, "こんにちは"), (20.0, "世界")]
            .iter()
            .map(|&(start, w)| Line { start, end: start + 0.5, words: vec![w.into()] })
            .collect();
        let empty: Vec<Line> = lines.iter().map(|l| Line { start: l.start, end: l.end, words: Vec::new() }).collect();
        let lp = mk_lp(&vec![hot_frame(BLANK); 1500]);
        let got = resequence(&lp, &empty, &sections(&empty), &[], false);
        assert!(!got.strong && !got.reordered && got.placed.is_empty());
    }

    #[test]
    fn chorus_only_repeat_does_not_drop_verses() {
        // Four sections written: verse A, chorus C, verse B, verse D; when only chorus C repeats 3 times
        // (enough total letters via repeats, but only 1 unique section), auto-resequencing must not truncate verses.
        let lines: Vec<Line> = [(10.0, "ABCD"), (18.0, "EFGH"), (26.0, "IJKL"), (34.0, "MNOP")]
            .iter()
            .map(|&(start, w)| Line { start, end: start + 0.5, words: vec![w.into()] })
            .collect();
        let order = [(0, 10.0), (1, 18.0), (2, 26.0), (3, 34.0)];
        let lp = sung(&[(5.0, "EFGH"), (14.0, "EFGH"), (23.0, "EFGH")]);
        let got = resequence(&lp, &lines, &sections(&lines), &order, false);
        let summary: Vec<_> = got.placed.iter().map(|p| (p.section_id, p.offset, p.score)).collect();
        assert!(!got.reordered, "single repeated section should not overwrite 4-section song (placed {:?}, rigid {}, score {})", summary, got.rigid, got.score);
    }

    #[test]
    fn does_not_drop_noisy_sections_when_kept_sections_did_not_improve() {
        // Four sections at 10, 18, 26, 34: 0 & 1 are sung through a moderate mix at their written offsets (~ -2.8)
        // while 2 & 3 sit in instrumental/noise (~ -6.3), pulling whole-song `rigid` below STRONG (~ -4.5) so
        // `score - rigid > BETTER`, yet `placed_rigid` (~ -2.8) catches that kept sections 0 & 1 did not improve.
        let murk = |hot: usize| -> Vec<f32> { (0..32).map(|i| if i == hot { -1.5 } else { -5.0 }).collect() };
        let mut frames = vec![hot_frame(BLANK); 3000];
        for (t, word) in [(10.0, "ABCD"), (18.0, "EFGH")] {
            for (k, tok) in spell(&[word.to_string()]).0.into_iter().enumerate() {
                frames[(t / FRAME) as usize + k * 5] = murk(tok);
            }
        }
        let lp = mk_lp(&frames);
        let lines: Vec<Line> = [(10.0, "ABCD"), (18.0, "EFGH"), (26.0, "IJKL"), (34.0, "MNOP")]
            .iter()
            .map(|&(start, w)| Line { start, end: start + 0.5, words: vec![w.into()] })
            .collect();
        let order = [(0, 10.0), (1, 18.0), (2, 26.0), (3, 34.0)];
        let got = resequence(&lp, &lines, &sections(&lines), &order, false);
        assert!(got.rigid <= STRONG, "expected noisy drops to pull rigid <= STRONG, got {}", got.rigid);
        assert!(!got.reordered, "keeping unchanged sections at written offsets must not reorder (score {}, rigid {})", got.score, got.rigid);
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
        let lp = hear_all(&mut session, &pcm, None, &|_| {}).unwrap();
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
        let lp = hear_all(&mut session, &pcm, None, &|_| {}).unwrap();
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
