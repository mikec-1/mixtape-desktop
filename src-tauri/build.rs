fn main() {
    // Passes DISCORD_CLIENT_ID from the shell or ../.env to discord.rs's option_env!.
    println!("cargo:rerun-if-changed=../.env");
    println!("cargo:rerun-if-env-changed=DISCORD_CLIENT_ID");
    let id = std::env::var("DISCORD_CLIENT_ID").ok().or_else(|| {
        std::fs::read_to_string("../.env").ok()?.lines().find_map(|l| l.trim().strip_prefix("DISCORD_CLIENT_ID=").map(|v| v.trim_matches(['"', '\'', ' ']).to_string()))
    });
    if let Some(id) = id {
        println!("cargo:rustc-env=DISCORD_CLIENT_ID={id}");
    }
    // onnxruntime's CoreML code calls ___isPlatformVersionAtLeast, which lives in clang's runtime; release links drop it unless we add it.
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        if let Ok(out) = std::process::Command::new("clang").arg("--print-runtime-dir").output() {
            if out.status.success() {
                let dir = String::from_utf8_lossy(&out.stdout).trim().to_string();
                if !dir.is_empty() {
                    println!("cargo:rustc-link-search={dir}");
                    println!("cargo:rustc-link-lib=static=clang_rt.osx");
                }
            }
        }
    }
    let attributes = tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "float",
            "float_notch",
            "place_wallpaper",
            "notch_geometry",
            "notch_hot",
            "liquid",
            "drag",
            "stage_update",
            "dance",
            "scan_music",
            "allow_music",
            "local_lyrics",
            "read_text",
            "pick_text_files",
            "clipboard_link",
            "spotify_files",
            "downloads_dir",
            "save_download",
            "delete_downloads",
            "downloads_size",
            "oauth_start",
            "oauth_wait",
            "oauth_done",
            "oauth_cancel",
            "discord_set",
            "discord_clear",
            "subject_x",
            "can_align",
            "can_liquid",
            "remember_window",
            "square",
            "align_words",
            "cancel_align",
            "resequence_remix",
            "transcribe_segments",
            "audio_decode_mono16k",
            "audio_decode_wav",
            "audio_outputs",
            "set_audio_output",
            "audio_stream_open",
            "audio_stream_chunk",
            "audio_stream_end",
            "audio_stream_abort",
            "audio_load_file",
            "audio_play",
            "audio_pause",
            "audio_stop",
            "audio_seek",
            "audio_set_volume",
            "audio_set_eq",
            "audio_set_speed",
            "now_playing_set",
        ]),
    );
    tauri_build::try_build(attributes).expect("error while running tauri build script");
}
