//! Fixing a page drawn at the wrong scale.
//!
//! NEXUS's main window starts hidden; the window-state plugin puts it back where it was and it is
//! shown afterwards. On Windows the WebView2 page inside can miss that the window landed on a
//! display with a different scale (DPI) and keep drawing at the old one: text comes out much too
//! large (or small) in a window of the right size, until the window is resized. The page notices
//! (its pixel ratio no longer matches the window's scale factor) and asks for this: a resize that
//! the user doesn't see, after which WebView2 draws at the right scale again.

use tauri::{PhysicalSize, WebviewWindow};

use crate::state::CmdResult;

/// Resize the calling window by one pixel and back (a maximized one: restore and maximize again),
/// so its page is laid out and drawn at the display's scale. Returns whether anything was done.
#[tauri::command]
pub async fn window_refit(window: WebviewWindow) -> CmdResult<bool> {
    let err = |e: tauri::Error| e.to_string();
    if !window.is_visible().map_err(err)? || window.is_minimized().map_err(err)? {
        return Ok(false);
    }
    let pause = || std::thread::sleep(std::time::Duration::from_millis(60));
    if window.is_maximized().map_err(err)? {
        window.unmaximize().map_err(err)?;
        pause();
        window.maximize().map_err(err)?;
        return Ok(true);
    }
    let size = window.inner_size().map_err(err)?;
    window.set_size(PhysicalSize::new(size.width + 1, size.height)).map_err(err)?;
    pause();
    window.set_size(size).map_err(err)?;
    Ok(true)
}
