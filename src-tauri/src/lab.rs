//! The Typing Lab: a window with real code editors (Monaco, the editor of VS Code, and
//! CodeMirror) and a plain text box, where the Auto Typer types sample texts and the result is
//! checked against what it was given. It is the only NEXUS window the Auto Typer may type into,
//! and only for a run the Lab itself starts (`TyperJob::lab`).

use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

use crate::state::CmdResult;

pub const LABEL: &str = "lab";

/// Open the Typing Lab, or bring it to the front.
///
/// Async on purpose: on Windows a synchronous command runs on the main thread, and building a
/// window there waits for that same thread, so the whole app froze (v1.1.49).
#[tauri::command]
pub async fn lab_open(app: AppHandle) -> CmdResult<()> {
    if let Some(w) = app.get_webview_window(LABEL) {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        return Ok(());
    }
    WebviewWindowBuilder::new(&app, LABEL, WebviewUrl::App("index.html?window=lab".into()))
        .title("NEXUS Typing Lab")
        .inner_size(1240.0, 820.0)
        .min_inner_size(900.0, 600.0)
        .center()
        .build()
        .map(|_| ())
        .map_err(|e| format!("Could not open the Typing Lab: {e}"))
}

/// The Lab window's handle, when it is open: the one NEXUS window a Lab run may type into.
#[cfg(windows)]
pub fn window_handle(app: &AppHandle) -> Option<isize> {
    app.get_webview_window(LABEL)?.hwnd().ok().map(|h| h.0 as isize)
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    /// Every command that builds a window must be async, or NEXUS freezes on Windows when it runs.
    /// Reads the source: a command is `#[tauri::command]` followed by its `fn` line, and its body
    /// runs to the next item at the start of a line.
    #[test]
    fn commands_that_open_windows_are_async() {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("src");
        let mut bad = Vec::new();
        for entry in std::fs::read_dir(&dir).expect("src folder") {
            let path = entry.expect("entry").path();
            if path.extension().and_then(|e| e.to_str()) != Some("rs") {
                continue;
            }
            let text = std::fs::read_to_string(&path).expect("source file");
            let lines: Vec<&str> = text.lines().collect();
            for (i, line) in lines.iter().enumerate() {
                if line.trim() != "#[tauri::command]" {
                    continue;
                }
                let Some(sig) = lines[i + 1..].iter().find(|l| l.contains("fn ")) else { continue };
                if sig.contains("async fn") {
                    continue;
                }
                let start = i + 1;
                let end = lines[start + 1..].iter().position(|l| l.starts_with("pub ") || l.starts_with("fn ") || l.starts_with("#[")).map_or(lines.len(), |p| start + 1 + p);
                if lines[start..end].iter().any(|l| l.contains("WebviewWindowBuilder::new")) {
                    bad.push(format!("{}: {}", path.file_name().unwrap().to_string_lossy(), sig.trim()));
                }
            }
        }
        assert!(bad.is_empty(), "these commands build a window but are not async, which freezes NEXUS on Windows: {bad:?}");
    }
}
