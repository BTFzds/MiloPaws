//! Custom key sounds uploaded from the settings panel. Each file lives next to
//! settings.json under `sounds/`, with a small JSON index describing the uploads.

use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize, Clone)]
pub struct SoundEntry {
    pub id: String,
    pub name: String,
    pub ext: String,
}

fn sounds_dir() -> PathBuf {
    crate::config::app_data_dir().join("sounds")
}

fn index_path() -> PathBuf {
    sounds_dir().join("index.json")
}

fn read_index() -> Vec<SoundEntry> {
    fs::read_to_string(index_path())
        .ok()
        .and_then(|text| serde_json::from_str::<Vec<SoundEntry>>(&text).ok())
        .unwrap_or_default()
}

fn write_index(entries: &[SoundEntry]) -> Result<(), String> {
    fs::create_dir_all(sounds_dir()).map_err(|e| e.to_string())?;
    let text = serde_json::to_string_pretty(entries).map_err(|e| e.to_string())?;
    fs::write(index_path(), text).map_err(|e| e.to_string())
}

fn mime_ext(mime: &str) -> &'static str {
    match mime {
        "audio/mpeg" | "audio/mp3" => "mp3",
        "audio/wav" | "audio/x-wav" | "audio/wave" => "wav",
        "audio/ogg" => "ogg",
        "audio/mp4" | "audio/m4a" | "audio/aac" => "m4a",
        "audio/flac" => "flac",
        _ => "mp3",
    }
}

fn mime_of(ext: &str) -> &'static str {
    match ext {
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "ogg" => "audio/ogg",
        "m4a" => "audio/mp4",
        "flac" => "audio/flac",
        _ => "audio/mpeg",
    }
}

fn new_id() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    format!("s{nanos}")
}

#[tauri::command]
pub fn list_sounds() -> Vec<SoundEntry> {
    read_index()
}

#[tauri::command]
pub fn save_sound(name: String, data_url: String) -> Result<SoundEntry, String> {
    let (mime, payload) = match data_url.split_once(',') {
        Some((head, body)) => {
            let mime = head
                .trim_start_matches("data:")
                .split(';')
                .next()
                .unwrap_or("audio/mpeg")
                .to_string();
            (mime, body.to_string())
        }
        None => ("audio/mpeg".to_string(), data_url),
    };
    let ext = mime_ext(&mime).to_string();
    let bytes = crate::paint::decode_base64(&payload)?;
    let dir = sounds_dir();
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let id = new_id();
    fs::write(dir.join(format!("{id}.{ext}")), bytes).map_err(|e| e.to_string())?;
    let entry = SoundEntry {
        id: id.clone(),
        name: if name.trim().is_empty() {
            "自定义音效".to_string()
        } else {
            name.trim().chars().take(40).collect()
        },
        ext,
    };
    let mut entries = read_index();
    entries.push(entry.clone());
    write_index(&entries)?;
    Ok(entry)
}

#[tauri::command]
pub fn read_sound(id: String) -> Result<String, String> {
    let entry = read_index()
        .into_iter()
        .find(|e| e.id == id)
        .ok_or_else(|| "sound not found".to_string())?;
    let bytes = fs::read(sounds_dir().join(format!("{}.{}", entry.id, entry.ext)))
        .map_err(|e| e.to_string())?;
    Ok(format!(
        "data:{};base64,{}",
        mime_of(&entry.ext),
        crate::paint::encode_base64(&bytes)
    ))
}

#[tauri::command]
pub fn delete_sound(id: String) -> Result<(), String> {
    let mut entries = read_index();
    if let Some(pos) = entries.iter().position(|e| e.id == id) {
        let entry = entries.remove(pos);
        let _ = fs::remove_file(sounds_dir().join(format!("{}.{}", entry.id, entry.ext)));
        write_index(&entries)?;
    }
    Ok(())
}
