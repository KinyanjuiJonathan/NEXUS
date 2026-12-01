//! Relay: carrying text from one app to another by hand, quickly.
//!
//! The user saves the place of a text box (a point on the screen) once. On a
//! key press NEXUS puts the text on the clipboard, clicks that place and
//! pastes. Nothing here runs by itself: every step is started by the user,
//! and sending the message in the other app stays with the user unless they
//! switched "press Enter after pasting" on.
//!
//! This file also handles opening NEXUS with the Auto Typer alone ("--typer").

use serde::Serialize;
use tauri::{AppHandle, Emitter};

use crate::state::{friendly, CmdResult};

#[derive(Serialize)]
pub struct Point {
    x: i32,
    y: i32,
}

/// Where the mouse pointer is right now, in screen pixels. Used to save the place of a text box.
#[tauri::command]
pub fn relay_point() -> CmdResult<Point> {
    #[cfg(windows)]
    {
        crate::win_input::pointer().map(|(x, y)| Point { x, y }).ok_or_else(|| "The pointer's position could not be read.".to_string())
    }
    #[cfg(not(windows))]
    {
        Err("Saving a place on the screen runs in the Windows desktop app.".into())
    }
}

/// The text on the clipboard ("" when it holds something that is not text).
#[tauri::command]
pub fn relay_clipboard() -> CmdResult<String> {
    let mut board = arboard::Clipboard::new().map_err(friendly)?;
    Ok(board.get_text().unwrap_or_default())
}

/// Put text on the clipboard.
#[tauri::command]
pub fn relay_copy(text: String) -> CmdResult<()> {
    arboard::Clipboard::new().and_then(|mut b| b.set_text(text)).map_err(friendly)
}

/// Put `text` into the text box at the saved place: copy it, click there, paste, and press Enter if asked.
/// If one of NEXUS's own windows covers the place it is put away first, so the click lands on the other app.
#[tauri::command]
pub async fn relay_paste(app: AppHandle, x: i32, y: i32, text: String, enter: bool) -> CmdResult<()> {
    if text.is_empty() {
        return Err("There is no text to send.".into());
    }
    tauri::async_runtime::spawn_blocking(move || paste(&app, x, y, text, enter)).await.map_err(friendly)?
}

#[cfg(windows)]
fn paste(app: &AppHandle, x: i32, y: i32, text: String, enter: bool) -> CmdResult<()> {
    use std::{thread::sleep, time::Duration};
    arboard::Clipboard::new().and_then(|mut b| b.set_text(text)).map_err(friendly)?;
    if crate::win_input::point_on_own_window(x, y) {
        use tauri::Manager;
        if let Some(w) = app.get_webview_window("main") {
            let _ = w.minimize();
        }
        sleep(Duration::from_millis(420));
        if crate::win_input::point_on_own_window(x, y) {
            return Err("A NEXUS window is covering that text box. Move it aside and try again.".into());
        }
    }
    crate::win_input::click_at(x, y);
    // the other app needs a moment to take the focus and put the caret in the box
    sleep(Duration::from_millis(260));
    crate::win_input::paste(enter);
    Ok(())
}

#[cfg(not(windows))]
fn paste(_app: &AppHandle, _x: i32, _y: i32, _text: String, _enter: bool) -> CmdResult<()> {
    Err("Sending text to another app runs in the Windows desktop app.".into())
}

/// NEXUS was started (or started again) with "--typer": the Auto Typer alone was asked for.
pub fn wants_typer(args: &[String]) -> bool {
    args.iter().any(|a| a == "--typer")
}

/// Show NEXUS with only the Auto Typer on screen. The window is told by an event; a window that is
/// still loading asks `typer_alone_asked` instead.
pub fn open_typer_alone(app: &AppHandle) {
    crate::show_main(app);
    let _ = app.emit_to("main", "nexus://typer-alone", ());
}

/// Whether this run of NEXUS was started for the Auto Typer alone.
#[tauri::command]
pub fn typer_alone_asked() -> bool {
    wants_typer(&std::env::args().collect::<Vec<_>>())
}

#[cfg(test)]
mod tests {
    use super::wants_typer;

    #[test]
    fn only_the_typer_argument_asks_for_the_typer() {
        let args = |a: &[&str]| a.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert!(wants_typer(&args(&["nexus.exe", "--typer"])));
        assert!(!wants_typer(&args(&["nexus.exe", "--minimized"])));
        assert!(!wants_typer(&args(&["nexus.exe"])));
    }
}
