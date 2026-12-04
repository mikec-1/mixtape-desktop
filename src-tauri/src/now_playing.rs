//! Native macOS Control Center / Media Keys integration via MediaPlayer.framework
//! (MPNowPlayingInfoCenter + MPRemoteCommandCenter). Required when audio runs in Rust
//! outside WKWebView, because WebKit's built-in MediaSession only triggers for <audio>.

use block2::RcBlock;
use objc2::rc::Retained;
use objc2::runtime::{AnyClass, AnyObject};
use objc2::{msg_send, sel, AnyThread};
use objc2_app_kit::NSImage;
use objc2_foundation::{NSData, NSSize, NSString};
use std::ptr::NonNull;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};
use tauri::{AppHandle, Emitter};

#[link(name = "MediaPlayer", kind = "framework")]
unsafe extern "C" {
    static MPMediaItemPropertyTitle: *const AnyObject;
    static MPMediaItemPropertyArtist: *const AnyObject;
    static MPMediaItemPropertyAlbumTitle: *const AnyObject;
    static MPMediaItemPropertyPlaybackDuration: *const AnyObject;
    static MPMediaItemPropertyArtwork: *const AnyObject;
    static MPNowPlayingInfoPropertyElapsedPlaybackTime: *const AnyObject;
    static MPNowPlayingInfoPropertyPlaybackRate: *const AnyObject;
}

static APP: OnceLock<AppHandle> = OnceLock::new();
static ART_CACHE: OnceLock<Mutex<(String, Vec<u8>)>> = OnceLock::new();
static ART_GEN: AtomicU64 = AtomicU64::new(0);
static TOKENS: OnceLock<Mutex<Vec<usize>>> = OnceLock::new();

fn art_cache() -> &'static Mutex<(String, Vec<u8>)> {
    ART_CACHE.get_or_init(|| Mutex::new((String::new(), Vec::new())))
}

pub fn init(app: AppHandle) {
    if APP.set(app.clone()).is_err() {
        return;
    }
    let _ = app.clone().run_on_main_thread(move || unsafe {
        let Some(rcc_cls) = AnyClass::get(c"MPRemoteCommandCenter") else { return };
        let center: *mut AnyObject = msg_send![rcc_cls, sharedCommandCenter];
        let Some(center) = center.as_ref() else { return };

        let mut tokens = Vec::new();
        for (sel_name, key) in [
            (sel!(playCommand), "play"),
            (sel!(pauseCommand), "pause"),
            (sel!(togglePlayPauseCommand), "toggle"),
            (sel!(nextTrackCommand), "next"),
            (sel!(previousTrackCommand), "prev"),
        ] {
            let cmd: *mut AnyObject = msg_send![center, performSelector: sel_name];
            if let Some(cmd) = cmd.as_ref() {
                let _: () = msg_send![cmd, setEnabled: true];
                let k = key;
                let block = RcBlock::new(move |_ev: NonNull<AnyObject>| -> isize {
                    if let Some(a) = APP.get() {
                        let _ = a.emit("native-media-key", k);
                    }
                    0 // MPRemoteCommandHandlerStatusSuccess
                });
                let token: *mut AnyObject = msg_send![cmd, addTargetWithHandler: &*block];
                if !token.is_null() {
                    let _: *mut AnyObject = msg_send![token, retain];
                    tokens.push(token as usize);
                }
            }
        }

        let seek_cmd: *mut AnyObject = msg_send![center, changePlaybackPositionCommand];
        if let Some(seek_cmd) = seek_cmd.as_ref() {
            let _: () = msg_send![seek_cmd, setEnabled: true];
            let block = RcBlock::new(move |ev: NonNull<AnyObject>| -> isize {
                let pos: f64 = msg_send![ev.as_ref(), positionTime];
                if pos.is_finite() {
                    if let Some(a) = APP.get() {
                        let _ = a.emit("native-media-seek", pos);
                    }
                }
                0
            });
            let token: *mut AnyObject = msg_send![seek_cmd, addTargetWithHandler: &*block];
            if !token.is_null() {
                let _: *mut AnyObject = msg_send![token, retain];
                tokens.push(token as usize);
            }
        }
        let _ = TOKENS.get_or_init(|| Mutex::new(Vec::new())).lock().map(|mut v| v.extend(tokens));
    });
}

fn apply_now_playing(
    app: &AppHandle,
    title: String,
    artist: String,
    album: Option<String>,
    art_bytes: Option<Vec<u8>>,
    duration: f64,
    elapsed: f64,
    rate: f64,
    playing: bool,
) {
    let _ = app.clone().run_on_main_thread(move || unsafe {
        let Some(npc_cls) = AnyClass::get(c"MPNowPlayingInfoCenter") else { return };
        let center: *mut AnyObject = msg_send![npc_cls, defaultCenter];
        let Some(center) = center.as_ref() else { return };
        let Some(dict_cls) = AnyClass::get(c"NSMutableDictionary") else { return };
        let Some(num_cls) = AnyClass::get(c"NSNumber") else { return };

        let info: Retained<AnyObject> = msg_send![dict_cls, dictionary];
        let put = |key: *const AnyObject, val: &AnyObject| {
            if !key.is_null() {
                let _: () = msg_send![&*info, setObject: val, forKey: key];
            }
        };

        let ns_title = NSString::from_str(&title);
        put(MPMediaItemPropertyTitle, &*(ns_title.as_ref() as *const NSString as *const AnyObject));
        let ns_artist = NSString::from_str(&artist);
        put(MPMediaItemPropertyArtist, &*(ns_artist.as_ref() as *const NSString as *const AnyObject));
        if let Some(al) = album.as_deref().filter(|s| !s.is_empty()) {
            let ns_album = NSString::from_str(al);
            put(MPMediaItemPropertyAlbumTitle, &*(ns_album.as_ref() as *const NSString as *const AnyObject));
        }

        if duration.is_finite() && duration > 0.0 {
            let n: Retained<AnyObject> = msg_send![num_cls, numberWithDouble: duration];
            put(MPMediaItemPropertyPlaybackDuration, &*n);
        }
        if elapsed.is_finite() && elapsed >= 0.0 {
            let n: Retained<AnyObject> = msg_send![num_cls, numberWithDouble: elapsed];
            put(MPNowPlayingInfoPropertyElapsedPlaybackTime, &*n);
        }
        let rate_num: Retained<AnyObject> = msg_send![num_cls, numberWithDouble: if playing { rate } else { 0.0 }];
        put(MPNowPlayingInfoPropertyPlaybackRate, &*rate_num);

        if let Some(bytes) = art_bytes {
            if let Some(art_cls) = AnyClass::get(c"MPMediaItemArtwork") {
                let data = NSData::with_bytes(&bytes);
                if let Some(img) = NSImage::initWithData(NSImage::alloc(), &data) {
                    let size: NSSize = img.size();
                    let bounds = if size.width > 0.0 && size.height > 0.0 { size } else { NSSize::new(512.0, 512.0) };
                    let block = RcBlock::new(move |_req: NSSize| -> *mut NSImage {
                        Retained::into_raw(img.clone())
                    });
                    let alloc: *mut AnyObject = msg_send![art_cls, alloc];
                    let art_obj: *mut AnyObject = msg_send![alloc, initWithBoundsSize: bounds, requestHandler: &*block];
                    if let Some(art_ref) = art_obj.as_ref() {
                        put(MPMediaItemPropertyArtwork, art_ref);
                        let _: () = msg_send![art_obj, release];
                    }
                }
            }
        }

        let _: () = msg_send![center, setNowPlayingInfo: &*info];
        let state: usize = if playing { 1 } else { 2 }; // MPNowPlayingPlaybackStatePlaying / Paused
        let _: () = msg_send![center, setPlaybackState: state];
    });
}

#[tauri::command]
pub fn now_playing_set(
    app: AppHandle,
    title: String,
    artist: String,
    album: Option<String>,
    artwork: Option<String>,
    duration: f64,
    elapsed: f64,
    rate: f64,
    playing: bool,
) {
    let art_url = artwork.unwrap_or_default();
    let cached = {
        let g = art_cache().lock().unwrap();
        if !art_url.is_empty() && g.0 == art_url && !g.1.is_empty() {
            Some(g.1.clone())
        } else {
            None
        }
    };

    apply_now_playing(&app, title.clone(), artist.clone(), album.clone(), cached.clone(), duration, elapsed, rate, playing);

    if cached.is_none() && !art_url.is_empty() {
        let epoch = ART_GEN.fetch_add(1, Ordering::AcqRel) + 1;
        tauri::async_runtime::spawn(async move {
            let bytes = if art_url.starts_with("http://") || art_url.starts_with("https://") {
                match reqwest::get(&art_url).await {
                    Ok(r) if r.status().is_success() => r.bytes().await.ok().map(|b| b.to_vec()),
                    _ => None,
                }
            } else {
                std::fs::read(&art_url).ok()
            };
            let Some(bytes) = bytes.filter(|b| !b.is_empty()) else { return };
            {
                let mut g = art_cache().lock().unwrap();
                *g = (art_url, bytes.clone());
            }
            if ART_GEN.load(Ordering::Relaxed) == epoch {
                apply_now_playing(&app, title, artist, album, Some(bytes), duration, elapsed, rate, playing);
            }
        });
    }
}
