//! Floating overlay window: always-on-top, click-through, show/hide.
//!
//! The overlay is a normal top-most (HWND_TOPMOST) window. It stays above
//! ordinary desktop windows but deliberately does not try to draw over
//! exclusive-fullscreen games, the secure desktop (UAC / lock screen) or
//! protected content — those are OS security boundaries.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;

use serde::Serialize;
use serde_json::json;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::state::{friendly, AppState, CmdResult};

pub const LABEL: &str = "overlay";

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OverlayState {
    pub visible: bool,
    pub click_through: bool,
    pub pinned: bool,
}

fn pinned(app: &AppHandle) -> bool {
    let st = app.state::<AppState>();
    let value = st
        .store()
        .ok()
        .and_then(|s| s.get_setting("overlayPinned").ok().flatten())
        .and_then(|v| v.as_bool())
        .unwrap_or(true);
    value
}

fn emit_state(app: &AppHandle) {
    let st = app.state::<AppState>();
    let visible = app.get_webview_window(LABEL).and_then(|w| w.is_visible().ok()).unwrap_or(false);
    let pinned = pinned(app);
    let _ = app.emit(
        "nexus://overlay-state",
        OverlayState { visible, click_through: st.is_click_through(), pinned },
    );
}

fn persist(app: &AppHandle, key: &str, value: serde_json::Value) {
    let st = app.state::<AppState>();
    if let Ok(s) = st.store() {
        let _ = s.set_setting(key, &value);
    };
}

pub fn set_visible(app: &AppHandle, visible: bool) -> tauri::Result<()> {
    if let Some(w) = app.get_webview_window(LABEL) {
        if visible {
            w.show()?;
            // Re-assert top-most each time it is shown (other apps may have claimed it).
            w.set_always_on_top(pinned(app))?;
        } else {
            w.hide()?;
            // No performance sampling / FPS tracing while nobody can see it.
            app.state::<crate::perf::PerfState>().stop_fps();
        }
    }
    persist(app, "overlayVisible", json!(visible));
    emit_state(app);
    Ok(())
}

pub fn toggle(app: &AppHandle) -> tauri::Result<()> {
    let visible = app.get_webview_window(LABEL).and_then(|w| w.is_visible().ok()).unwrap_or(false);
    set_visible(app, !visible)
}

/// Users can turn the click-through feature off entirely (Settings → Overlay).
fn click_through_allowed(app: &AppHandle) -> bool {
    let st = app.state::<AppState>();
    let allowed = st
        .store()
        .ok()
        .and_then(|s| s.get_setting("overlayAllowClickThrough").ok().flatten())
        .and_then(|v| v.as_bool())
        .unwrap_or(true);
    allowed
}

pub fn set_click_through(app: &AppHandle, enabled: bool) -> tauri::Result<()> {
    let enabled = enabled && click_through_allowed(app);
    let st = app.state::<AppState>();
    st.click_through.store(enabled, Ordering::SeqCst);
    if let Some(w) = app.get_webview_window(LABEL) {
        w.set_ignore_cursor_events(enabled)?;
    }
    if enabled {
        watch_button(app);
    }
    persist(app, "overlayClickThrough", json!(enabled));
    emit_state(app);
    Ok(())
}

/// Where the overlay's click-through button is: x, y, width, height in physical pixels from the
/// window's top left. While clicks pass through the overlay, this spot still takes them, so the
/// button that turned click-through on also turns it off.
static BUTTON: Mutex<Option<[i32; 4]>> = Mutex::new(None);
/// Counts the watchers, so that an earlier one stops when a new one starts.
static WATCHER: AtomicU64 = AtomicU64::new(0);

#[tauri::command]
pub fn overlay_button_area(area: Option<[i32; 4]>) {
    *BUTTON.lock().unwrap_or_else(|e| e.into_inner()) = area.filter(|a| a[2] > 0 && a[3] > 0);
}

#[cfg(any(windows, test))]
/// Whether a screen point is on the button of a window whose top left is `at`.
fn on_button(area: Option<[i32; 4]>, at: (i32, i32), p: (i32, i32)) -> bool {
    area.is_some_and(|[x, y, w, h]| {
        let (px, py) = (p.0 - at.0 - x, p.1 - at.1 - y);
        (0..w).contains(&px) && (0..h).contains(&py)
    })
}

#[cfg(windows)]
fn watch_button(app: &AppHandle) {
    let mine = WATCHER.fetch_add(1, Ordering::SeqCst) + 1;
    let app = app.clone();
    std::thread::spawn(move || {
        let on = |app: &AppHandle| app.state::<AppState>().is_click_through() && WATCHER.load(Ordering::SeqCst) == mine;
        let mut taking = false;
        while on(&app) {
            std::thread::sleep(std::time::Duration::from_millis(40));
            let Some(w) = app.get_webview_window(LABEL) else { continue };
            if !w.is_visible().unwrap_or(false) {
                std::thread::sleep(std::time::Duration::from_millis(300));
                continue;
            }
            let area = *BUTTON.lock().unwrap_or_else(|e| e.into_inner());
            let (Some(p), Ok(at)) = (crate::win_input::pointer(), w.inner_position()) else { continue };
            let over = on_button(area, (at.x, at.y), p);
            if over != taking && on(&app) {
                taking = over;
                let _ = w.set_ignore_cursor_events(!over);
                // turned off in the meantime: the whole overlay takes the mouse again
                if !app.state::<AppState>().is_click_through() {
                    let _ = w.set_ignore_cursor_events(false);
                }
            }
        }
    });
}

#[cfg(not(windows))]
fn watch_button(_app: &AppHandle) {
    WATCHER.fetch_add(1, Ordering::SeqCst);
}

pub fn toggle_click_through(app: &AppHandle) -> tauri::Result<()> {
    let enabled = !app.state::<AppState>().is_click_through();
    set_click_through(app, enabled)
}

#[tauri::command]
pub fn overlay_show(app: AppHandle, visible: bool) -> CmdResult<()> {
    set_visible(&app, visible).map_err(friendly)
}

#[tauri::command]
pub fn overlay_toggle(app: AppHandle) -> CmdResult<()> {
    toggle(&app).map_err(friendly)
}

#[tauri::command]
pub fn overlay_set_click_through(app: AppHandle, enabled: bool) -> CmdResult<()> {
    set_click_through(&app, enabled).map_err(friendly)
}

#[tauri::command]
pub fn overlay_set_pinned(app: AppHandle, pinned: bool) -> CmdResult<()> {
    if let Some(w) = app.get_webview_window(LABEL) {
        w.set_always_on_top(pinned).map_err(friendly)?;
    }
    persist(&app, "overlayPinned", json!(pinned));
    emit_state(&app);
    Ok(())
}

#[tauri::command]
pub fn overlay_state(app: AppHandle, state: State<AppState>) -> CmdResult<OverlayState> {
    let w = app.get_webview_window(LABEL);
    Ok(OverlayState {
        visible: w.and_then(|w| w.is_visible().ok()).unwrap_or(false),
        click_through: state.is_click_through(),
        pinned: pinned(&app),
    })
}

/// Restore overlay visibility / click-through / pin from the last session.
pub fn restore(app: &AppHandle) {
    let st = app.state::<AppState>();
    let (visible, click, pinned, on_startup) = match st.store() {
        Ok(s) => {
            let b = |k: &str, d: bool| s.get_setting(k).ok().flatten().and_then(|v| v.as_bool()).unwrap_or(d);
            (b("overlayVisible", false), b("overlayClickThrough", false), b("overlayPinned", true), b("overlayOnStartup", false))
        }
        Err(_) => (false, false, true, false),
    };
    if let Some(w) = app.get_webview_window(LABEL) {
        let _ = w.set_always_on_top(pinned);
    }
    // Never come back click-through while hidden; it would be confusing.
    let _ = set_click_through(app, click && (visible || on_startup));
    if visible || on_startup {
        let _ = set_visible(app, true);
    }
}

#[cfg(test)]
mod tests {
    use super::on_button;

    #[test]
    fn only_the_button_takes_the_mouse() {
        let area = Some([200, 4, 24, 24]);
        let at = (-1500, 80); // a window on a screen to the left
        assert!(on_button(area, at, (-1300, 84)));
        assert!(on_button(area, at, (-1277, 107)));
        for p in [(-1301, 84), (-1276, 90), (-1300, 83), (-1290, 108), (0, 0)] {
            assert!(!on_button(area, at, p), "{p:?}");
        }
        assert!(!on_button(None, at, (-1300, 84)));
    }
}
