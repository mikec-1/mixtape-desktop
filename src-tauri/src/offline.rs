//! Offline downloads: songs' streams, already encrypted by the page (offline.ts), kept in the app's data
//! folder and read back through the asset protocol. This side only writes, deletes and measures files.

use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use tauri::ipc::{InvokeBody, Request};
use tauri::{AppHandle, Manager, Runtime};

const MAX_DOWNLOAD_BYTES: usize = 256 * 1024 * 1024;
static TMP_SEQ: AtomicU64 = AtomicU64::new(0);

/// The folder downloads live in. Lets the webview read it: at launch, before anything plays from it.
#[tauri::command]
pub fn downloads_dir<R: Runtime>(app: AppHandle<R>) -> Result<String, String> {
    let dir = dir(&app)?;
    app.asset_protocol_scope().allow_directory(&dir, false).map_err(|e| e.to_string())?;
    Ok(dir.to_string_lossy().into_owned())
}

/// Saves a download: the bytes are the request's body (no JSON in between), its name the x-name header.
#[tauri::command]
pub async fn save_download<R: Runtime>(app: AppHandle<R>, request: Request<'_>) -> Result<(), String> {
    let name = request.headers().get("x-name").and_then(|v| v.to_str().ok()).and_then(named).ok_or("bad name")?;
    let InvokeBody::Raw(bytes) = request.body() else { return Err("no bytes".into()) };
    if bytes.len() > MAX_DOWNLOAD_BYTES {
        return Err("download too large".into());
    }
    let bytes = bytes.clone();
    let folder = dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let path = folder.join(&name);
        let tmp = folder.join(format!("{name}.part.{}", TMP_SEQ.fetch_add(1, Ordering::Relaxed)));
        let res = fs::write(&tmp, &bytes).and_then(|_| fs::rename(&tmp, &path));
        if res.is_err() {
            let _ = fs::remove_file(&tmp);
        }
        res.map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn delete_downloads<R: Runtime>(app: AppHandle<R>, names: Vec<String>) -> Result<(), String> {
    let folder = dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        for name in names.iter().filter_map(|n| named(n)) {
            let _ = fs::remove_file(folder.join(name));
        }
    })
    .await
    .map_err(|e| e.to_string())
}

/// How much room downloads take, in bytes: the songs, then the artwork (its files start art-).
#[tauri::command]
pub async fn downloads_size<R: Runtime>(app: AppHandle<R>) -> Result<(u64, u64), String> {
    let folder = dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        Ok(fs::read_dir(folder).map_err(|e| e.to_string())?.flatten().fold((0, 0), |(songs, art), e| {
            let name = e.file_name();
            let name = name.to_string_lossy();
            if name.contains(".part") || (name.starts_with("remix-") && name.ends_with(".wav")) {
                return (songs, art);
            }
            let n = e.metadata().map(|m| m.len()).unwrap_or(0);
            if name.starts_with("art-") { (songs, art + n) } else { (songs + n, art) }
        }))
    })
    .await
    .map_err(|e| e.to_string())?
}

fn dir<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("downloads");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

/// A song's id as a file name: YouTube's are letters, digits, - and _, and nothing else gets through,
/// so a name can't climb out of the folder (or hit Windows reserved device names).
fn safe(name: &str) -> Option<&str> {
    let ok = !name.is_empty() && name.len() <= 64 && name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_');
    if !ok {
        return None;
    }
    let upper = name.to_ascii_uppercase();
    if matches!(upper.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || ((upper.starts_with("COM") || upper.starts_with("LPT")) && upper.len() == 4 && matches!(upper.as_bytes()[3], b'1'..=b'9'))
    {
        return None;
    }
    Some(name)
}

/// A download's name: a safe one, or a safe one with .wav after it (an edit the song editor rendered, remix.ts).
fn named(name: &str) -> Option<String> {
    match name.strip_suffix(".wav") {
        Some(stem) => safe(stem).map(|s| format!("{s}.wav")),
        None => safe(name).map(str::to_string),
    }
}

#[cfg(test)]
mod tests {
    use super::{named, safe};

    #[test]
    fn names_stay_in_the_folder() {
        assert_eq!(safe("dQw4w9WgXcQ"), Some("dQw4w9WgXcQ"));
        for bad in ["", "../x", "a/b", "a\\b", "x.bin", "file:/etc/passwd", "con", "NUL", "COM1", "lpt9", &"a".repeat(65)] {
            assert_eq!(safe(bad), None, "{bad}");
        }
        assert_eq!(named("remix-ab12.wav").as_deref(), Some("remix-ab12.wav"));
        for bad in ["../x.wav", ".wav", "a.wav.wav", "con.wav", "x.mp3"] {
            assert_eq!(named(bad), None, "{bad}");
        }
    }
}
