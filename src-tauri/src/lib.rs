use tauri::{webview::PageLoadEvent, Manager, RunEvent, WebviewUrl, WebviewWindowBuilder, WindowEvent};

mod account;
#[cfg(not(all(target_os = "macos", target_arch = "x86_64")))]
mod align;
#[cfg(not(all(target_os = "macos", target_arch = "x86_64")))]
mod whisper;
#[cfg(target_os = "macos")]
mod audio;
mod discord;
mod local;
#[cfg(target_os = "macos")]
mod now_playing;
mod offline;
#[cfg(target_os = "macos")]
mod output;
mod subject;
#[cfg(target_os = "macos")]
mod wallpaper;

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

/// Settings → Startup: whether the main window reopens at the size and place you left it. Off leaves a marker file, so it's known
/// before the page loads (setup) and the window never jumps. Passing on sets it; either way it answers what it is now.

#[tauri::command]
fn remember_window(app: tauri::AppHandle, on: Option<bool>) -> Result<bool, String> {
    let off = app.path().app_config_dir().map_err(|e| e.to_string())?.join("forget-window");
    match on { Some(true) => { let _ = std::fs::remove_file(&off); } Some(false) => { std::fs::create_dir_all(off.parent().unwrap()).and_then(|_| std::fs::write(&off, "")).map_err(|e| e.to_string())?; } None => {} }
    Ok(!off.exists())
}
/// Nonchalant's squarer window: without the toolbar (toolbar) macOS rounds the window at 16pt, not 26pt, and the cards inside
/// at 8px (index.css --frame). A marker file keeps it, so it's known before the page loads and the corner never jumps.
#[tauri::command]
fn square(app: tauri::AppHandle, on: bool) -> Result<(), String> {
    let mark = app.path().app_config_dir().map_err(|e| e.to_string())?.join("square-window");
    if on { std::fs::create_dir_all(mark.parent().unwrap()).and_then(|_| std::fs::write(&mark, "")).map_err(|e| e.to_string())?; } else { let _ = std::fs::remove_file(&mark); }
    #[cfg(target_os = "macos")]
    if let Some(main) = app.get_webview_window("main") {
        let win = main.clone();
        let _ = main.run_on_main_thread(move || {
            if let Ok(ns) = win.ns_window() {
                unsafe { toolbar(&*(ns as *const objc2::runtime::AnyObject), !on) }
            }
        });
    }
    Ok(())
}
/// An empty, invisible toolbar, only so macOS rounds the window at 26pt like Finder's: the cards inside (index.css --frame)
/// are drawn concentric with it. macOS places Apple's buttons for it too, 19pt in from the corner, in the rail card's top.
/// Without it (Nonchalant) Apple's buttons stay, moved into the rail card's corner (setup).
#[cfg(target_os = "macos")]
unsafe fn toolbar(ns: &objc2::runtime::AnyObject, on: bool) {
    use objc2::{msg_send, rc::Retained, runtime::{AnyClass, AnyObject}};
    if !on { let _: () = msg_send![ns, setToolbar: std::ptr::null::<AnyObject>()]; return; }
    let bar: Retained<AnyObject> = msg_send![AnyClass::get(c"NSToolbar").unwrap(), new];
    let _: () = msg_send![ns, setToolbar: &*bar];
    let _: () = msg_send![ns, setToolbarStyle: 3isize]; // NSWindowToolbarStyleUnified
}
const WINDOW: tauri_plugin_window_state::StateFlags = tauri_plugin_window_state::StateFlags::SIZE.union(tauri_plugin_window_state::StateFlags::POSITION).union(tauri_plugin_window_state::StateFlags::MAXIMIZED).union(tauri_plugin_window_state::StateFlags::FULLSCREEN);

/// Whether this Mac has Liquid Glass (macOS 26 or later), so Settings only offers it there.
#[tauri::command]
fn can_liquid() -> bool {
    #[cfg(target_os = "macos")]
    return objc2::runtime::AnyClass::get(c"NSGlassEffectView").is_some() && objc2::runtime::AnyClass::get(c"NSGlassEffectContainerView").is_some();
    #[cfg(not(target_os = "macos"))]
    false
}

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
            let rezoomed = { let mut z = LIQUID_ZOOM.lock().unwrap_or_else(|e| e.into_inner()); let was = std::mem::replace(&mut *z, zoom); was != 0.0 && was != zoom };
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

/// Turns the window into our panel, once (a reloaded page asks again): false if it already was one.
#[cfg(target_os = "macos")]
fn panel(win: &tauri::WebviewWindow) -> bool {
    unsafe {
        use objc2::runtime::{AnyClass, AnyObject, Bool, ClassBuilder, Sel};
        use objc2::{sel, ClassType};
        use objc2_app_kit::{NSPanel, NSWindow, NSWindowCollectionBehavior, NSWindowStyleMask};
        let Ok(ptr) = win.ns_window() else { return false };
        let mut floated = FLOATED.lock().unwrap_or_else(|e| e.into_inner());
        if floated.iter().any(|(label, _)| label == win.label()) { return false }
        let class = AnyClass::get(c"MixtapeMiniPanel").unwrap_or_else(|| {
            extern "C-unwind" fn yes(_: &AnyObject, _: Sel) -> Bool {
                Bool::YES
            }
            let mut panel = ClassBuilder::new(c"MixtapeMiniPanel", NSPanel::class()).unwrap();
            panel.add_method(sel!(canBecomeKeyWindow), yes as extern "C-unwind" fn(_, _) -> _);
            panel.register()
        });
        floated.push((win.label().into(), objc2::ffi::object_getClass(ptr.cast()) as usize));
        objc2::ffi::object_setClass(ptr.cast(), class);
        let ns = &*ptr.cast::<NSWindow>();
        ns.setStyleMask(ns.styleMask() | NSWindowStyleMask::NonactivatingPanel);
        ns.setCollectionBehavior(ns.collectionBehavior() | NSWindowCollectionBehavior::CanJoinAllSpaces | NSWindowCollectionBehavior::FullScreenAuxiliary);
        ns.setHidesOnDeactivate(false);
        true
    }
}

#[tauri::command]
fn float(window: tauri::WebviewWindow) {
    #[cfg(target_os = "macos")]
    {
        let win = window.clone();
        let _ = window.run_on_main_thread(move || unsafe {
            if !panel(&win) { return }
            let Ok(ptr) = win.ns_window() else { return };
            let ns = &*ptr.cast::<objc2_app_kit::NSWindow>();
            // Clips the window to the page's 18px card, so its shadow follows the rounded corners instead of a square box.
            use objc2::{msg_send, runtime::AnyObject};
            let view: *mut AnyObject = msg_send![ns, contentView];
            let _: () = msg_send![view, setWantsLayer: true];
            let layer: *mut AnyObject = msg_send![view, layer];
            if !layer.is_null() {
                let _: () = msg_send![layer, setCornerRadius: 18.0f64];
                let _: () = msg_send![layer, setMasksToBounds: true];
            }
            ns.invalidateShadow();
        });
    }
    #[cfg(not(target_os = "macos"))]
    let _ = window;
}

/// Where the notch player sits (notch.tsx), in points: the screen with a camera notch if there is one, else the main
/// display (where the menu bar is), the notch's size, and free menu-bar room to the nearest status items on each side.
/// Without a notch the "notch" is the menu bar's height, no width.
#[derive(serde::Serialize, Clone, Copy)]
#[serde(rename_all = "camelCase")]
struct NotchGeometry { has_notch: bool, notch_width: f64, notch_height: f64, screen_x: f64, screen_y: f64, screen_width: f64, scale: f64, left_room: f64, right_room: f64 }

/// Queries CoreGraphics window metadata at kCGStatusWindowLevel (layer 25) to measure horizontal clearance
/// between the physical camera notch and the nearest menu bar status icons on left/right (no Screen Recording needed).
#[cfg(target_os = "macos")]
unsafe fn menu_bar_room(screen_x: f64, screen_y: f64, screen_w: f64, band_h: f64, notch_left: f64, notch_right: f64) -> (f64, f64) {
    #[link(name = "CoreGraphics", kind = "framework")]
    unsafe extern "C" {
        fn CGWindowListCopyWindowInfo(option: u32, relative_to: u32) -> *mut objc2::runtime::AnyObject;
    }
    #[link(name = "CoreFoundation", kind = "framework")]
    unsafe extern "C" {
        fn CFRelease(cf: *const std::ffi::c_void);
    }
    use objc2::{msg_send, runtime::AnyObject};
    let arr = unsafe { CGWindowListCopyWindowInfo((1 << 0) | (1 << 4), 0) };
    if arr.is_null() { return (999.0, 999.0); }
    let mut left_room = 999.0f64;
    let mut right_room = 999.0f64;
    let list = unsafe { &*arr };
    let count: usize = unsafe { msg_send![list, count] };
    let k_layer = objc2_foundation::NSString::from_str("kCGWindowLayer");
    let k_bounds = objc2_foundation::NSString::from_str("kCGWindowBounds");
    let k_x = objc2_foundation::NSString::from_str("X");
    let k_y = objc2_foundation::NSString::from_str("Y");
    let k_w = objc2_foundation::NSString::from_str("Width");
    let k_h = objc2_foundation::NSString::from_str("Height");
    let center = screen_x + screen_w / 2.0;
    for i in 0..count {
        let dict: *mut AnyObject = unsafe { msg_send![list, objectAtIndex: i] };
        if dict.is_null() { continue; }
        let d = unsafe { &*dict };
        let l_obj: *mut AnyObject = unsafe { msg_send![d, objectForKey: &*k_layer] };
        if l_obj.is_null() { continue; }
        let layer: isize = unsafe { msg_send![&*l_obj, integerValue] };
        if layer != 25 { continue; }
        let b_obj: *mut AnyObject = unsafe { msg_send![d, objectForKey: &*k_bounds] };
        if b_obj.is_null() { continue; }
        let b = unsafe { &*b_obj };
        let num = |k: &objc2_foundation::NSString| -> Option<f64> {
            let v: *mut AnyObject = unsafe { msg_send![b, objectForKey: k] };
            (!v.is_null()).then(|| unsafe { msg_send![&*v, doubleValue] })
        };
        let (Some(x), Some(y), Some(bw), Some(bh)) = (num(&k_x), num(&k_y), num(&k_w), num(&k_h)) else { continue; };
        if bw <= 1.0 || bw >= screen_w * 0.5 || bh <= 1.0 || bh > band_h + 16.0 { continue; }
        if y < screen_y - 4.0 || y > screen_y + band_h + 4.0 { continue; }
        if x + bw <= screen_x || x >= screen_x + screen_w { continue; }
        if x >= center {
            right_room = right_room.min((x - notch_right).max(0.0));
        } else if x + bw <= center {
            left_room = left_room.min((notch_left - (x + bw)).max(0.0));
        }
    }
    unsafe { CFRelease(arr.cast()); }
    (left_room, right_room)
}

/// The notch screen's Cocoa frame (bottom-left origin) and its geometry, with y from the top of the main display.
#[cfg(target_os = "macos")]
unsafe fn notch_screen() -> Option<(objc2_foundation::NSRect, NotchGeometry)> {
    use objc2::{msg_send, sel, runtime::{AnyClass, AnyObject}};
    use objc2_foundation::{NSEdgeInsets, NSRect};
    let screens: &objc2_foundation::NSArray<AnyObject> = msg_send![AnyClass::get(c"NSScreen")?, screens];
    let list = screens.to_vec();
    // safeAreaInsets came in macOS 12; its top is the notch's height on a Mac that has one, 0 elsewhere.
    let notch = |s: &AnyObject| -> f64 { let can: bool = msg_send![s, respondsToSelector: sel!(safeAreaInsets)]; if !can { return 0.0 } let i: NSEdgeInsets = msg_send![s, safeAreaInsets]; i.top };
    let screen = list.iter().find(|s| notch(s) > 0.0).or(list.first())?;
    let (frame, visible): (NSRect, NSRect) = (msg_send![&**screen, frame], msg_send![&**screen, visibleFrame]);
    let main: NSRect = msg_send![&*list[0], frame];
    let scale: f64 = msg_send![&**screen, backingScaleFactor];
    let top = notch(screen);
    let screen_y = main.origin.y + main.size.height - frame.origin.y - frame.size.height;
    let (notch_width, notch_height, (left_room, right_room)) = if top > 0.0 {
        // The menu bar's two halves either side of the camera: what's left between them is the notch.
        let (l, r): (NSRect, NSRect) = (msg_send![&**screen, auxiliaryTopLeftArea], msg_send![&**screen, auxiliaryTopRightArea]);
        let nl = frame.origin.x + l.size.width;
        let nr = frame.origin.x + frame.size.width - r.size.width;
        (frame.size.width - l.size.width - r.size.width, top, unsafe { menu_bar_room(frame.origin.x, screen_y, frame.size.width, top, nl, nr) })
    } else {
        let bar = frame.origin.y + frame.size.height - visible.origin.y - visible.size.height;
        (0.0, if bar > 0.0 { bar } else { 24.0 }, (999.0, 999.0)) // a hidden menu bar gives none
    };
    Some((frame, NotchGeometry { has_notch: top > 0.0, notch_width, notch_height, screen_x: frame.origin.x, screen_y, screen_width: frame.size.width, scale, left_room, right_room }))
}

#[tauri::command]
fn notch_geometry() -> Option<NotchGeometry> {
    // A command without async runs on the main thread, which NSScreen wants.
    #[cfg(target_os = "macos")]
    return unsafe { notch_screen().map(|(_, g)| g) };
    #[cfg(not(target_os = "macos"))]
    None
}

/// The notch player's hover: its window, the black shape's size (notch_hot), and whether the mouse is over the shape.
#[cfg(target_os = "macos")]
static NOTCH: std::sync::Mutex<(usize, f64, f64, bool)> = std::sync::Mutex::new((0, 0.0, 0.0, false));

/// Checks the mouse against the notch player's shape, which hangs from the top centre of its window. Over it, the window
/// takes clicks; anywhere else in it, they go through to what's underneath. The page hears "hover" as that changes. Held
/// while the button is down, so dragging the progress bar off the shape keeps its drag. Main thread only.
#[cfg(target_os = "macos")]
fn notch_hover(app: &tauri::AppHandle, force: bool) {
    use objc2::{msg_send, runtime::AnyClass};
    use objc2_foundation::NSPoint;
    use tauri::Emitter;
    let mut n = NOTCH.lock().unwrap_or_else(|e| e.into_inner());
    if n.0 == 0 { return }
    unsafe {
        let ns = &*(n.0 as *const objc2_app_kit::NSWindow);
        let class = AnyClass::get(c"NSEvent").unwrap();
        let (p, buttons): (NSPoint, usize) = (msg_send![class, mouseLocation], msg_send![class, pressedMouseButtons]);
        if n.3 && buttons & 1 == 1 && !force { return }
        let (f, (w, h)) = (ns.frame(), (n.1, n.2));
        let top = f.origin.y + f.size.height;
        let inside = ns.isVisible() && (p.x - (f.origin.x + f.size.width / 2.0)).abs() <= w / 2.0 && p.y >= top - h && p.y <= top + 1.0;
        if inside == n.3 && !force { return }
        n.3 = inside;
        ns.setIgnoresMouseEvents(!inside);
        let _ = app.emit_to("notch", "hover", inside);
    }
}

/// The notch player's shape changed size (notch.tsx): where the mouse counts as over it.
#[tauri::command]
fn notch_hot(app: tauri::AppHandle, width: f64, height: f64) {
    // A command without async runs on the main thread, which AppKit wants.
    #[cfg(target_os = "macos")]
    {
        { let mut n = NOTCH.lock().unwrap_or_else(|e| e.into_inner()); (n.1, n.2) = (width, height); }
        notch_hover(&app, false);
    }
    #[cfg(not(target_os = "macos"))]
    let _ = (app, width, height);
}

/// The notch player's window (notch.tsx): a panel above the menu bar (status level + 3), on every space and over full-screen
/// apps, with no shadow or corner clip since the page draws its own black shape. It's sized once for the open shape (the
/// shape grows inside it, never the window, so opening is only the page's animation), hung from the top centre of the notch
/// screen, and answers that screen's geometry, so a changed display is caught as it lays out. Shown with orderFrontRegardless,
/// never made key, so a song starting never takes your typing.
#[tauri::command]
async fn float_notch(window: tauri::WebviewWindow, width: f64, height: f64, show: bool) -> Option<NotchGeometry> {
    #[cfg(target_os = "macos")]
    {
        let (tx, rx) = std::sync::mpsc::channel();
        let win = window.clone();
        let _ = window.run_on_main_thread(move || unsafe {
            use objc2_foundation::{NSPoint, NSRect, NSSize};
            panel(&win);
            let (Ok(ptr), Some((f, g))) = (win.ns_window(), notch_screen()) else { let _ = tx.send(None); return };
            let ns = &*ptr.cast::<objc2_app_kit::NSWindow>();
            ns.setLevel(25 + 3);
            ns.setHasShadow(false);
            let (w, h) = (width.min(f.size.width), height.min(f.size.height));
            ns.setFrame_display(NSRect::new(NSPoint::new((f.origin.x + (f.size.width - w) / 2.0).round(), f.origin.y + f.size.height - h), NSSize::new(w, h)), true);
            if show { ns.orderFrontRegardless() } else { ns.orderOut(None) }
            NOTCH.lock().unwrap_or_else(|e| e.into_inner()).0 = ptr as usize;
            notch_hover(win.app_handle(), true);
            let _ = tx.send(Some(g));
        });
        rx.recv().ok().flatten()
    }
    #[cfg(not(target_os = "macos"))]
    { let _ = (window, width, height, show); None }
}

/// Undoes float's class change, as the window closes or the app quits.
fn sink(window: &tauri::Window) {
    #[cfg(target_os = "macos")]
    {
        if window.label() == "notch" { *NOTCH.lock().unwrap_or_else(|e| e.into_inner()) = (0, 0.0, 0.0, false) }
        let mut floated = FLOATED.lock().unwrap_or_else(|e| e.into_inner());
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

/// One frame of the menu-bar icon's bars while a song plays (startup.ts draws them). Tauri's
/// set_icon re-encodes the picture and resets the icon's click area each time, which made the bars stutter and
/// lost clicks on the icon.
#[tauri::command]
async fn dance(app: tauri::AppHandle, request: tauri::ipc::Request<'_>) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        use objc2::AnyThread;
        use objc2_app_kit::NSImage;
        let tauri::ipc::InvokeBody::Raw(frame) = request.body() else { return Ok(()) };
        let id = request.headers().get("x-tray-id").and_then(|v| v.to_str().ok()).unwrap_or("mixtape");
        let Some(tray) = app.tray_by_id(id) else { return Ok(()) };
        let frame = frame.clone();
        let _ = tray.with_inner_tray_icon(move |t| {
            let (Some(item), Some(image)) = (t.ns_status_item(), NSImage::initWithData(NSImage::alloc(), &objc2_foundation::NSData::with_bytes(&frame))) else { return };
            image.setSize(objc2_foundation::NSSize::new(18.0, 18.0));
            image.setTemplate(true);
            if let Some(button) = objc2::MainThreadMarker::new().and_then(|m| item.button(m)) { button.setImage(Some(&image)) }
        });
    }
    #[cfg(not(target_os = "macos"))]
    let _ = (app, request);
    Ok(())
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
        // The main window's size and place, saved as it moves; put back in setup unless you turned it off (remember_window).
        .plugin(tauri_plugin_window_state::Builder::new().with_state_flags(WINDOW).with_filter(|l| l == "main").skip_initial_state("main").build())
        // Settings → Playback: new-release alerts (views.tsx watchReleases).
        // Settings → Startup. Opened at login it starts hidden; main.tsx shows it unless you chose otherwise.
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec!["--login"])))
        // WebKit holds pages to 60 frames a second; let go of that so every window moves at 120 on ProMotion screens.
        // A reload swaps the page under a floated window too, so sink first; the new page floats it again.
        .on_page_load(|webview, payload| {
            if webview.label() == "wallpaper" { return; }
            if payload.event() == PageLoadEvent::Started {
                sink(&webview.window());
            }
            #[cfg(target_os = "macos")]
            let _ = webview.with_webview(|w| unsafe {
                use objc2::{msg_send, runtime::AnyObject, sel};
                let view = &*(w.inner() as *const AnyObject);
                let config: &AnyObject = msg_send![view, configuration];
                let prefs: &AnyObject = msg_send![config, preferences];
                let set = sel!(_setPreferPageRenderingUpdatesNear60FPSEnabled:);
                if msg_send![prefs, respondsToSelector: set] { let _: () = msg_send![prefs, _setPreferPageRenderingUpdatesNear60FPSEnabled: false]; }
            });
        })
        .invoke_handler(tauri::generate_handler![float, float_notch, #[cfg(target_os = "macos")] wallpaper::place_wallpaper, notch_geometry, notch_hot, liquid, drag, stage_update, dance, local::scan_music, local::allow_music, local::local_lyrics, local::read_text, local::read_zip_bytes, local::pick_text_files, local::clipboard_link, local::spotify_files, offline::downloads_dir, offline::save_download, offline::delete_downloads, offline::downloads_size, account::oauth_start, account::oauth_wait, account::oauth_done, account::oauth_cancel, discord::discord_set, discord::discord_clear, subject::subject_x, can_align, can_liquid, remember_window, square, #[cfg(target_os = "macos")] output::audio_outputs, #[cfg(target_os = "macos")] output::set_audio_output, #[cfg(target_os = "macos")] audio::audio_stream_open, #[cfg(target_os = "macos")] audio::audio_stream_chunk, #[cfg(target_os = "macos")] audio::audio_stream_end, #[cfg(target_os = "macos")] audio::audio_stream_abort, #[cfg(target_os = "macos")] audio::audio_load_file, #[cfg(target_os = "macos")] audio::audio_decode_mono16k, #[cfg(target_os = "macos")] audio::audio_decode_wav, #[cfg(target_os = "macos")] audio::audio_play, #[cfg(target_os = "macos")] audio::audio_pause, #[cfg(target_os = "macos")] audio::audio_stop, #[cfg(target_os = "macos")] audio::audio_seek, #[cfg(target_os = "macos")] audio::audio_set_volume, #[cfg(target_os = "macos")] audio::audio_set_eq, #[cfg(target_os = "macos")] audio::audio_set_speed, #[cfg(target_os = "macos")] now_playing::now_playing_set, #[cfg(not(all(target_os = "macos", target_arch = "x86_64")))] align::align_words, #[cfg(not(all(target_os = "macos", target_arch = "x86_64")))] align::cancel_align, #[cfg(not(all(target_os = "macos", target_arch = "x86_64")))] align::resequence_remix, #[cfg(not(all(target_os = "macos", target_arch = "x86_64")))] whisper::transcribe_segments])
        .setup(|app| {
            // Built here rather than from config alone so downloads (Settings → Export) save to Downloads;
            // WKWebView cancels them without a handler.
            let main = WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?
                .on_download(|_, _| true)
                .visible(false);
            // The window itself is glass: frosted Liquid Glass on macOS 26, the Sidebar material before it. The rail, the player
            // and the gaps let the desktop's colour through, blurred; the page card stays solid (index.css, html.mac).
            // Nonchalant's squarer window has no toolbar to place Apple's buttons, so they sit where its own dots did: the middle one centred over the collapsed rail's icons (46px in, 32px down).
            #[cfg(target_os = "macos")]
            let main = if app.path().app_config_dir().map(|d| d.join("square-window").exists()).unwrap_or(false) { main.traffic_light_position(tauri::LogicalPosition::new(19., 25.)) } else { main };
            #[cfg(target_os = "macos")]
            let main = main.transparent(true).effects(tauri::utils::config::WindowEffectsConfig { effects: vec![tauri::window::Effect::LiquidGlassRegular, tauri::window::Effect::Sidebar], state: Some(tauri::window::EffectState::FollowsWindowActiveState), ..Default::default() });
            // Files dropped on the window come to the page with their paths (App.tsx). Windows can't
            // have that and the page's own drag and drop together, so there it keeps the page's. It
            // draws its own title bar buttons too (App.tsx WindowButtons).
            #[cfg(windows)]
            let main = main.disable_drag_drop_handler().decorations(false);
            let main = main.build()?;
            #[cfg(target_os = "macos")]
            {
                audio::init(app.handle().clone());
                now_playing::init(app.handle().clone());
                output::watch(app.handle().clone());
                // Displays added, removed or rearranged: the notch player measures again (notch.tsx).
                let handle = app.handle().clone();
                unsafe {
                    use objc2::{msg_send, runtime::{AnyClass, AnyObject}};
                    use tauri::Emitter;
                    let center: *mut AnyObject = msg_send![AnyClass::get(c"NSNotificationCenter").unwrap(), defaultCenter];
                    let name = objc2_foundation::NSString::from_str("NSApplicationDidChangeScreenParametersNotification");
                    let block = block2::RcBlock::new(move |_: std::ptr::NonNull<AnyObject>| { let _ = handle.emit_to("notch", "screens", ()); let _ = handle.emit_to("wallpaper", "screens", ()); });
                    let _: *mut AnyObject = msg_send![center, addObserverForName: &*name, object: std::ptr::null::<AnyObject>(), queue: std::ptr::null::<AnyObject>(), usingBlock: &*block];
                    // Refresh menu bar status item clearance when apps activate, launch or terminate.
                    if let Some(ws_cls) = AnyClass::get(c"NSWorkspace") {
                        let ws: *mut AnyObject = msg_send![ws_cls, sharedWorkspace];
                        let ws_center: *mut AnyObject = msg_send![ws, notificationCenter];
                        for ev in [
                            "NSWorkspaceDidActivateApplicationNotification",
                            "NSWorkspaceDidLaunchApplicationNotification",
                            "NSWorkspaceDidTerminateApplicationNotification",
                        ] {
                            let ws_h = app.handle().clone();
                            let ws_name = objc2_foundation::NSString::from_str(ev);
                            let ws_block = block2::RcBlock::new(move |_: std::ptr::NonNull<AnyObject>| { let _ = ws_h.emit_to("notch", "screens", ()); });
                            let _: *mut AnyObject = msg_send![ws_center, addObserverForName: &*ws_name, object: std::ptr::null::<AnyObject>(), queue: std::ptr::null::<AnyObject>(), usingBlock: &*ws_block];
                        }
                    }
                    // The mouse over the notch player, from any app (global) and over Mixtape's own windows (local): moved,
                    // dragged and let go. Reading where the mouse is needs no permission, unlike keys.
                    let mask = (1u64 << 2) | (1 << 5) | (1 << 6);
                    let (a, b) = (app.handle().clone(), app.handle().clone());
                    let global = block2::RcBlock::new(move |_: std::ptr::NonNull<AnyObject>| notch_hover(&a, false));
                    let local = block2::RcBlock::new(move |e: *mut AnyObject| -> *mut AnyObject { notch_hover(&b, false); e });
                    let event = AnyClass::get(c"NSEvent").unwrap();
                    let _: *mut AnyObject = msg_send![event, addGlobalMonitorForEventsMatchingMask: mask, handler: &*global];
                    let _: *mut AnyObject = msg_send![event, addLocalMonitorForEventsMatchingMask: mask, handler: &*local];
                }
            }
            // WebKit holds a page to 60 frames a second even on a 120 Hz ProMotion screen. Its own switch for that
            // (Safari's "Prefer Page Rendering Updates near 60fps") goes off, so motion runs at the screen's rate.
            #[cfg(target_os = "macos")]
            let _ = main.with_webview(|w| unsafe {
                use objc2::{msg_send, sel, runtime::{AnyClass, AnyObject}};
                let web = &*(w.inner() as *const AnyObject);
                let config: *mut AnyObject = msg_send![web, configuration];
                let Some(config) = config.as_ref() else { return };
                let prefs: *mut AnyObject = msg_send![config, preferences];
                let (Some(prefs), Some(cls)) = (prefs.as_ref(), AnyClass::get(c"WKPreferences")) else { return };
                let can: bool = msg_send![prefs, respondsToSelector: sel!(_setEnabled:forFeature:)];
                let listed: bool = msg_send![cls, respondsToSelector: sel!(_features)];
                if !can || !listed { return }
                let features: &objc2_foundation::NSArray<AnyObject> = msg_send![cls, _features];
                for f in features.iter() {
                    let key: *mut objc2_foundation::NSString = msg_send![&*f, key];
                    if key.as_ref().is_some_and(|k| k.to_string() == "PreferPageRenderingUpdatesNear60FPSEnabled") { let _: () = msg_send![prefs, _setEnabled: false, forFeature: &*f]; }
                }
            });
            if remember_window(app.handle().clone(), None).unwrap_or(false) {
                use tauri_plugin_window_state::WindowExt;
                let _ = main.restore_state(WINDOW);
            }
            // The 26pt corner's toolbar, unless Nonchalant squared it (square).
            #[cfg(target_os = "macos")]
            unsafe { toolbar(&*(main.ns_window()? as *const objc2::runtime::AnyObject), !app.path().app_config_dir().map(|d| d.join("square-window").exists()).unwrap_or(false)) }
            if !std::env::args().any(|a| a == "--login") { main.show()?; }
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
                .on_navigation(|u| u.as_str() == "https://www.youtube.com/robots.txt")
                .on_page_load(|webview, payload| {
                    if payload.event() == PageLoadEvent::Finished && payload.url().as_str() == "https://www.youtube.com/robots.txt" {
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
        .on_window_event(|window, event| {
            if let WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) = event {
                local::approve_dropped(paths);
            }
            if matches!(event, WindowEvent::CloseRequested { .. } | WindowEvent::Destroyed) {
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
                if let Some((update, bytes)) = STAGED.lock().unwrap_or_else(|e| e.into_inner()).take() {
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
