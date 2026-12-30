// Keep the real desktop picture intact. The wallpaper webview starts hidden and
// asks to be ordered in only after it has a complete frame to show.
use objc2::{msg_send, runtime::{AnyClass, AnyObject}};
use objc2_app_kit::{NSWindow, NSWindowCollectionBehavior as Behavior};
use objc2_core_graphics::{CGWindowLevelForKey, CGWindowLevelKey as Key};
use objc2_foundation::{NSArray, NSRect};

#[tauri::command]
pub async fn place_wallpaper(window: tauri::WebviewWindow) -> Result<(), String> {
    if window.label() != "wallpaper" { return Err("Unexpected window".into()) }
    let (tx, rx) = std::sync::mpsc::channel();
    let win = window.clone();
    window.run_on_main_thread(move || {
        let _ = tx.send(place(&win));
    }).map_err(|e| e.to_string())?;
    rx.recv().map_err(|e| e.to_string())?
}

fn place(win: &tauri::WebviewWindow) -> Result<(), String> {
    let level = CGWindowLevelForKey(Key::DesktopWindowLevelKey) + 1;
    if level >= CGWindowLevelForKey(Key::DesktopIconWindowLevelKey) {
        return Err("No space below Finder icons".into());
    }
    unsafe {
        let ns = &*win.ns_window().map_err(|e| e.to_string())?.cast::<NSWindow>();
        let screens: &NSArray<AnyObject> = msg_send![AnyClass::get(c"NSScreen").unwrap(), screens];
        // The first screen owns the menu bar. mainScreen follows the focused app.
        let Some(screen) = screens.firstObject() else { ns.orderOut(None); return Ok(()) };
        let frame: NSRect = msg_send![&*screen, frame];
        ns.setIgnoresMouseEvents(true);
        ns.setExcludedFromWindowsMenu(true);
        ns.setCanHide(false);
        ns.setHidesOnDeactivate(false);
        ns.setHasShadow(false);
        ns.setCollectionBehavior(Behavior::CanJoinAllSpaces | Behavior::Stationary | Behavior::IgnoresCycle);
        ns.setLevel(level as isize);
        ns.setFrame_display(frame, true);
        ns.orderFrontRegardless();
    }
    Ok(())
}
