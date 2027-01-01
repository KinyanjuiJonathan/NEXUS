//! Keeps this PC's own taskbar away while the mouse is on a remote computer's window (1.1.76). A taskbar that
//! hides itself comes up when the mouse reaches the edge of the screen, and then covers the taskbar of the
//! computer in the RustDesk window. Over any other window it comes up as always. A taskbar that is always
//! visible is left alone: nothing can lie under it.

/// What the mouse is on decides, for the taskbar of that screen only. `in_use`: the Start menu or the taskbar
/// itself has been opened, with the keyboard or the button on NEXUS's tabs.
#[cfg_attr(not(windows), allow(dead_code))]
fn keep_away(on: bool, hides_itself: bool, mouse_here: bool, over_remote: bool, in_use: bool) -> bool {
    on && hides_itself && mouse_here && over_remote && !in_use
}

/// Switch it on or off. The first time it also brings back a taskbar that a NEXUS that stopped suddenly left hidden.
#[tauri::command]
pub fn taskbar_keep_away(app: tauri::AppHandle, on: bool) {
    #[cfg(windows)]
    win::set(&app, on);
    #[cfg(not(windows))]
    let _ = (app, on);
}

/// Show the taskbar of the screen this window is on, whatever the mouse is over.
#[tauri::command]
pub fn taskbar_show(window: tauri::WebviewWindow) {
    #[cfg(windows)]
    win::show_for(&window);
    #[cfg(not(windows))]
    let _ = window;
}

/// Before NEXUS ends.
pub fn restore() {
    #[cfg(windows)]
    win::restore();
}

#[cfg(windows)]
mod win {
    use std::path::PathBuf;
    use std::sync::atomic::{AtomicBool, AtomicU64, Ordering::SeqCst};
    use std::sync::{Mutex, MutexGuard, Once, OnceLock};
    use std::time::{Duration, Instant};

    use tauri::Manager;
    use windows::core::{w, PCWSTR};
    use windows::Win32::Foundation::{HWND, POINT, RECT};
    use windows::Win32::Graphics::Gdi::{MonitorFromPoint, MONITOR_DEFAULTTONEAREST};
    use windows::Win32::UI::Shell::{SHAppBarMessage, ABE_LEFT, ABE_RIGHT, ABE_TOP, ABM_GETSTATE, ABM_GETTASKBARPOS, ABS_AUTOHIDE, APPBARDATA};
    use windows::Win32::UI::WindowsAndMessaging::{FindWindowExW, GetAncestor, GetClassNameW, GetCursorPos, GetForegroundWindow, GetWindowRect, IsWindowVisible, SetForegroundWindow, ShowWindowAsync, WindowFromPoint, GA_ROOT, SW_HIDE, SW_SHOWNA};

    use super::keep_away;

    static ON: AtomicBool = AtomicBool::new(false);
    static STOP: AtomicBool = AtomicBool::new(false);
    static THREAD: Once = Once::new();
    /// Taskbars hidden by NEXUS.
    static HIDDEN: Mutex<Vec<isize>> = Mutex::new(Vec::new());
    /// A file that is there while a taskbar may be hidden, so that the next start can put it right.
    static MARK: OnceLock<PathBuf> = OnceLock::new();
    /// Asked for with the button: until when, in ms since START.
    static WANTED: AtomicU64 = AtomicU64::new(0);
    static START: OnceLock<Instant> = OnceLock::new();

    fn now() -> u64 {
        START.get_or_init(Instant::now).elapsed().as_millis() as u64
    }
    fn hidden() -> MutexGuard<'static, Vec<isize>> {
        HIDDEN.lock().unwrap_or_else(|e| e.into_inner())
    }
    fn hwnd(h: isize) -> HWND {
        HWND(h as *mut std::ffi::c_void)
    }

    fn bars() -> Vec<isize> {
        let mut out = Vec::new();
        for class in [w!("Shell_TrayWnd"), w!("Shell_SecondaryTrayWnd")] {
            let mut last = HWND::default();
            while let Ok(h) = unsafe { FindWindowExW(None, last, class, PCWSTR::null()) } {
                if h.is_invalid() || out.len() > 16 {
                    break;
                }
                out.push(h.0 as isize);
                last = h;
            }
        }
        out
    }

    /// Whether the taskbar hides itself, and the edge it is on.
    fn state() -> (bool, u32) {
        let mut d = APPBARDATA { cbSize: std::mem::size_of::<APPBARDATA>() as u32, ..Default::default() };
        let auto = unsafe { SHAppBarMessage(ABM_GETSTATE, &mut d) } as u32 & ABS_AUTOHIDE != 0;
        let found = unsafe { SHAppBarMessage(ABM_GETTASKBARPOS, &mut d) } != 0;
        (auto, if found { d.uEdge } else { 3 })
    }

    /// The screen a taskbar belongs to. Slid away it lies mostly outside that screen, perhaps on the next one:
    /// its inner edge is always on its own.
    fn screen_of(bar: isize, edge: u32) -> Option<isize> {
        let mut r = RECT::default();
        unsafe { GetWindowRect(hwnd(bar), &mut r) }.ok()?;
        let (x, y) = ((r.left + r.right) / 2, (r.top + r.bottom) / 2);
        let p = match edge {
            ABE_TOP => POINT { x, y: r.bottom - 1 },
            ABE_LEFT => POINT { x: r.right - 1, y },
            ABE_RIGHT => POINT { x: r.left, y },
            _ => POINT { x, y: r.top },
        };
        Some(unsafe { MonitorFromPoint(p, MONITOR_DEFAULTTONEAREST) }.0 as isize)
    }

    fn class_of(h: HWND) -> String {
        let mut buf = [0u16; 128];
        let n = unsafe { GetClassNameW(h, &mut buf) }.max(0) as usize;
        String::from_utf16_lossy(&buf[..n])
    }
    /// The taskbar, the Start menu or search has the keyboard.
    fn in_use() -> bool {
        WANTED.load(SeqCst) > now() || ["Shell_TrayWnd", "Shell_SecondaryTrayWnd", "Windows.UI.Core.CoreWindow"].contains(&class_of(unsafe { GetForegroundWindow() }).as_str())
    }

    fn show(bar: isize) {
        hidden().retain(|b| *b != bar);
        let _ = unsafe { ShowWindowAsync(hwnd(bar), SW_SHOWNA) };
    }

    pub fn restore() {
        STOP.store(true, SeqCst);
        let all = std::mem::take(&mut *hidden());
        for b in all {
            let _ = unsafe { ShowWindowAsync(hwnd(b), SW_SHOWNA) };
        }
        if let Some(m) = MARK.get() {
            let _ = std::fs::remove_file(m);
        }
    }

    pub fn set(app: &tauri::AppHandle, on: bool) {
        ON.store(on, SeqCst);
        THREAD.call_once(|| {
            if let Ok(dir) = app.path().app_local_data_dir() {
                let _ = std::fs::create_dir_all(&dir);
                let mark = dir.join("taskbar-hidden");
                if mark.exists() {
                    bars().into_iter().filter(|b| !unsafe { IsWindowVisible(hwnd(*b)) }.as_bool()).for_each(show);
                    let _ = std::fs::remove_file(&mark);
                }
                let _ = MARK.set(mark);
            }
            std::thread::spawn(run);
        });
    }

    fn run() {
        let mut remote: Vec<isize> = Vec::new();
        let (mut auto, mut edge) = (false, 3);
        let mut looked: Option<Instant> = None;
        loop {
            if STOP.load(SeqCst) {
                return;
            }
            let on = ON.load(SeqCst);
            if looked.is_none_or(|t| t.elapsed() > Duration::from_secs(1)) {
                looked = Some(Instant::now());
                remote = if on { crate::screens::remote_windows() } else { Vec::new() };
                if !remote.is_empty() {
                    (auto, edge) = state();
                }
            }
            if remote.is_empty() && hidden().is_empty() {
                std::thread::sleep(Duration::from_millis(500));
                continue;
            }
            step(on, auto, edge, &remote);
            std::thread::sleep(Duration::from_millis(30));
        }
    }

    fn step(on: bool, auto: bool, edge: u32, remote: &[isize]) {
        let mut at = POINT::default();
        // no answer on the lock screen: then everything is as Windows has it
        let known = unsafe { GetCursorPos(&mut at) }.is_ok();
        let here = unsafe { MonitorFromPoint(at, MONITOR_DEFAULTTONEAREST) }.0 as isize;
        let under = unsafe { GetAncestor(WindowFromPoint(at), GA_ROOT) }.0 as isize;
        let over = known && (remote.contains(&under) || crate::screens::is_tab_bar(under));
        let used = in_use();
        for bar in bars() {
            let away = keep_away(on, auto, screen_of(bar, edge) == Some(here), over, used);
            let visible = unsafe { IsWindowVisible(hwnd(bar)) }.as_bool();
            if away && visible {
                if let Some(m) = MARK.get().filter(|m| !m.exists()) {
                    let _ = std::fs::write(m, "");
                }
                let mut all = hidden();
                // restore() may have run since this step began
                if STOP.load(SeqCst) {
                    return;
                }
                if !all.contains(&bar) {
                    all.push(bar);
                }
                let _ = unsafe { ShowWindowAsync(hwnd(bar), SW_HIDE) };
            } else if !away && hidden().contains(&bar) {
                show(bar);
            }
        }
    }

    pub fn show_for(window: &tauri::WebviewWindow) {
        WANTED.store(now() + 2_500, SeqCst);
        let Ok(me) = window.hwnd() else { return };
        let mut r = RECT::default();
        let _ = unsafe { GetWindowRect(hwnd(me.0 as isize), &mut r) };
        let here = unsafe { MonitorFromPoint(POINT { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }, MONITOR_DEFAULTTONEAREST) }.0 as isize;
        let (_, edge) = state();
        let all = bars();
        // a screen without a taskbar: the main one's
        if let Some(bar) = all.iter().copied().find(|b| screen_of(*b, edge) == Some(here)).or(all.first().copied()) {
            show(bar);
            std::thread::spawn(move || {
                // given the keyboard, a taskbar that hides itself comes up and stays until something else is clicked
                std::thread::sleep(Duration::from_millis(80));
                let _ = unsafe { SetForegroundWindow(hwnd(bar)) };
            });
        }
    }
}

#[cfg(test)]
mod tests {
    use super::keep_away;

    #[test]
    fn only_over_a_remote_window_and_only_a_taskbar_that_hides_itself() {
        assert!(keep_away(true, true, true, true, false));
        // over Chrome, on the other screen, with the Start menu open, always visible, switched off
        assert!(!keep_away(true, true, true, false, false));
        assert!(!keep_away(true, true, false, true, false));
        assert!(!keep_away(true, true, true, true, true));
        assert!(!keep_away(true, false, true, true, false));
        assert!(!keep_away(false, true, true, true, false));
    }
}
