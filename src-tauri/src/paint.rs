//! Hand-painted coat packs: the design window saves the two painted textures plus the
//! shape sliders next to settings.json, so a custom coat survives restarts and works on
//! Windows, macOS and Linux alike.

use std::fs;
use std::path::PathBuf;

use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

#[derive(serde::Serialize, serde::Deserialize, Default, Clone)]
pub struct PaintPack {
    pub head: String,
    pub body: String,
    #[serde(default)]
    pub shape: String,
}

fn paint_dir() -> PathBuf {
    crate::config::app_data_dir().join("paint")
}

const ALPHABET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

pub(crate) fn decode_base64(input: &str) -> Result<Vec<u8>, String> {
    let mut out = Vec::with_capacity(input.len() / 4 * 3);
    let mut buffer = 0u32;
    let mut bits = 0u32;
    for byte in input.bytes() {
        if byte == b'=' || byte.is_ascii_whitespace() {
            continue;
        }
        let value = ALPHABET
            .iter()
            .position(|c| *c == byte)
            .ok_or_else(|| "invalid base64 payload".to_string())? as u32;
        buffer = (buffer << 6) | value;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push((buffer >> bits) as u8);
        }
    }
    Ok(out)
}

pub(crate) fn encode_base64(data: &[u8]) -> String {
    let mut out = String::with_capacity((data.len() + 2) / 3 * 4);
    for chunk in data.chunks(3) {
        let b = [
            chunk[0],
            *chunk.get(1).unwrap_or(&0),
            *chunk.get(2).unwrap_or(&0),
        ];
        let n = ((b[0] as u32) << 16) | ((b[1] as u32) << 8) | b[2] as u32;
        out.push(ALPHABET[(n >> 18) as usize & 63] as char);
        out.push(ALPHABET[(n >> 12) as usize & 63] as char);
        out.push(if chunk.len() > 1 {
            ALPHABET[(n >> 6) as usize & 63] as char
        } else {
            '='
        });
        out.push(if chunk.len() > 2 {
            ALPHABET[n as usize & 63] as char
        } else {
            '='
        });
    }
    out
}

fn strip_prefix(data_url: &str) -> &str {
    match data_url.split_once(',') {
        Some((head, body)) if head.starts_with("data:") => body,
        _ => data_url,
    }
}

fn to_data_url(png: &[u8]) -> String {
    format!("data:image/png;base64,{}", encode_base64(png))
}

#[tauri::command]
pub fn save_paint_pack(head: String, body: String, shape: String) -> Result<(), String> {
    let dir = paint_dir();
    fs::create_dir_all(&dir).map_err(|e| format!("cannot create {dir:?}: {e}"))?;
    for (name, data) in [("head.png", &head), ("body.png", &body)] {
        let bytes = decode_base64(strip_prefix(data)).map_err(|e| format!("{name}: {e}"))?;
        fs::write(dir.join(name), bytes).map_err(|e| format!("cannot write {name}: {e}"))?;
    }
    fs::write(dir.join("shape.json"), shape).map_err(|e| format!("cannot write shape: {e}"))?;
    Ok(())
}

#[tauri::command]
pub fn load_paint_pack() -> Result<Option<PaintPack>, String> {
    let dir = paint_dir();
    let head = fs::read(dir.join("head.png")).ok();
    let body = fs::read(dir.join("body.png")).ok();
    match (head, body) {
        (Some(head), Some(body)) => Ok(Some(PaintPack {
            head: to_data_url(&head),
            body: to_data_url(&body),
            shape: fs::read_to_string(dir.join("shape.json")).unwrap_or_default(),
        })),
        _ => Ok(None),
    }
}

#[tauri::command]
pub fn clear_paint_pack() -> Result<(), String> {
    let dir = paint_dir();
    for name in ["head.png", "body.png", "shape.json"] {
        let _ = fs::remove_file(dir.join(name));
    }
    Ok(())
}

#[tauri::command]
pub fn open_design_window(app: AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("design") {
        let _ = window.show();
        let _ = window.set_focus();
        return Ok(());
    }
    WebviewWindowBuilder::new(&app, "design", WebviewUrl::App("design.html".into()))
        .title("Milo 设计台")
        .inner_size(1380.0, 800.0)
        .min_inner_size(1100.0, 640.0)
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}
