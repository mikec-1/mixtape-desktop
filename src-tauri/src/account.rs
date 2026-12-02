//! Signing in with Google or Apple from the app: the browser does the signing in, then sends you back to
//! http://127.0.0.1:<port>/callback, where this is listening, with a code for account.ts to exchange. The
//! browser waits there until the app knows how it went, then goes on to a page on mixtaped.tech saying so.
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{Shutdown, TcpListener, TcpStream};
use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};

/// The ports Mixtape's redirect URLs are registered for (docs/accounts.md), tried in turn. Spotify (spotify.ts)
/// asks for its own one port.
const PORTS: [u16; 3] = [53682, 53683, 53684];
const MAX_LINE: u64 = 8192;
const MAX_HEADERS: usize = 64;
const MAX_BODY: usize = 16_384;
static LISTENER: Mutex<Option<TcpListener>> = Mutex::new(None);
/// The browser that came back, waiting to hear how it went (oauth_done).
static PENDING: Mutex<Option<TcpStream>> = Mutex::new(None);
/// Starting again or cancelling gives up on a wait still going.
static ROUND: AtomicU64 = AtomicU64::new(0);

#[tauri::command]
pub async fn oauth_start(port: Option<u16>) -> Result<u16, String> {
    tauri::async_runtime::spawn_blocking(move || {
        ROUND.fetch_add(1, Ordering::SeqCst);
        PENDING.lock().unwrap_or_else(|e| e.into_inner()).take();
        LISTENER.lock().unwrap_or_else(|e| e.into_inner()).take();
        let ports = port.map_or(PORTS.to_vec(), |p| vec![p]);
        let bind = || ports.iter().find_map(|p| TcpListener::bind(("127.0.0.1", *p)).ok());
        let l = bind().or_else(|| {
            std::thread::sleep(Duration::from_millis(250));
            bind()
        }).ok_or("Every sign-in port is in use")?;
        let port = l.local_addr().map_err(|e| e.to_string())?.port();
        *LISTENER.lock().unwrap_or_else(|e| e.into_inner()) = Some(l);
        Ok(port)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn oauth_cancel() {
    ROUND.fetch_add(1, Ordering::SeqCst);
    PENDING.lock().unwrap_or_else(|e| e.into_inner()).take();
    LISTENER.lock().unwrap_or_else(|e| e.into_inner()).take();
}

/// Waits up to fifteen minutes for the browser to come back and returns the query string it brought (code
/// and state, or error). The browser waits on for oauth_done.
#[tauri::command]
pub async fn oauth_wait(state: Option<String>, origin: Option<String>) -> Result<String, String> {
    let l = LISTENER.lock().unwrap_or_else(|e| e.into_inner()).take().ok_or("Sign-in wasn't started")?;
    let round = ROUND.load(Ordering::SeqCst);
    let (query, stream) = tauri::async_runtime::spawn_blocking(move || {
        wait(&l, Duration::from_secs(900), state.as_deref(), origin.as_deref(), || ROUND.load(Ordering::SeqCst) != round)
    })
    .await
    .map_err(|e| e.to_string())??;
    let mut pending = PENDING.lock().unwrap_or_else(|e| e.into_inner());
    if ROUND.load(Ordering::SeqCst) != round {
        return Err("Sign-in was cancelled".into());
    }
    *pending = Some(stream);
    Ok(query)
}

/// Tells the waiting browser how it went: on to `to`, the website's page saying so, or with no website, a
/// page of its own.
#[tauri::command]
pub async fn oauth_done(to: Option<String>, failed: bool) {
    let Some(s) = PENDING.lock().unwrap_or_else(|e| e.into_inner()).take() else { return };
    let _ = tauri::async_runtime::spawn_blocking(move || answer(s, to.as_deref(), failed)).await;
}

fn allowed_redirect(to: &str) -> bool {
    if to.chars().any(|c| c.is_control() || c.is_whitespace()) {
        return false;
    }
    let Ok(u) = reqwest::Url::parse(to) else { return false };
    u.scheme() == "https"
        && u.username().is_empty()
        && u.password().is_none()
        && u.host_str().is_some_and(|h| h.eq_ignore_ascii_case("mixtaped.tech") || h.eq_ignore_ascii_case("www.mixtaped.tech"))
}

fn origin_matches(actual: &str, expected: &str) -> bool {
    if actual.eq_ignore_ascii_case(expected) {
        return true;
    }
    let is_mixtape = |o: &str| o.eq_ignore_ascii_case("https://mixtaped.tech") || o.eq_ignore_ascii_case("https://www.mixtaped.tech");
    is_mixtape(actual) && is_mixtape(expected)
}

fn answer(mut stream: TcpStream, to: Option<&str>, failed: bool) {
    let _ = stream.set_write_timeout(Some(Duration::from_secs(5)));
    // 303, so the website's POST comes back as a plain GET too.
    if let Some(to) = to.filter(|t| allowed_redirect(t)) {
        let _ = write!(stream, "HTTP/1.1 303 See Other\r\nLocation: {to}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
        let _ = stream.flush();
        let _ = stream.shutdown(Shutdown::Write);
        return;
    }
    let (title, says) = if failed { ("That didn’t work.", "Signing in didn’t finish. Go back to Mixtape to try again.") } else { ("You’re in.", "Mixtape is signed in. You can close this tab.") };
    let page = format!(
        "<!doctype html><meta charset=utf-8><meta name=viewport content=\"width=device-width\"><meta name=referrer content=no-referrer><title>Mixtape</title><body style=\"margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0b0c;color:#fff;font-family:-apple-system,BlinkMacSystemFont,system-ui,'Segoe UI',sans-serif\"><main style=\"padding:32px\"><h1 style=\"margin:0;font-size:clamp(48px,8vw,84px);line-height:.9;font-weight:900;letter-spacing:-.05em\">{title}</h1><p style=\"margin:20px 0 0;font-size:17px;color:rgba(255,255,255,.55)\">{says}</p></main><script>history.replaceState(null,'','/')</script>"
    );
    let _ = write!(stream, "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{page}", page.len());
    let _ = stream.flush();
    let _ = stream.shutdown(Shutdown::Write);
}

fn read_capped_line(r: &mut BufReader<&TcpStream>, buf: &mut String) -> std::io::Result<usize> {
    buf.clear();
    let n = r.take(MAX_LINE).read_line(buf)?;
    if n as u64 == MAX_LINE && !buf.ends_with('\n') {
        return Err(std::io::Error::new(std::io::ErrorKind::InvalidData, "line too long"));
    }
    Ok(n)
}

fn param(query: &str, want: &str) -> Option<String> {
    url_form_pairs(query).find(|(k, _)| k == want).map(|(_, v)| v)
}

fn url_form_pairs(s: &str) -> impl Iterator<Item = (String, String)> + '_ {
    s.split('&').filter(|p| !p.is_empty()).filter_map(|p| {
        let (k, v) = p.split_once('=').unwrap_or((p, ""));
        Some((pct_decode(k)?, pct_decode(v)?))
    })
}

fn pct_decode(s: &str) -> Option<String> {
    let mut out = Vec::with_capacity(s.len());
    let b = s.as_bytes();
    let mut i = 0;
    while i < b.len() {
        match b[i] {
            b'+' => { out.push(b' '); i += 1; }
            b'%' if i + 2 < b.len() => {
                let hex = std::str::from_utf8(&b[i + 1..i + 3]).ok()?;
                out.push(u8::from_str_radix(hex, 16).ok()?);
                i += 3;
            }
            b'%' => return None,
            c => { out.push(c); i += 1; }
        }
    }
    String::from_utf8(out).ok()
}

fn wait(
    l: &TcpListener,
    timeout: Duration,
    expected_state: Option<&str>,
    expected_origin: Option<&str>,
    cancelled: impl Fn() -> bool,
) -> Result<(String, TcpStream), String> {
    l.set_nonblocking(true).map_err(|e| e.to_string())?;
    let end = Instant::now() + timeout;
    while Instant::now() < end && !cancelled() {
        let Ok((mut stream, _)) = l.accept() else {
            std::thread::sleep(Duration::from_millis(100));
            continue;
        };
        let _ = stream.set_nonblocking(false);
        let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
        let _ = stream.set_write_timeout(Some(Duration::from_secs(5)));
        let mut r = BufReader::new(&stream);
        let mut line = String::new();
        if read_capped_line(&mut r, &mut line).is_err() || line.is_empty() {
            continue;
        }
        let mut parts = line.split_whitespace();
        let method = parts.next().unwrap_or("");
        let path = parts.next().unwrap_or("");
        if !matches!(method, "GET" | "POST") {
            let _ = stream.write_all(b"HTTP/1.1 405 Method Not Allowed\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
            continue;
        }
        // Only exact /callback or /callback?...; anything else (e.g. favicon) gets a 404 and we wait on.
        let rest = if path == "/callback" {
            ""
        } else if let Some(q) = path.strip_prefix("/callback?") {
            q
        } else {
            let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
            continue;
        };

        let mut len: usize = 0;
        let mut origin_hdr: Option<String> = None;
        let mut h = String::new();
        let mut header_count = 0usize;
        let mut bad_headers = false;
        while header_count < MAX_HEADERS {
            let Ok(n) = read_capped_line(&mut r, &mut h) else {
                bad_headers = true;
                break;
            };
            if n == 0 || h == "\r\n" || h == "\n" {
                break;
            }
            header_count += 1;
            if let Some((k, v)) = h.split_once(':') {
                if k.trim().eq_ignore_ascii_case("content-length") {
                    len = v.trim().parse().unwrap_or(usize::MAX);
                } else if k.trim().eq_ignore_ascii_case("origin") {
                    origin_hdr = Some(v.trim().to_string());
                }
            }
        }
        if bad_headers || header_count >= MAX_HEADERS {
            let _ = stream.write_all(b"HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
            continue;
        }
        if method == "POST" && len > MAX_BODY {
            let _ = stream.write_all(b"HTTP/1.1 413 Payload Too Large\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
            continue;
        }
        if method == "POST"
            && let Some(want_origin) = expected_origin
            && !origin_hdr.as_deref().is_some_and(|o| {
                origin_matches(o, want_origin) || (expected_state.is_some() && o == "null")
            })
        {
            let _ = stream.write_all(b"HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
            continue;
        }

        let mut body = String::new();
        if method == "POST" && len > 0 {
            let mut b = vec![0; len];
            if r.read_exact(&mut b).is_err() {
                continue;
            }
            body = String::from_utf8_lossy(&b).into_owned();
        }
        let query = if method == "POST" && !body.is_empty() { body } else { rest.to_string() };
        if let Some(want_state) = expected_state
            && param(&query, "state").as_deref() != Some(want_state)
        {
            let page = "<!doctype html><meta charset=utf-8><meta name=viewport content=\"width=device-width\"><title>Mixtape</title><body style=\"margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0b0c;color:#fff;font-family:-apple-system,BlinkMacSystemFont,system-ui,'Segoe UI',sans-serif\"><main style=\"padding:32px;max-width:440px\"><h1 style=\"margin:0;font-size:clamp(36px,6vw,56px);line-height:.95;font-weight:900;letter-spacing:-.04em\">Sign-in expired.</h1><p style=\"margin:16px 0 0;font-size:16px;color:rgba(255,255,255,.6)\">This sign-in link expired. Go back to Mixtape and try again.</p></main>";
            let _ = write!(stream, "HTTP/1.1 400 Bad Request\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{page}", page.len());
            let _ = stream.flush();
            continue;
        }
        drop(r);
        return Ok((query, stream));
    }
    Err(if cancelled() { "Sign-in was started again" } else { "Sign-in timed out" }.into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Read;

    fn get(port: u16, path: &str) -> String {
        let mut s = TcpStream::connect(("127.0.0.1", port)).unwrap();
        write!(s, "GET {path} HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n").unwrap();
        let mut out = String::new();
        s.read_to_string(&mut out).unwrap();
        out
    }

    // The app's half of a sign-in: wait, then say how it went.
    fn finish(l: &TcpListener, to: Option<&str>, failed: bool, state: Option<&str>, origin: Option<&str>) -> String {
        let (query, stream) = wait(l, Duration::from_secs(5), state, origin, || false).unwrap();
        answer(stream, to, failed);
        query
    }

    #[test]
    fn hands_back_the_callback_query() {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = l.local_addr().unwrap().port();
        let browser = std::thread::spawn(move || (get(port, "/favicon.ico"), get(port, "/callbackfoo?code=bad"), get(port, "/callback?code=abc-123&state=xyz")));
        assert_eq!(finish(&l, None, false, Some("xyz"), None), "code=abc-123&state=xyz");
        let (favicon, bad_path, callback) = browser.join().unwrap();
        assert!(favicon.starts_with("HTTP/1.1 404"));
        assert!(bad_path.starts_with("HTTP/1.1 404"));
        assert!(callback.starts_with("HTTP/1.1 200") && callback.contains("You’re in"));
    }

    #[test]
    fn ignores_wrong_state_and_origin_then_accepts_posted_session() {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = l.local_addr().unwrap().port();
        let body = "state=xyz&code=one-time-pkce";
        let t = std::thread::spawn(move || {
            let bad_state = get(port, "/callback?state=evil&error=fake");
            let mut s1 = TcpStream::connect(("127.0.0.1", port)).unwrap();
            write!(s1, "POST /callback HTTP/1.1\r\nHost: 127.0.0.1\r\nOrigin: https://evil.example\r\nContent-Length: {}\r\n\r\n{body}", body.len()).unwrap();
            let mut bad_origin = String::new();
            let _ = s1.read_to_string(&mut bad_origin);
            let mut s2 = TcpStream::connect(("127.0.0.1", port)).unwrap();
            write!(s2, "POST /callback HTTP/1.1\r\nHost: 127.0.0.1\r\nOrigin: https://www.mixtaped.tech\r\nContent-Type: application/x-www-form-urlencoded\r\nContent-Length: {}\r\n\r\n{body}", body.len()).unwrap();
            let mut ok = String::new();
            let _ = s2.read_to_string(&mut ok);
            (bad_state, bad_origin, ok)
        });
        assert_eq!(finish(&l, None, false, Some("xyz"), Some("https://www.mixtaped.tech")), body);
        let (bad_state, bad_origin, ok) = t.join().unwrap();
        assert!(bad_state.starts_with("HTTP/1.1 400"));
        assert!(bad_origin.starts_with("HTTP/1.1 403"));
        assert!(ok.starts_with("HTTP/1.1 200"));

        // Accepts Origin: null (from referrer no-referrer POST) and apex mixtaped.tech when state matches
        let l2 = TcpListener::bind("127.0.0.1:0").unwrap();
        let port2 = l2.local_addr().unwrap().port();
        let t2 = std::thread::spawn(move || {
            let mut s = TcpStream::connect(("127.0.0.1", port2)).unwrap();
            write!(s, "POST /callback HTTP/1.1\r\nHost: 127.0.0.1\r\nOrigin: null\r\nContent-Length: {}\r\n\r\n{body}", body.len()).unwrap();
            let mut res = String::new();
            let _ = s.read_to_string(&mut res);
            res
        });
        assert_eq!(finish(&l2, None, false, Some("xyz"), Some("https://www.mixtaped.tech")), body);
        assert!(t2.join().unwrap().starts_with("HTTP/1.1 200"));

        let l3 = TcpListener::bind("127.0.0.1:0").unwrap();
        let port3 = l3.local_addr().unwrap().port();
        let t3 = std::thread::spawn(move || {
            let mut s = TcpStream::connect(("127.0.0.1", port3)).unwrap();
            write!(s, "POST /callback HTTP/1.1\r\nHost: 127.0.0.1\r\nOrigin: https://mixtaped.tech\r\nContent-Length: {}\r\n\r\n{body}", body.len()).unwrap();
            let mut res = String::new();
            let _ = s.read_to_string(&mut res);
            res
        });
        assert_eq!(finish(&l3, None, false, Some("xyz"), Some("https://www.mixtaped.tech")), body);
        assert!(t3.join().unwrap().starts_with("HTTP/1.1 200"));
    }

    #[test]
    fn says_so_when_it_failed_or_nobody_came() {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = l.local_addr().unwrap().port();
        let browser = std::thread::spawn(move || get(port, "/callback?error=access_denied&error_description=No"));
        assert_eq!(finish(&l, None, true, None, None), "error=access_denied&error_description=No");
        assert!(browser.join().unwrap().contains("didn’t finish"));
        assert_eq!(wait(&l, Duration::from_millis(300), None, None, || false).unwrap_err(), "Sign-in timed out");
        assert_eq!(wait(&l, Duration::from_secs(5), None, None, || true).unwrap_err(), "Sign-in was started again");
    }

    #[test]
    fn sends_the_browser_on_to_mixtaped_tech_only() {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = l.local_addr().unwrap().port();
        let browser = std::thread::spawn(move || get(port, "/callback?code=abc"));
        assert_eq!(finish(&l, Some("https://www.mixtaped.tech/signed-up"), false, None, None), "code=abc");
        let ok = browser.join().unwrap();
        assert!(ok.starts_with("HTTP/1.1 303") && ok.contains("Location: https://www.mixtaped.tech/signed-up\r\n"));

        let l2 = TcpListener::bind("127.0.0.1:0").unwrap();
        let port2 = l2.local_addr().unwrap().port();
        let b2 = std::thread::spawn(move || get(port2, "/callback?code=abc"));
        finish(&l2, Some("https://evil.example/phish"), false, None, None);
        assert!(b2.join().unwrap().starts_with("HTTP/1.1 200"));
    }

    #[test]
    fn never_puts_a_line_break_in_the_redirect() {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = l.local_addr().unwrap().port();
        let browser = std::thread::spawn(move || get(port, "/callback?code=abc"));
        finish(&l, Some("https://www.mixtaped.tech/\r\nSet-Cookie: a=b"), false, None, None);
        let ok = browser.join().unwrap();
        assert!(ok.starts_with("HTTP/1.1 200") && !ok.contains("Set-Cookie"));
    }
}
