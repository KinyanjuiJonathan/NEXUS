//! Documents kept for a client or a project in the Accounts area: CVs, project details,
//! source code archives and the like. Each file is copied into its own folder inside the NEXUS
//! data folder (`documents/<id>/<file name>`), and the record about it lives in the database.
//! They are ordinary files: not encrypted by NEXUS, and not part of the database backups.

use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::State;

use crate::state::{AppState, CmdResult};

const MAX_BYTES: u64 = 500 * 1024 * 1024;
/// Kinds that open in their usual app. Anything else (programs and scripts among them) is only
/// shown in its folder, so a double-click in NEXUS never runs a file someone sent.
const OPENS: [&str; 22] = [
    "pdf", "doc", "docx", "rtf", "odt", "txt", "md", "csv", "xls", "xlsx", "ods", "ppt", "pptx", "odp", "png", "jpg", "jpeg", "gif", "webp", "bmp", "zip", "7z",
];

#[derive(Serialize, Debug, PartialEq)]
pub struct Added {
    name: String,
    size: u64,
}

fn folder(data: &Path, id: &str) -> CmdResult<PathBuf> {
    if id.is_empty() || id.len() > 64 || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return Err("That document's reference is not valid.".into());
    }
    Ok(data.join("documents").join(id))
}

fn add(data: &Path, id: &str, from: &Path) -> CmdResult<Added> {
    let dir = folder(data, id)?;
    let meta = std::fs::metadata(from).map_err(|e| format!("That file could not be read ({e})."))?;
    if !meta.is_file() {
        return Err("Choose a file. For a whole folder, use Link a folder.".into());
    }
    if meta.len() > MAX_BYTES {
        return Err("That file is larger than 500 MB. Link its folder instead.".into());
    }
    let name = from.file_name().ok_or("That file has no name.")?.to_owned();
    if dir.exists() {
        return Err("That document is already stored.".into());
    }
    std::fs::create_dir_all(&dir).map_err(|e| format!("The document could not be stored ({e})."))?;
    match std::fs::copy(from, dir.join(&name)) {
        Ok(size) => Ok(Added { name: name.to_string_lossy().into_owned(), size }),
        Err(e) => {
            let _ = std::fs::remove_dir_all(&dir);
            Err(format!("The document could not be stored ({e})."))
        }
    }
}

/// The one file in a document's folder.
fn find(data: &Path, id: &str) -> CmdResult<PathBuf> {
    std::fs::read_dir(folder(data, id)?)
        .ok()
        .and_then(|mut d| d.find_map(|e| e.ok().map(|e| e.path()).filter(|p| p.is_file())))
        .ok_or_else(|| "That file is not on this PC. NEXUS Preview and restored backups have the list of documents, not the files.".into())
}

fn remove(data: &Path, id: &str) -> CmdResult<()> {
    match std::fs::remove_dir_all(folder(data, id)?) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(format!("The file could not be deleted ({e}). Close it if it is open, and try again.")),
        _ => Ok(()),
    }
}

fn opens(file: &Path) -> bool {
    file.extension().is_some_and(|e| OPENS.contains(&e.to_string_lossy().to_ascii_lowercase().as_str()))
}

fn data(state: &State<AppState>) -> CmdResult<PathBuf> {
    state.data_dir().map(Path::to_path_buf).ok_or_else(|| "NEXUS is still starting. Try again in a moment.".into())
}

async fn work<T: Send + 'static>(f: impl FnOnce() -> CmdResult<T> + Send + 'static) -> CmdResult<T> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn document_add(state: State<'_, AppState>, id: String, path: String) -> CmdResult<Added> {
    let d = data(&state)?;
    work(move || add(&d, &id, Path::new(&path))).await
}

#[tauri::command]
pub async fn document_remove(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    let d = data(&state)?;
    work(move || remove(&d, &id)).await
}

/// Open a document in its usual app, or show it in its folder (`reveal`, or a kind NEXUS does not open).
#[tauri::command]
pub async fn document_open(state: State<'_, AppState>, id: String, reveal: bool) -> CmdResult<()> {
    let d = data(&state)?;
    work(move || {
        let file = find(&d, &id)?;
        let r = if !reveal && opens(&file) { launch(&file) } else { show(&file) };
        r.map_err(|e| format!("The document could not be opened ({e})."))
    })
    .await
}

/// Open a linked folder. Only folders, so a changed record can never start a program.
#[tauri::command]
pub async fn folder_open(path: String) -> CmdResult<()> {
    work(move || {
        let p = PathBuf::from(&path);
        if !p.is_absolute() || !p.is_dir() {
            return Err("That folder is no longer there. It may have been moved, or be on a drive that isn't connected.".into());
        }
        launch(&p).map_err(|e| format!("The folder could not be opened ({e})."))
    })
    .await
}

#[cfg(windows)]
fn launch(p: &Path) -> std::io::Result<()> {
    std::process::Command::new("explorer.exe").arg(p).spawn().map(|_| ())
}

#[cfg(windows)]
fn show(file: &Path) -> std::io::Result<()> {
    launch(file.parent().unwrap_or(file))
}

#[cfg(not(windows))]
fn launch(p: &Path) -> std::io::Result<()> {
    std::process::Command::new(if cfg!(target_os = "macos") { "open" } else { "xdg-open" }).arg(p).spawn().map(|_| ())
}

#[cfg(not(windows))]
fn show(file: &Path) -> std::io::Result<()> {
    launch(file.parent().unwrap_or(file))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn documents_are_copied_found_and_removed_and_never_leave_their_folder() {
        let dir = std::env::temp_dir().join(format!("nexus-documents-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("dir");
        let cv = dir.join("CV Amina.pdf");
        std::fs::write(&cv, b"cv").expect("file");
        assert_eq!(add(&dir, "a-1", &cv), Ok(Added { name: "CV Amina.pdf".into(), size: 2 }));
        assert!(add(&dir, "a-1", &cv).is_err(), "never written over");
        assert!(cv.exists(), "the original stays where it was");
        assert_eq!(find(&dir, "a-1").expect("found"), dir.join("documents").join("a-1").join("CV Amina.pdf"));
        for bad in ["", "..", "../x", "a/b", "a\\b", "C:"] {
            assert!(add(&dir, bad, &cv).is_err() && remove(&dir, bad).is_err() && find(&dir, bad).is_err(), "{bad}");
        }
        assert!(add(&dir, "b", &dir).is_err(), "a folder is linked, not copied");
        remove(&dir, "a-1").expect("removed");
        remove(&dir, "a-1").expect("already gone is fine");
        assert!(find(&dir, "a-1").is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn programs_and_scripts_are_shown_not_opened() {
        for yes in ["CV.pdf", "plan.DOCX", "site.zip", "logo.png"] {
            assert!(opens(Path::new(yes)), "{yes}");
        }
        for no in ["setup.exe", "run.bat", "x.ps1", "page.html", "a.js", "x.lnk", "noext", "cv.pdf.scr"] {
            assert!(!opens(Path::new(no)), "{no}");
        }
    }
}
