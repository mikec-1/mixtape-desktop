//! Signing in to YouTube Music: Google's own sign-in in a private window of its own, which goes on to
//! music.youtube.com once it's done. The cookies that page then has are handed back as one Cookie header for
//! yt.ts to make signed-in calls with, and the window closes. Nothing is kept here: the window is incognito.
use tauri::{webview::PageLoadEvent, AppHandle, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};

#[tauri::command]
pub async fn yt_signin(app: AppHandle) -> Result<String, String> {
    if let Some(w) = app.get_webview_window("ytmusic") { let _ = w.destroy(); }
    let (tx, mut rx) = tauri::async_runtime::channel::<Result<String, String>>(1);
    let done = tx.clone();
    let url = "https://accounts.google.com/ServiceLogin?service=youtube&passive=true&continue=https%3A%2F%2Fmusic.youtube.com%2F";
    let b = WebviewWindowBuilder::new(&app, "ytmusic", WebviewUrl::External(url.parse().unwrap()))
        .title("Sign In to YouTube Music")
        .inner_size(480.0, 680.0)
        .incognito(true);
    // WKWebView's own user agent names no browser, and Google turns those away as "not secure".
    #[cfg(target_os = "macos")]
    let b = b.user_agent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15");
    let w = b
        .on_page_load(move |webview, payload| {
            if payload.event() != PageLoadEvent::Finished || payload.url().host_str() != Some("music.youtube.com") { return }
            let tx = tx.clone();
            // Off the main thread: on Windows reading cookies there deadlocks.
            tauri::async_runtime::spawn(async move {
                let Ok(cookies) = webview.cookies_for_url("https://music.youtube.com/".parse().unwrap()) else { return };
                // Landing there signed out (Cancel on Google's page) brings no SAPISID; keep waiting for a real sign-in.
                if !cookies.iter().any(|c| c.name() == "SAPISID") { return }
                let header = cookies.iter().map(|c| format!("{}={}", c.name(), c.value())).collect::<Vec<_>>().join("; ");
                if tx.try_send(Ok(header)).is_ok() { let _ = webview.destroy(); }
            });
        })
        .build()
        .map_err(|e| e.to_string())?;
    w.on_window_event(move |e| if let WindowEvent::Destroyed = e { let _ = done.try_send(Err("Sign-in was closed".into())); });
    rx.recv().await.unwrap_or(Err("Sign-in was closed".into()))
}
