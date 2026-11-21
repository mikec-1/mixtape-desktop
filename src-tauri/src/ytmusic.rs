//! Signing in to YouTube Music: Google's account chooser in a window of its own, which goes on to
//! music.youtube.com once you've picked or signed in. The window hides as it gets there, and the cookies it has are
//! handed back as one Cookie header for yt.ts to make signed-in calls with. Google remembers your accounts here, so
//! the next time it's one click.
use tauri::{webview::PageLoadEvent, AppHandle, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};

#[tauri::command]
pub async fn yt_signin(app: AppHandle) -> Result<String, String> {
    if let Some(w) = app.get_webview_window("ytmusic") { let _ = w.destroy(); }
    let (tx, mut rx) = tauri::async_runtime::channel::<Result<String, String>>(1);
    let done = tx.clone();
    let url = "https://accounts.google.com/AccountChooser?service=youtube&continue=https%3A%2F%2Fmusic.youtube.com%2F";
    let b = WebviewWindowBuilder::new(&app, "ytmusic", WebviewUrl::External(url.parse().unwrap()))
        .title("Sign In to YouTube Music")
        .inner_size(480.0, 680.0)
        .center();
    // WKWebView's own user agent names no browser, and Google turns those away as "not secure".
    #[cfg(target_os = "macos")]
    let b = b.user_agent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15");
    let w = b
        .on_page_load(move |webview, payload| {
            if payload.url().host_str() != Some("music.youtube.com") { return }
            // Signed in: YouTube Music's own page is never shown, only Mixtape importing.
            let _ = webview.hide();
            if payload.event() != PageLoadEvent::Finished { return }
            let tx = tx.clone();
            // Off the main thread: on Windows reading cookies there deadlocks.
            tauri::async_runtime::spawn(async move {
                // Every cookie music.youtube.com is sent: Google's sit on .youtube.com, which cookies_for_url leaves out
                // (it only takes the exact host).
                let Ok(all) = webview.cookies() else { return };
                let cookies: Vec<_> = all.iter().filter(|c| c.domain().is_some_and(|d| { let d = d.trim_start_matches('.'); d == "music.youtube.com" || d == "youtube.com" })).collect();
                // Landing there signed out (Cancel on Google's page) brings no SAPISID: that's a cancel.
                let signed = cookies.iter().any(|c| c.name() == "SAPISID");
                let header = cookies.iter().map(|c| format!("{}={}", c.name(), c.value())).collect::<Vec<_>>().join("; ");
                if tx.try_send(if signed { Ok(header) } else { Err("Sign-in was closed".into()) }).is_ok() { let _ = webview.destroy(); }
            });
        })
        .build()
        .map_err(|e| e.to_string())?;
    w.on_window_event(move |e| if let WindowEvent::Destroyed = e { let _ = done.try_send(Err("Sign-in was closed".into())); });
    rx.recv().await.unwrap_or(Err("Sign-in was closed".into()))
}
