//! The Typing Lab: a window with real code editors (Monaco, the editor of VS Code, and
//! CodeMirror) and a plain text box, where the Auto Typer types sample texts and the result is
//! checked against what it was given. It is the only NEXUS window the Auto Typer may type into,
//! and only for a run the Lab itself starts (`TyperJob::lab`).

use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

use crate::state::CmdResult;

pub const LABEL: &str = "lab";

/// Open the Typing Lab, or bring it to the front.
#[tauri::command]
pub fn lab_open(app: AppHandle) -> CmdResult<()> {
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
