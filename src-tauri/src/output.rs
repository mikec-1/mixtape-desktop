// Speakers and headphones: macOS output devices (Sound panel → Output).
// With the native CoreAudio engine (audio.rs), picking a device switches Mixtape's own output
// directly without touching the rest of your Mac.
use std::ffi::c_void;
use tauri::Emitter;

#[repr(C)]
struct Address { selector: u32, scope: u32, element: u32 }
type Listener = unsafe extern "C" fn(id: u32, count: u32, addresses: *const Address, client_data: *mut c_void) -> i32;

#[link(name = "CoreAudio", kind = "framework")]
unsafe extern "C" {
    fn AudioObjectGetPropertyDataSize(id: u32, address: *const Address, qualifier_size: u32, qualifier: *const c_void, size: *mut u32) -> i32;
    fn AudioObjectGetPropertyData(id: u32, address: *const Address, qualifier_size: u32, qualifier: *const c_void, size: *mut u32, data: *mut c_void) -> i32;
    fn AudioObjectAddPropertyListener(id: u32, address: *const Address, listener: Listener, client_data: *mut c_void) -> i32;
}
#[link(name = "CoreFoundation", kind = "framework")]
unsafe extern "C" {
    fn CFStringGetCString(s: *const c_void, buffer: *mut u8, size: isize, encoding: u32) -> bool;
    fn CFRelease(s: *const c_void);
}

const fn code(s: &[u8; 4]) -> u32 { u32::from_be_bytes(*s) }
const SYSTEM: u32 = 1;
const GLOBAL: u32 = code(b"glob");
const OUTPUT: u32 = code(b"outp");
const fn at(selector: u32, scope: u32) -> Address { Address { selector, scope, element: 0 } }

fn get<T: Copy + Default>(id: u32, address: &Address) -> Option<T> {
    let (mut value, mut size) = (T::default(), std::mem::size_of::<T>() as u32);
    (unsafe { AudioObjectGetPropertyData(id, address, 0, std::ptr::null(), &mut size, &mut value as *mut T as *mut c_void) } == 0).then_some(value)
}
fn size(id: u32, address: &Address) -> u32 {
    let mut size = 0;
    if unsafe { AudioObjectGetPropertyDataSize(id, address, 0, std::ptr::null(), &mut size) } == 0 { size } else { 0 }
}
fn cf_prop(id: u32, selector: u32) -> Option<String> {
    let s: usize = get(id, &at(selector, GLOBAL))?;
    if s == 0 { return None; }
    let mut buffer = [0u8; 512];
    let ok = unsafe { CFStringGetCString(s as *const c_void, buffer.as_mut_ptr(), buffer.len() as isize, 0x0800_0100) };
    unsafe { CFRelease(s as *const c_void) };
    ok.then(|| String::from_utf8_lossy(&buffer[..buffer.iter().position(|&b| b == 0).unwrap_or(0)]).into_owned())
}
fn name(id: u32) -> Option<String> { cf_prop(id, code(b"lnam")) }
fn uid(id: u32) -> Option<String> { cf_prop(id, code(b"uid ")) }

pub fn default_output_id() -> u32 {
    get::<u32>(SYSTEM, &at(code(b"dOut"), GLOBAL)).unwrap_or(0)
}
pub fn is_device_alive(id: u32) -> bool {
    id != 0 && size(id, &at(code(b"stm#"), OUTPUT)) > 0 && get::<u32>(id, &at(code(b"hidn"), GLOBAL)) != Some(1) && get::<u32>(id, &at(code(b"livn"), GLOBAL)) != Some(0)
}
pub fn device_sample_rate(id: u32) -> f64 {
    get::<f64>(id, &at(code(b"nsrt"), GLOBAL)).unwrap_or(48000.0)
}

#[derive(serde::Serialize)]
pub struct Output { id: u32, uid: String, name: String, kind: String, current: bool }

/// System Default plus every alive non-hidden output device, with Mixtape's active choice marked.
#[tauri::command]
pub fn audio_outputs() -> Vec<Output> {
    let all = at(code(b"dev#"), GLOBAL);
    let mut ids = vec![0u32; size(SYSTEM, &all) as usize / 4];
    let mut bytes = (ids.len() * 4) as u32;
    if ids.is_empty() || unsafe { AudioObjectGetPropertyData(SYSTEM, &all, 0, std::ptr::null(), &mut bytes, ids.as_mut_ptr() as *mut c_void) } != 0 { return vec![]; }
    let sys_default = default_output_id();
    let selected = crate::audio::selected_device();
    let default_label = name(sys_default).map(|n| format!("System Default ({n})")).unwrap_or_else(|| "System Default".into());
    let mut out = vec![Output { id: 0, uid: "default".into(), name: default_label, kind: "default".into(), current: selected == 0 }];
    out.extend(
        ids.into_iter()
            .filter(|&id| is_device_alive(id))
            .filter_map(|id| {
                let kind = match get::<u32>(id, &at(code(b"tran"), GLOBAL)).unwrap_or(0).to_be_bytes() {
                    [b'b', b'l', b'u', b'e'] | [b'b', b'l', b'e', b'a'] => "bluetooth", [b'a', b'i', b'r', b'p'] => "airplay", [b'h', b'd', b'm', b'i'] | [b'd', b'p', b'r', b't'] => "display", [b'b', b'l', b't', b'n'] => "builtin", [b'u', b's', b'b', b' '] => "usb", [b'v', b'i', b'r', b't'] | [b'g', b'r', b'u', b'p'] => "virtual", _ => "other",
                };
                Some(Output { id, uid: uid(id)?, name: name(id)?, kind: kind.into(), current: selected != 0 && id == selected })
            }),
    );
    out
}

/// Switches Mixtape's own output device without changing macOS's system output.
#[tauri::command]
pub fn set_audio_output(id: u32) -> Result<(), String> {
    crate::audio::set_output_device(id)
}

static APP: std::sync::OnceLock<tauri::AppHandle> = std::sync::OnceLock::new();
unsafe extern "C" fn on_change(_: u32, _: u32, _: *const Address, _: *mut c_void) -> i32 {
    crate::audio::on_devices_changed();
    if let Some(app) = APP.get() {
        let _ = app.emit("audio-outputs-changed", ());
    }
    0
}
/// Watches CoreAudio for plugged/unplugged speakers or system default output switches.
pub fn watch(app: tauri::AppHandle) {
    if APP.set(app).is_err() { return; }
    for selector in [code(b"dev#"), code(b"dOut")] {
        let addr = at(selector, GLOBAL);
        unsafe { AudioObjectAddPropertyListener(SYSTEM, &addr, on_change, std::ptr::null_mut()) };
    }
}
