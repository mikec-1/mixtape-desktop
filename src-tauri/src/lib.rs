use tauri::{webview::PageLoadEvent, Manager, RunEvent, WebviewUrl, WebviewWindowBuilder, WindowEvent};

mod account;
#[cfg(not(all(target_os = "macos", target_arch = "x86_64")))]
mod align;
mod discord;
mod local;
mod offline;
mod subject;
mod ytmusic;

/// Lets the mini player and the menu bar player float over other apps' full-screen spaces (a Chrome
/// video, say). macOS only shows a regular app's windows there if they're non-activating panels, so
/// the window is turned into one: an NSPanel subclass that can still take key (for its buttons and
/// search), joins every space as a full-screen auxiliary, and stays put when Mixtape isn't frontmost.
/// Its own class is kept to put back before it closes (sink): WebKit unregisters its observers of the
/// window as the page goes, and under another class that throws, which aborts the app.
#[cfg(target_os = "macos")]
static LIQUID_ZOOM: std::sync::Mutex<f64> = std::sync::Mutex::new(0.0); // the zoom the Liquid Glass panes were last built at
static FLOATED: std::sync::Mutex<Vec<(String, usize)>> = std::sync::Mutex::new(Vec::new());

/// Whether this build times lyrics' words from the song (align.rs): not on Intel Macs, which ort has no build for.
#[tauri::command]
fn can_align() -> bool {
    cfg!(not(all(target_os = "macos", target_arch = "x86_64")))
}

/// Settings → Appearance → Liquid Glass: macOS 26's own glass (NSGlassEffectView) as separate panels under the page, one per
/// [x, y, width, height, corner radius, anchor, reach x, reach width] the page sends in its pixels: the sidebar (anchor 0, left), the queue (1, right)
/// and the player bar (2, bottom). They sit in one glass container behind the web view, which is clear over them. An empty list
/// takes them away. False where macOS has no Liquid Glass (before 26), so the page keeps its CSS glass.
/// Moves the window with the mouse until it's let go, in place of macOS's own window drag: while macOS drags a window, Liquid Glass
/// behind ours samples only the desktop (its colours flash through), where moving it ourselves keeps the windows behind in the glass.
/// At a screen's edge macOS takes over again, so dragging there still tiles the window.
#[tauri::command]
fn drag(window: tauri::WebviewWindow) {
    #[cfg(target_os = "macos")]
    let _ = window.clone().run_on_main_thread(move || unsafe {
        use objc2::{msg_send, runtime::{AnyClass, AnyObject}};
        use objc2_foundation::{NSPoint, NSRect};
        let Ok(ns) = window.ns_window() else { return };
        let ns = &*(ns as *const AnyObject);
        let event = AnyClass::get(c"NSEvent").unwrap();
        let held: usize = msg_send![event, pressedMouseButtons];
        if held & 1 == 0 { return } // already let go before this ran
        let start: NSPoint = msg_send![event, mouseLocation];
        let frame: NSRect = msg_send![ns, frame];
        let mode = objc2_foundation::NSString::from_str("NSEventTrackingRunLoopMode");
        let never: *mut AnyObject = msg_send![AnyClass::get(c"NSDate").unwrap(), distantFuture];
        loop {
            // Left mouse up (2) or dragged (6).
            let e: *mut AnyObject = msg_send![ns, nextEventMatchingMask: (1u64 << 2) | (1u64 << 6), untilDate: never, inMode: &*mode, dequeue: true];
            let Some(e) = e.as_ref() else { break };
            let p: NSPoint = msg_send![event, mouseLocation];
            let kind: usize = msg_send![e, type];
            if kind == 2 { break }
            // The screen under the mouse: at its edges (or with Option held) macOS takes the drag over, so it can tile the window.
            let screens: &objc2_foundation::NSArray<AnyObject> = msg_send![AnyClass::get(c"NSScreen").unwrap(), screens];
            let Some(screen) = screens.to_vec().into_iter().find(|s| { let f: NSRect = msg_send![&**s, frame]; p.x >= f.origin.x && p.x < f.origin.x + f.size.width && p.y >= f.origin.y && p.y < f.origin.y + f.size.height }) else { continue };
            let (f, top): (NSRect, NSRect) = (msg_send![&*screen, frame], msg_send![&*screen, visibleFrame]);
            let option: usize = msg_send![e, modifierFlags];
            if p.x <= f.origin.x + 1.0 || p.x >= f.origin.x + f.size.width - 2.0 || p.y >= (top.origin.y + top.size.height).min(f.origin.y + f.size.height - 2.0) || option & (1 << 19) != 0 {
                let _: () = msg_send![ns, performWindowDragWithEvent: e];
                break;
            }
            // Never up under the menu bar.
            let y = (frame.origin.y + p.y - start.y).min(top.origin.y + top.size.height - frame.size.height);
            let _: () = msg_send![ns, setFrameOrigin: NSPoint::new(frame.origin.x + p.x - start.x, y)];
        }
    });
    #[cfg(not(target_os = "macos"))]
    let _ = window;
}

/// Whether this Mac has Liquid Glass (macOS 26 or later), so Settings only offers it there.
#[tauri::command]
fn can_liquid() -> bool {
    #[cfg(target_os = "macos")]
    return objc2::runtime::AnyClass::get(c"NSGlassEffectView").is_some() && objc2::runtime::AnyClass::get(c"NSGlassEffectContainerView").is_some();
    #[cfg(not(target_os = "macos"))]
    false
}

// New Release Alerts on macOS, through the system's notification centre. The plugin's requestPermission always says
// yes on desktop, so the system only asked at the first alert, which never showed; and once this centre has asked,
// macOS refuses the plugin's older way of sending. So asking and sending both go through here.
#[cfg(target_os = "macos")]
mod alerts {
    use objc2::{define_class, msg_send, rc::Retained, runtime::{Bool, NSObject, NSObjectProtocol, ProtocolObject}, ClassType};
    use objc2_foundation::{NSBundle, NSError, NSString};
    use objc2_user_notifications::*;
    define_class!(
        // Shows an alert while Mixtape is in front too, as it does when it isn't.
        #[unsafe(super(NSObject))]
        #[name = "MixtapeAlerts"]
        struct Front;
        unsafe impl NSObjectProtocol for Front {}
        unsafe impl UNUserNotificationCenterDelegate for Front {
            #[unsafe(method(userNotificationCenter:willPresentNotification:withCompletionHandler:))]
            fn will_present(&self, _: &UNUserNotificationCenter, _: &UNNotification, done: &block2::DynBlock<dyn Fn(UNNotificationPresentationOptions)>) {
                done.call((UNNotificationPresentationOptions::Banner | UNNotificationPresentationOptions::List | UNNotificationPresentationOptions::Sound,));
            }
        }
    );
    // An unbundled dev build has no bundle id, and the centre would crash it.
    fn center() -> Option<Retained<UNUserNotificationCenter>> {
        NSBundle::mainBundle().bundleIdentifier()?;
        let c = UNUserNotificationCenter::currentNotificationCenter();
        static FRONT: std::sync::Once = std::sync::Once::new();
        FRONT.call_once(|| { let f: Retained<Front> = unsafe { msg_send![Front::class(), new] }; c.setDelegate(Some(ProtocolObject::from_ref(&*f))); std::mem::forget(f) }); // the centre holds it weakly
        Some(c)
    }
    pub fn ask() -> Option<std::sync::mpsc::Receiver<bool>> {
        let (tx, rx) = std::sync::mpsc::channel();
        let c = center()?;
        c.requestAuthorizationWithOptions_completionHandler(UNAuthorizationOptions::Alert | UNAuthorizationOptions::Badge | UNAuthorizationOptions::Sound, &block2::RcBlock::new(move |ok: Bool, _: *mut NSError| { let _ = tx.send(ok.as_bool()); }));
        Some(rx)
    }
    pub fn send(title: &str, body: &str) {
        let Some(c) = center() else { return };
        let content = UNMutableNotificationContent::new();
        content.setTitle(&NSString::from_str(title));
        content.setBody(&NSString::from_str(body));
        // Named by what it says, so the same release never shows twice.
        c.addNotificationRequest_withCompletionHandler(&UNNotificationRequest::requestWithIdentifier_content_trigger(&NSString::from_str(&format!("{title}\n{body}")), &content, None), None);
    }
}
#[tauri::command]
async fn allow_alerts() -> bool {
    #[cfg(target_os = "macos")]
    if let Some(rx) = alerts::ask() { return tauri::async_runtime::spawn_blocking(move || rx.recv().unwrap_or(false)).await.unwrap_or(false) }
    true
}
#[cfg(target_os = "macos")]
#[tauri::command]
fn alert(title: String, body: String) { alerts::send(&title, &body) }

#[tauri::command]
fn liquid(window: tauri::WebviewWindow, panels: Vec<[f64; 8]>, zoom: f64, width: f64, back: Option<[f64; 4]>, veil: Option<[f64; 4]>) -> bool {
    #[cfg(target_os = "macos")]
    {
        use objc2::runtime::AnyClass;
        let (Some(_), Some(_)) = (AnyClass::get(c"NSGlassEffectView"), AnyClass::get(c"NSGlassEffectContainerView")) else { return false };
        let win = window.clone();
        let _ = window.with_webview(move |w| unsafe {
            use objc2::{msg_send, rc::Retained, runtime::AnyObject};
            use objc2_app_kit::NSAutoresizingMaskOptions as M;
            use objc2_core_foundation::{CGPoint, CGRect, CGSize};
            use objc2_core_graphics::{CGColor, CGMutablePath};
            use objc2_foundation::{NSPoint, NSRect, NSSize};
            use objc2_quartz_core::{kCAFillRuleEvenOdd, CAShapeLayer};
            let id = objc2_foundation::NSString::from_str("mixtape.liquid"); // to find our container again
            let back_id = objc2_foundation::NSString::from_str("mixtape.liquid.back");
            let web = &*(w.inner() as *const AnyObject);
            let parent: *mut AnyObject = msg_send![web, superview];
            let Some(parent) = parent.as_ref() else { return };
            let bounds: NSRect = msg_send![parent, bounds];
            let flipped: bool = msg_send![parent, isFlipped];
            // Panels measured before the page laid out at this zoom would land in the wrong place for a frame: skip them, it sends again once it has.
            // (The exact zoom, not one worked out from the width: a rounded width gave a slightly different one each time, and resizing the glass flickers.)
            if width > 0.0 && (bounds.size.width / width - zoom).abs() > 0.02 { return }
            // A new zoom resizes every pane at once, and resized glass shows a flat frame (a flicker over the windows behind), so it gets fresh
            // glass instead, built under the old, which goes a moment later once the new has drawn.
            let rezoomed = { let mut z = LIQUID_ZOOM.lock().unwrap(); let was = std::mem::replace(&mut *z, zoom); was != 0.0 && was != zoom };
            let old_id = objc2_foundation::NSString::from_str("mixtape.liquid.old");
            let mut under = None;
            // Each pane is a rounded clip (the pane's own shape) round its glass, which spans the pane's reach (rx, rw): while a sidebar or
            // the queue is dragged that's everywhere its edge could go, so the glass keeps one size. Resizing glass makes it sample the window
            // behind ours again, which shows a flat frame each time, a flicker over a busy window like Claude's.
            let place = |clip: &AnyObject, [x, y, wd, h, r, _, rx, rw]: [f64; 8]| {
                let (x, y, wd, h, rx, rw) = (x * zoom, y * zoom, wd * zoom, h * zoom, rx * zoom, rw * zoom);
                let to = NSRect::new(NSPoint::new(x, if flipped { y } else { bounds.size.height - y - h }), NSSize::new(wd, h));
                let at: NSRect = msg_send![clip, frame];
                if at != to { let _: () = msg_send![clip, setFrame: to]; }
                let layer: *mut AnyObject = msg_send![clip, layer];
                if let Some(layer) = layer.as_ref() { let _: () = msg_send![layer, setCornerRadius: r * zoom]; let _: () = msg_send![layer, setMasksToBounds: rx != x || rw != wd]; } // clipped only mid-drag, so at rest the glass's own corners show
                let subs: &objc2_foundation::NSArray<AnyObject> = msg_send![clip, subviews];
                let Some(glass) = subs.firstObject() else { return };
                let glass = &*glass;
                let to = NSRect::new(NSPoint::new(rx - x, 0.0), NSSize::new(rw, h));
                let at: NSRect = msg_send![glass, frame];
                if at != to { let _: () = msg_send![glass, setFrame: to]; } // a pane that didn't move isn't redrawn
                // Only when it changed: setting it again redraws the glass, which flickers over a busy window behind ours on every frame of a drag.
                let was: f64 = msg_send![glass, cornerRadius];
                if was != r * zoom { let _: () = msg_send![glass, setCornerRadius: r * zoom]; }
            };
            // The gaps' solid backing and the content card's veil, drawn here rather than by the page: they move in the same frame
            // as the panes, so nothing behind the window flashes through an edge while a sidebar is dragged.
            let cut = |view: &AnyObject| {
                let layer: *mut CAShapeLayer = msg_send![view, layer];
                let Some(layer) = layer.as_ref() else { return };
                let path = CGMutablePath::new();
                let card = CGMutablePath::new();
                CGMutablePath::add_rect(Some(&path), std::ptr::null(), CGRect::new(CGPoint::new(0.0, 0.0), CGSize::new(bounds.size.width, bounds.size.height)));
                for &[x, y, wd, h, r, anchor, ..] in &panels {
                    let (x, y, wd, h) = (x * zoom, y * zoom, wd * zoom, h * zoom);
                    let r = (r * zoom).min(wd / 2.0).min(h / 2.0).max(0.0);
                    let rect = CGRect::new(CGPoint::new(x, bounds.size.height - y - h), CGSize::new(wd, h));
                    CGMutablePath::add_rounded_rect(Some(&path), std::ptr::null(), rect, r, r);
                    if anchor as u8 == 3 { CGMutablePath::add_rounded_rect(Some(&card), std::ptr::null(), rect, r, r) }
                }
                let [r, g, b, a] = back.unwrap_or([18.0 / 255.0, 18.0 / 255.0, 20.0 / 255.0, 1.0]);
                layer.setPath(Some(&path));
                layer.setFillColor(Some(&CGColor::new_srgb(r, g, b, a)));
                let shade = match layer.sublayers().and_then(|s| s.firstObject()) { Some(l) => Retained::cast_unchecked::<CAShapeLayer>(l), None => { let l = CAShapeLayer::new(); layer.addSublayer(&l); l } };
                let [r, g, b, a] = veil.unwrap_or([0.0, 0.0, 0.0, 0.35]);
                shade.setPath(Some(&card));
                shade.setFillColor(Some(&CGColor::new_srgb(r, g, b, a)));
            };
            // Everything moves at once with animation off, so a drag doesn't leave anything easing behind.
            let ca = AnyClass::get(c"CATransaction").unwrap();
            let _: () = msg_send![ca, begin];
            let _: () = msg_send![ca, setDisableActions: true];
            (|| {
                let views: &objc2_foundation::NSArray<AnyObject> = msg_send![parent, subviews];
                let (mut glass, mut backing) = (None, None);
                for v in views.to_vec() {
                    let vid: *mut objc2_foundation::NSString = msg_send![&*v, identifier];
                    match vid.as_ref() { Some(i) if i == &*id => glass = Some(v), Some(i) if i == &*back_id => backing = Some(v), _ => {} }
                }
                if let Some(v) = glass {
                    // The same panels moved (the sidebar opening, the window resizing): move them, rather than build new glass every frame (that flickers).
                    let content: &AnyObject = msg_send![&*v, contentView];
                    let had: &objc2_foundation::NSArray<AnyObject> = msg_send![content, subviews];
                    if had.len() == panels.len() && backing.is_some() && !rezoomed {
                        for (g, p) in had.to_vec().iter().zip(&panels) { place(g, *p) }
                        return cut(&backing.unwrap());
                    }
                    if rezoomed && !panels.is_empty() {
                        let _: () = msg_send![&*v, setIdentifier: &*old_id];
                        under = Some(v);
                        std::thread::spawn(move || {
                            std::thread::sleep(std::time::Duration::from_millis(150));
                            let _ = win.with_webview(|w| {
                                let web = &*(w.inner() as *const AnyObject);
                                let parent: *mut AnyObject = msg_send![web, superview];
                                let Some(parent) = parent.as_ref() else { return };
                                let views: &objc2_foundation::NSArray<AnyObject> = msg_send![parent, subviews];
                                let old_id = objc2_foundation::NSString::from_str("mixtape.liquid.old");
                                for v in views.to_vec() {
                                    let vid: *mut objc2_foundation::NSString = msg_send![&*v, identifier];
                                    if vid.as_ref().is_some_and(|i| i == &*old_id) { let _: () = msg_send![&*v, removeFromSuperview]; }
                                }
                            });
                        });
                    } else {
                        let _: () = msg_send![&*v, removeFromSuperview];
                    }
                }
                if let Some(b) = backing { let _: () = msg_send![&*b, removeFromSuperview]; }
                if panels.is_empty() { return }
                // In one glass container, which keeps the glass filled in while the window comes on screen (switching desktops).
                let box_: *mut AnyObject = msg_send![AnyClass::get(c"NSGlassEffectContainerView").unwrap(), alloc];
                let box_: *mut AnyObject = msg_send![box_, initWithFrame: bounds];
                let box_ = &*box_;
                let _: () = msg_send![box_, setAutoresizingMask: M::ViewWidthSizable | M::ViewHeightSizable];
                let _: () = msg_send![box_, setSpacing: 0.0f64]; // separate panes, not one melted shape
                let content: *mut AnyObject = msg_send![AnyClass::get(c"NSView").unwrap(), alloc];
                let content: *mut AnyObject = msg_send![content, initWithFrame: bounds];
                let _: () = msg_send![content, setAutoresizingMask: M::ViewWidthSizable | M::ViewHeightSizable];
                let _: () = msg_send![box_, setContentView: content];
                for &p in &panels {
                    let anchor = p[5];
                    let glass: *mut AnyObject = msg_send![AnyClass::get(c"NSGlassEffectView").unwrap(), alloc];
                    let glass: *mut AnyObject = msg_send![glass, initWithFrame: bounds];
                    let _: () = msg_send![glass, setAutoresizingMask: M::ViewWidthSizable | M::ViewHeightSizable];
                    let clip: *mut AnyObject = msg_send![AnyClass::get(c"NSView").unwrap(), alloc];
                    let clip: *mut AnyObject = msg_send![clip, initWithFrame: bounds];
                    let _: () = msg_send![clip, setWantsLayer: true];
                    let _: () = msg_send![clip, addSubview: glass];
                    let _: () = msg_send![glass, release];
                    place(&*clip, p);
                    // Pinned the way the page lays them out, so they follow a live window resize before the page re-measures.
                    let mask = match anchor as u8 { 3 => M::ViewWidthSizable | M::ViewHeightSizable, 0 => M::ViewHeightSizable | M::ViewMaxXMargin, 1 => M::ViewHeightSizable | M::ViewMinXMargin, _ => M::ViewWidthSizable | if flipped { M::ViewMinYMargin } else { M::ViewMaxYMargin } };
                    let _: () = msg_send![clip, setAutoresizingMask: mask];
                    let _: () = msg_send![content, addSubview: clip];
                    let _: () = msg_send![clip, release];
                }
                let _: () = msg_send![content, release];
                let _: () = msg_send![box_, setIdentifier: &*id];
                let _: () = msg_send![parent, addSubview: box_, positioned: -1isize, relativeTo: under.as_deref().unwrap_or(web)]; // NSWindowBelow the page (and the old glass, while it's still there)
                let _: () = msg_send![box_, release];
                // The backing sits over the glass (so the panes don't bend its edges) and under the page. Its own layer, not drawn by AppKit.
                let shade: *mut AnyObject = msg_send![AnyClass::get(c"NSView").unwrap(), alloc];
                let shade: *mut AnyObject = msg_send![shade, initWithFrame: bounds];
                let _: () = msg_send![shade, setLayer: &*CAShapeLayer::new()];
                let _: () = msg_send![shade, setWantsLayer: true];
                let _: () = msg_send![shade, setAutoresizingMask: M::ViewWidthSizable | M::ViewHeightSizable];
                let _: () = msg_send![shade, setIdentifier: &*back_id];
                let layer: &CAShapeLayer = msg_send![shade, layer];
                layer.setFillRule(kCAFillRuleEvenOdd);
                cut(&*shade);
                let _: () = msg_send![parent, addSubview: shade, positioned: -1isize, relativeTo: web];
                let _: () = msg_send![shade, release];
            })();
            let _: () = msg_send![ca, commit];
        });
        true
    }
    #[cfg(not(target_os = "macos"))]
    { let _ = (window, panels, zoom, width, back, veil); false }
}

#[tauri::command]
fn float(window: tauri::WebviewWindow) {
    #[cfg(target_os = "macos")]
    unsafe {
        use objc2::runtime::{AnyClass, AnyObject, Bool, ClassBuilder, Sel};
        use objc2::{sel, ClassType};
        use objc2_app_kit::{NSPanel, NSWindow, NSWindowCollectionBehavior, NSWindowStyleMask};
        let Ok(ptr) = window.ns_window() else { return };
        let mut floated = FLOATED.lock().unwrap();
        if floated.iter().any(|(label, _)| label == window.label()) {
            return; // already one (the page reloaded)
        }
        let class = AnyClass::get(c"MixtapeMiniPanel").unwrap_or_else(|| {
            extern "C-unwind" fn yes(_: &AnyObject, _: Sel) -> Bool {
                Bool::YES
            }
            let mut panel = ClassBuilder::new(c"MixtapeMiniPanel", NSPanel::class()).unwrap();
            panel.add_method(sel!(canBecomeKeyWindow), yes as extern "C-unwind" fn(_, _) -> _);
            panel.register()
        });
        floated.push((window.label().into(), objc2::ffi::object_getClass(ptr.cast()) as usize));
        objc2::ffi::object_setClass(ptr.cast(), class);
        let ns = &*ptr.cast::<NSWindow>();
        ns.setStyleMask(ns.styleMask() | NSWindowStyleMask::NonactivatingPanel);
        ns.setCollectionBehavior(ns.collectionBehavior() | NSWindowCollectionBehavior::CanJoinAllSpaces | NSWindowCollectionBehavior::FullScreenAuxiliary);
        ns.setHidesOnDeactivate(false);
        // Clips the window to the page's 18px card, so its shadow follows the rounded corners instead of a square box.
        use objc2::msg_send;
        let view: *mut AnyObject = msg_send![ns, contentView];
        let _: () = msg_send![view, setWantsLayer: true];
        let layer: *mut AnyObject = msg_send![view, layer];
        if !layer.is_null() {
            let _: () = msg_send![layer, setCornerRadius: 18.0f64];
            let _: () = msg_send![layer, setMasksToBounds: true];
        }
        ns.invalidateShadow();
    }
    #[cfg(not(target_os = "macos"))]
    let _ = window;
}

/// Undoes float's class change, as the window closes or the app quits.
fn sink(window: &tauri::Window) {
    #[cfg(target_os = "macos")]
    {
        let mut floated = FLOATED.lock().unwrap();
        let Some(at) = floated.iter().position(|(label, _)| label == window.label()) else { return };
        let (_, own) = floated.remove(at);
        if let Ok(ptr) = window.ns_window() {
            // Only while it's still our panel: if macOS swapped in its own subclass since (it does to watch a window),
            // swapping back would strip what it's watching and abort the same way.
            // ponytail: then it stays a panel as it closes; the crash report on that Mac would say if that's enough.
            unsafe {
                if objc2::runtime::AnyClass::get(c"MixtapeMiniPanel").is_some_and(|c| std::ptr::eq(objc2::ffi::object_getClass(ptr.cast()), c)) {
                    objc2::ffi::object_setClass(ptr.cast(), own as *const objc2::runtime::AnyClass);
                }
            }
        }
    }
    #[cfg(not(target_os = "macos"))]
    let _ = window;
}

/// One frame of the menu-bar icon's bars while a song plays (startup.ts draws them, up to 30 a second). Tauri's
/// set_icon re-encodes the picture and resets the icon's click area each time, which made the bars stutter and
/// lost clicks on the icon.
#[tauri::command]
async fn dance(app: tauri::AppHandle, id: String, frame: Vec<u8>) {
    #[cfg(target_os = "macos")]
    {
        use objc2::AnyThread;
        use objc2_app_kit::NSImage;
        let Some(tray) = app.tray_by_id(&id) else { return };
        let _ = tray.with_inner_tray_icon(move |t| {
            let (Some(item), Some(image)) = (t.ns_status_item(), NSImage::initWithData(NSImage::alloc(), &objc2_foundation::NSData::with_bytes(&frame))) else { return };
            image.setSize(objc2_foundation::NSSize::new(18.0, 18.0));
            image.setTemplate(true);
            if let Some(button) = objc2::MainThreadMarker::new().and_then(|m| item.button(m)) { button.setImage(Some(&image)) }
        });
    }
    #[cfg(not(target_os = "macos"))]
    let _ = (app, id, frame);
}

/// A small update (update.ts), downloaded while you listen and put in as the app quits, so it never stops a song.
static STAGED: std::sync::Mutex<Option<(tauri_plugin_updater::Update, Vec<u8>)>> = std::sync::Mutex::new(None);

#[tauri::command]
async fn stage_update(app: tauri::AppHandle, version: String) -> Result<(), String> {
    use tauri_plugin_updater::UpdaterExt;
    let update = app.updater().map_err(|e| e.to_string())?.check().await.map_err(|e| e.to_string())?.ok_or("No update")?;
    if update.version != version { return Err("Another version".into()) }
    let bytes = update.download(|_, _| {}, || {}).await.map_err(|e| e.to_string())?;
    // On Windows the installer runs silently (installMode "quiet") and doesn't open the app again: you quit it.
    *STAGED.lock().unwrap() = Some((update.restart_after_install(false), bytes));
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        // Settings → About and the check at launch (startup.ts): signed updates from the GitHub release.
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        // Settings → Playback: new-release alerts (views.tsx watchReleases).
        .plugin(tauri_plugin_notification::init())
        // Settings → Startup. Opened at login it starts hidden; main.tsx shows it unless you chose otherwise.
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec!["--login"])))
        // WebKit holds pages to 60 frames a second; let go of that so every window moves at 120 on ProMotion screens.
        .on_page_load(|webview, _| {
            #[cfg(target_os = "macos")]
            let _ = webview.with_webview(|w| unsafe {
                use objc2::{msg_send, runtime::AnyObject, sel};
                let view = &*(w.inner() as *const AnyObject);
                let config: &AnyObject = msg_send![view, configuration];
                let prefs: &AnyObject = msg_send![config, preferences];
                let set = sel!(_setPreferPageRenderingUpdatesNear60FPSEnabled:);
                if msg_send![prefs, respondsToSelector: set] { let _: () = msg_send![prefs, _setPreferPageRenderingUpdatesNear60FPSEnabled: false]; }
            });
            #[cfg(not(target_os = "macos"))]
            let _ = webview;
        })
        .invoke_handler(tauri::generate_handler![float, liquid, drag, stage_update, dance, allow_alerts, #[cfg(target_os = "macos")] alert, local::scan_music, local::allow_music, local::local_lyrics, local::read_text, local::clipboard_link, local::spotify_files, offline::downloads_dir, offline::save_download, offline::delete_downloads, offline::downloads_size, account::oauth_start, account::oauth_wait, account::oauth_done, ytmusic::yt_signin, discord::discord_set, discord::discord_clear, subject::subject_x, can_align, can_liquid, #[cfg(not(all(target_os = "macos", target_arch = "x86_64")))] align::align_words])
        .setup(|app| {
            // Built here rather than from config alone so downloads (Settings → Export) save to Downloads;
            // WKWebView cancels them without a handler.
            let main = WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?
                .on_download(|_, _| true)
                .visible(!std::env::args().any(|a| a == "--login"));
            // The window itself is glass: frosted Liquid Glass on macOS 26, the Sidebar material before it. The rail, the player
            // and the gaps let the desktop's colour through, blurred; the page card stays solid (index.css, html.mac).
            #[cfg(target_os = "macos")]
            let main = main.transparent(true).effects(tauri::utils::config::WindowEffectsConfig { effects: vec![tauri::window::Effect::LiquidGlassRegular, tauri::window::Effect::Sidebar], state: Some(tauri::window::EffectState::FollowsWindowActiveState), ..Default::default() });
            // Files dropped on the window come to the page with their paths (App.tsx). Windows can't
            // have that and the page's own drag and drop together, so there it keeps the page's. It
            // draws its own title bar buttons too (App.tsx WindowButtons).
            #[cfg(windows)]
            let main = main.disable_drag_drop_handler().decorations(false);
            let main = main.build()?;
            // An empty, invisible toolbar, only so macOS rounds the window at 26pt like Finder's: the cards inside (index.css --frame)
            // are drawn concentric with it. macOS places Apple's buttons for it too, 19pt in from the corner, in the rail card's top.
            #[cfg(target_os = "macos")]
            unsafe {
                use objc2::{msg_send, rc::Retained, runtime::{AnyClass, AnyObject}};
                let ns = &*(main.ns_window()? as *const AnyObject);
                let bar: Retained<AnyObject> = msg_send![AnyClass::get(c"NSToolbar").unwrap(), new];
                let _: () = msg_send![ns, setToolbar: &*bar];
                let _: () = msg_send![ns, setToolbarStyle: 3isize]; // NSWindowToolbarStyleUnified
            }
            // A window macOS hides completely (another app full screen on its own Space) counts to WebKit as a hidden page: it slows
            // the page's timers to about one a second, so the menu bar's bars stutter and a pause's fade drags on. Off for this window.
            #[cfg(target_os = "macos")]
            let _ = main.with_webview(|w| unsafe {
                use objc2::{msg_send, runtime::{AnyObject, Bool}, sel};
                let config: *mut AnyObject = msg_send![&*(w.inner() as *const AnyObject), configuration];
                let prefs: *mut AnyObject = msg_send![config, preferences];
                let can = |s| -> bool { let r: Bool = msg_send![prefs, respondsToSelector: s]; r.as_bool() };
                if can(sel!(_setHiddenPageDOMTimerThrottlingEnabled:)) { let _: () = msg_send![prefs, _setHiddenPageDOMTimerThrottlingEnabled: Bool::NO]; }
                if can(sel!(_setHiddenPageDOMTimerThrottlingAutoIncreases:)) { let _: () = msg_send![prefs, _setHiddenPageDOMTimerThrottlingAutoIncreases: Bool::NO]; }
                if can(sel!(_setPageVisibilityBasedProcessSuppressionEnabled:)) { let _: () = msg_send![prefs, _setPageVisibilityBasedProcessSuppressionEnabled: Bool::NO]; }
            });
            // YouTube's BotGuard only issues real integrity tokens on www.youtube.com, so PO tokens are
            // minted in a hidden window there; robots.txt is the lightest page on that origin.
            let po = WebviewWindowBuilder::new(app, "potoken", WebviewUrl::External("https://www.youtube.com/robots.txt".parse()?))
                .visible(false)
                .on_page_load(|webview, payload| {
                    if payload.event() == PageLoadEvent::Finished {
                        let _ = webview.eval(include_str!("potoken.js"));
                    }
                })
                .build()?;
            // The TV app's BotGuard turns down an answer from a hidden page (no frames run there), so on macOS the window is
            // put on screen fully see-through and click-through, and WebKit is told not to count it as covered.
            #[cfg(target_os = "macos")]
            let _ = po.with_webview(|w| unsafe {
                use objc2::{msg_send, runtime::{AnyObject, Bool}, sel};
                let view = &*(w.inner() as *const AnyObject);
                let ns = &*(w.ns_window() as *const AnyObject);
                let can: Bool = msg_send![view, respondsToSelector: sel!(_setWindowOcclusionDetectionEnabled:)];
                if can.as_bool() { let _: () = msg_send![view, _setWindowOcclusionDetectionEnabled: Bool::NO]; }
                let _: () = msg_send![ns, setAlphaValue: 0.0f64];
                let _: () = msg_send![ns, setIgnoresMouseEvents: Bool::YES];
                let _: () = msg_send![ns, setExcludedFromWindowsMenu: Bool::YES];
                let _: () = msg_send![ns, setCollectionBehavior: (1usize << 3) | (1usize << 6)]; // left out of Mission Control and ⌘`
                let _: () = msg_send![ns, orderBack: std::ptr::null::<AnyObject>()];
            });
            Ok(())
        })
        // A reload (Vite reloads every page the first time it bundles a new dependency, as on a fresh clone) swaps the
        // page under a floated window too, so it's put back first; the new page floats it again.
        .on_page_load(|webview, payload| {
            if payload.event() == PageLoadEvent::Started {
                sink(&webview.window());
            }
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { .. } = event {
                sink(window);
            }
            // The hidden window would otherwise keep the app alive after the main one closes.
            if window.label() == "main" && matches!(event, WindowEvent::Destroyed) {
                window.app_handle().exit(0);
            }
        })
        .build(tauri::generate_context!())
        .expect("error while running tauri application")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                app.webview_windows().values().for_each(|w| sink(&w.as_ref().window()));
                if let Some((update, bytes)) = STAGED.lock().unwrap().take() {
                    let _ = update.install(bytes);
                }
            }
            // Clicking the Dock icon brings back a window that's hidden (in the tray, or opened at login).
            #[cfg(target_os = "macos")]
            if let RunEvent::Reopen { .. } = event {
                if let Some(main) = app.get_webview_window("main") {
                    let _ = main.show();
                    let _ = main.set_focus();
                }
            }
            #[cfg(not(target_os = "macos"))]
            let _ = (app, event);
        });
}
