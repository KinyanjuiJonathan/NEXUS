//! Screens (1.1.75): opens programs, RustDesk connections and web pages, and puts each window in its
//! place on a monitor. Which windows, and where, is kept in the settings (src/lib/screens.ts).
//! NEXUS never handles the passwords of what it opens: RustDesk asks for its own.

use serde::{Deserialize, Serialize};

use crate::state::CmdResult;

/// A share of a monitor's free area, 0 to 1.
#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
pub struct Zone {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

#[derive(Clone, Debug, Deserialize)]
#[cfg_attr(not(windows), allow(dead_code))]
pub struct Item {
    pub id: String,
    /// app, rustdesk or site
    pub kind: String,
    pub program: String,
    pub args: Vec<String>,
    /// The RustDesk ID or the web address.
    pub target: String,
    pub monitor: String,
    pub zone: Zone,
}

#[derive(Clone, Debug, Serialize)]
pub struct Monitor {
    pub name: String,
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
    pub primary: bool,
}

#[derive(Clone, Debug, Serialize)]
pub struct OpenWindow {
    pub title: String,
    pub program: String,
    pub monitor: String,
    pub zone: Zone,
}

#[derive(Clone, Debug, Serialize)]
pub struct Opened {
    pub status: &'static str,
    pub note: Option<String>,
}

/// x, y, width and height in pixels of a zone of a monitor.
#[cfg_attr(not(windows), allow(dead_code))]
fn place_of(m: &Monitor, z: Zone) -> (i32, i32, i32, i32) {
    let at = |from: i32, size: i32, share: f64| from + (f64::from(size) * share.clamp(0.0, 1.0)).round() as i32;
    let (x, y) = (at(m.x, m.w, z.x), at(m.y, m.h, z.y));
    // measured from the far edge, so neighbours meet without a gap
    (x, y, (at(m.x, m.w, z.x + z.w) - x).max(120), (at(m.y, m.h, z.y + z.h) - y).max(90))
}

/// The same the other way round.
#[cfg_attr(not(windows), allow(dead_code))]
fn zone_of(m: &Monitor, (x, y, w, h): (i32, i32, i32, i32)) -> Zone {
    let share = |v: i32, size: i32| (f64::from(v) / f64::from(size.max(1))).clamp(0.0, 1.0);
    let (zx, zy) = (share(x - m.x, m.w), share(y - m.y, m.h));
    Zone { x: zx, y: zy, w: share(w, m.w).min(1.0 - zx), h: share(h, m.h).min(1.0 - zy) }
}

/// Only what RustDesk uses in an ID, and nothing that reads as an option.
#[cfg_attr(not(windows), allow(dead_code))]
fn rustdesk_id(s: &str) -> Option<&str> {
    (s.len() >= 3 && s.len() <= 80 && !s.starts_with('-') && s.chars().all(|c| c.is_ascii_alphanumeric() || "_.@:-".contains(c))).then_some(s)
}

#[cfg_attr(not(windows), allow(dead_code))]
fn web_address(s: &str) -> Option<&str> {
    let low = s.to_ascii_lowercase();
    ((low.starts_with("https://") || low.starts_with("http://")) && !s.chars().any(|c| c.is_whitespace() || c.is_control() || c == '"')).then_some(s)
}

#[cfg(not(windows))]
const ELSEWHERE: &str = "Opening windows works on Windows only.";

#[tauri::command]
pub async fn screens_monitors() -> CmdResult<Vec<Monitor>> {
    #[cfg(windows)]
    return Ok(win::monitors());
    #[cfg(not(windows))]
    Err(ELSEWHERE.into())
}

/// The windows that are open now, to add them to a layout.
#[tauri::command]
pub async fn screens_windows() -> CmdResult<Vec<OpenWindow>> {
    #[cfg(windows)]
    return tauri::async_runtime::spawn_blocking(win::open_windows).await.map_err(|e| e.to_string());
    #[cfg(not(windows))]
    Err(ELSEWHERE.into())
}

#[tauri::command]
pub async fn screens_open_now(items: Vec<Item>) -> CmdResult<Vec<String>> {
    #[cfg(windows)]
    return tauri::async_runtime::spawn_blocking(move || win::open_now(&items)).await.map_err(|e| e.to_string());
    #[cfg(not(windows))]
    {
        let _ = items;
        Err(ELSEWHERE.into())
    }
}

/// Open one item, or bring its window back to its place when it is open already.
#[tauri::command]
pub async fn screens_open(item: Item) -> CmdResult<Opened> {
    #[cfg(windows)]
    return tauri::async_runtime::spawn_blocking(move || win::open(&item)).await.map_err(|e| e.to_string());
    #[cfg(not(windows))]
    {
        let _ = item;
        Err(ELSEWHERE.into())
    }
}

/// Close these windows the way their own X does (a program can still ask to save), or minimise them.
#[tauri::command]
pub async fn screens_put_away(items: Vec<Item>, minimize: bool) -> CmdResult<usize> {
    #[cfg(windows)]
    return tauri::async_runtime::spawn_blocking(move || win::put_away(&items, minimize)).await.map_err(|e| e.to_string());
    #[cfg(not(windows))]
    {
        let _ = (items, minimize);
        Err(ELSEWHERE.into())
    }
}

#[cfg(windows)]
mod win {
    use std::collections::HashMap;
    use std::ffi::c_void;
    use std::path::{Path, PathBuf};
    use std::process::Command;
    use std::sync::{LazyLock, Mutex, MutexGuard};
    use std::time::{Duration, Instant};

    use windows::core::{w, PCWSTR, PWSTR};
    use windows::Win32::Foundation::{CloseHandle, BOOL, HWND, LPARAM, RECT, TRUE, WPARAM};
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS};
    use windows::Win32::Graphics::Gdi::{EnumDisplayMonitors, GetMonitorInfoW, MonitorFromWindow, HDC, HMONITOR, MONITORINFO, MONITORINFOEXW, MONITOR_DEFAULTTONEAREST};
    use windows::Win32::System::Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION};
    use windows::Win32::UI::Shell::{AssocQueryStringW, ASSOCF_IS_PROTOCOL, ASSOCSTR_EXECUTABLE};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindow, GetWindowLongW, GetWindowRect, GetWindowTextW, GetWindowThreadProcessId, IsIconic, IsWindow, IsWindowVisible, IsZoomed, PostMessageW, SetWindowPos, ShowWindowAsync, GWL_EXSTYLE,
        GW_OWNER, HWND_TOP, SWP_ASYNCWINDOWPOS, SW_MAXIMIZE, SW_MINIMIZE, SW_RESTORE, WM_CLOSE, WS_EX_TOOLWINDOW,
    };

    use super::{place_of, rustdesk_id, web_address, zone_of, Item, Monitor, OpenWindow, Opened};

    /// The window NEXUS opened for an item, with its process: Windows uses window numbers again.
    static OURS: LazyLock<Mutex<HashMap<String, (isize, u32)>>> = LazyLock::new(Default::default);
    /// One at a time, so that a new window is never taken for another item's.
    static OPENING: Mutex<()> = Mutex::new(());

    fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
        m.lock().unwrap_or_else(|e| e.into_inner())
    }
    fn hwnd(h: isize) -> HWND {
        HWND(h as *mut c_void)
    }
    fn wait(ms: u64) {
        std::thread::sleep(Duration::from_millis(ms));
    }
    fn wide(s: &[u16]) -> String {
        String::from_utf16_lossy(&s[..s.iter().position(|c| *c == 0).unwrap_or(s.len())])
    }

    // ------------------------------------------------------------ monitors

    fn monitor(m: HMONITOR) -> Option<Monitor> {
        let mut info = MONITORINFOEXW::default();
        info.monitorInfo.cbSize = std::mem::size_of::<MONITORINFOEXW>() as u32;
        if !unsafe { GetMonitorInfoW(m, std::ptr::from_mut(&mut info).cast::<MONITORINFO>()) }.as_bool() {
            return None;
        }
        let r = info.monitorInfo.rcWork;
        Some(Monitor { name: wide(&info.szDevice), x: r.left, y: r.top, w: r.right - r.left, h: r.bottom - r.top, primary: info.monitorInfo.dwFlags & 1 != 0 })
    }

    unsafe extern "system" fn add_monitor(m: HMONITOR, _: HDC, _: *mut RECT, list: LPARAM) -> BOOL {
        let list = &mut *(list.0 as *mut Vec<HMONITOR>);
        list.push(m);
        TRUE
    }

    pub fn monitors() -> Vec<Monitor> {
        let mut found: Vec<HMONITOR> = Vec::new();
        let _ = unsafe { EnumDisplayMonitors(HDC::default(), None, Some(add_monitor), LPARAM(std::ptr::from_mut(&mut found) as isize)) };
        let mut out: Vec<Monitor> = found.into_iter().filter_map(monitor).collect();
        out.sort_by_key(|m| (m.x, m.y));
        out
    }

    // ------------------------------------------------------------ windows

    #[derive(Clone)]
    struct Win {
        h: isize,
        pid: u32,
        title: String,
        program: String,
    }

    fn program_of(pid: u32) -> Option<String> {
        unsafe {
            let p = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
            let mut buf = [0u16; 1024];
            let mut len = buf.len() as u32;
            let ok = QueryFullProcessImageNameW(p, PROCESS_NAME_WIN32, PWSTR(buf.as_mut_ptr()), &mut len).is_ok();
            let _ = CloseHandle(p);
            ok.then(|| String::from_utf16_lossy(&buf[..len as usize]))
        }
    }
    fn file_name(path: &str) -> String {
        path.rsplit(['\\', '/']).next().unwrap_or(path).to_lowercase()
    }
    fn pid_of(h: isize) -> u32 {
        let mut pid = 0u32;
        unsafe { GetWindowThreadProcessId(hwnd(h), Some(&mut pid)) };
        pid
    }
    fn rect(h: isize) -> Option<RECT> {
        let mut r = RECT::default();
        unsafe { GetWindowRect(hwnd(h), &mut r) }.ok().map(|()| r)
    }
    /// What can be seen of a window: without the invisible border it is dragged by.
    fn seen(h: isize) -> Option<RECT> {
        let mut r = RECT::default();
        unsafe { DwmGetWindowAttribute(hwnd(h), DWMWA_EXTENDED_FRAME_BOUNDS, std::ptr::from_mut(&mut r).cast::<c_void>(), std::mem::size_of::<RECT>() as u32) }.ok().map(|()| r).or_else(|| rect(h))
    }

    unsafe extern "system" fn add_window(h: HWND, list: LPARAM) -> BOOL {
        let list = &mut *(list.0 as *mut Vec<isize>);
        list.push(h.0 as isize);
        TRUE
    }

    /// The windows a person would call windows: seen, with a title, not a tool or a dialog of another, not NEXUS.
    fn windows() -> Vec<Win> {
        let mut all: Vec<isize> = Vec::new();
        let _ = unsafe { EnumWindows(Some(add_window), LPARAM(std::ptr::from_mut(&mut all) as isize)) };
        let me = std::process::id();
        all.into_iter()
            .filter_map(|h| unsafe {
                let w = hwnd(h);
                if !IsWindowVisible(w).as_bool() || GetWindowLongW(w, GWL_EXSTYLE) as u32 & WS_EX_TOOLWINDOW.0 != 0 || GetWindow(w, GW_OWNER).is_ok_and(|o| !o.is_invalid()) {
                    return None;
                }
                let mut cloaked = 0u32;
                let _ = DwmGetWindowAttribute(w, DWMWA_CLOAKED, std::ptr::from_mut(&mut cloaked).cast::<c_void>(), 4);
                let pid = pid_of(h);
                if cloaked != 0 || pid == me {
                    return None;
                }
                let mut text = [0u16; 512];
                let n = GetWindowTextW(w, &mut text);
                if n <= 0 {
                    return None;
                }
                let r = rect(h)?;
                if !IsIconic(w).as_bool() && (r.right - r.left < 200 || r.bottom - r.top < 120) {
                    return None;
                }
                Some(Win { h, pid, title: String::from_utf16_lossy(&text[..n as usize]), program: program_of(pid)? })
            })
            .collect()
    }

    pub fn open_windows() -> Vec<OpenWindow> {
        windows()
            .into_iter()
            // these two are Windows' own frames around other programs
            .filter(|w| !["explorer.exe", "applicationframehost.exe", "textinputhost.exe"].contains(&file_name(&w.program).as_str()))
            .filter_map(|w| {
                let m = monitor(unsafe { MonitorFromWindow(hwnd(w.h), MONITOR_DEFAULTTONEAREST) })?;
                let whole = unsafe { IsZoomed(hwnd(w.h)).as_bool() || IsIconic(hwnd(w.h)).as_bool() };
                let r = seen(w.h)?;
                let zone = if whole { super::Zone { x: 0.0, y: 0.0, w: 1.0, h: 1.0 } } else { zone_of(&m, (r.left, r.top, r.right - r.left, r.bottom - r.top)) };
                Some(OpenWindow { title: w.title, program: w.program, monitor: m.name, zone })
            })
            .collect()
    }

    /// The item's own window, if it is still open.
    fn own(item: &Item, all: &[Win]) -> Option<isize> {
        let known = lock(&OURS).get(&item.id).copied();
        if let Some((h, pid)) = known {
            if unsafe { IsWindow(hwnd(h)) }.as_bool() && pid_of(h) == pid {
                return Some(h);
            }
            lock(&OURS).remove(&item.id);
        }
        // a connection opened by hand, or before NEXUS was started again
        if item.kind != "rustdesk" {
            return None;
        }
        all.iter().find(|w| is_connection(w, &item.target)).map(|w| w.h)
    }
    fn is_connection(w: &Win, id: &str) -> bool {
        file_name(&w.program).starts_with("rustdesk") && !id.is_empty() && w.title.replace(' ', "").contains(id)
    }

    pub fn open_now(items: &[Item]) -> Vec<String> {
        let all = windows();
        items.iter().filter(|i| own(i, &all).is_some()).map(|i| i.id.clone()).collect()
    }

    pub fn put_away(items: &[Item], minimize: bool) -> usize {
        let all = windows();
        items
            .iter()
            .filter_map(|i| own(i, &all))
            .filter(|h| unsafe {
                if minimize {
                    ShowWindowAsync(hwnd(*h), SW_MINIMIZE).as_bool()
                } else {
                    PostMessageW(hwnd(*h), WM_CLOSE, WPARAM(0), LPARAM(0)).is_ok()
                }
            })
            .count()
    }

    // ------------------------------------------------------------ opening

    fn rustdesk(all: &[Win]) -> Option<PathBuf> {
        if let Some(w) = all.iter().find(|w| file_name(&w.program) == "rustdesk.exe") {
            return Some(w.program.clone().into());
        }
        let under = |var: &str, rest: &str| std::env::var_os(var).map(|d| Path::new(&d).join(rest));
        [under("ProgramFiles", r"RustDesk\rustdesk.exe"), under("ProgramFiles(x86)", r"RustDesk\rustdesk.exe"), under("LOCALAPPDATA", r"rustdesk\rustdesk.exe")].into_iter().flatten().find(|p| p.is_file())
    }

    fn browser() -> Option<PathBuf> {
        let mut buf = [0u16; 1024];
        let mut len = buf.len() as u32;
        let done = unsafe { AssocQueryStringW(ASSOCF_IS_PROTOCOL, ASSOCSTR_EXECUTABLE, w!("https"), PCWSTR::null(), PWSTR(buf.as_mut_ptr()), &mut len) };
        done.is_ok().then(|| PathBuf::from(wide(&buf))).filter(|p| p.is_file())
    }

    fn command(item: &Item, all: &[Win]) -> Result<(PathBuf, Vec<String>), String> {
        match item.kind.as_str() {
            "rustdesk" => {
                let id = rustdesk_id(&item.target).ok_or("This is not a RustDesk ID.")?;
                let exe = rustdesk(all).ok_or("RustDesk was not found on this computer. Install it, or open it once and try again.")?;
                Ok((exe, vec!["--connect".into(), id.into()]))
            }
            "site" => {
                let url = web_address(&item.target).ok_or("This is not a web address.")?;
                let exe = browser().ok_or("Windows did not say which browser to use. Choose a default browser in Windows' settings.")?;
                Ok((exe, vec!["--new-window".into(), url.into()]))
            }
            _ => {
                let exe = PathBuf::from(&item.program);
                if !exe.is_absolute() || !exe.extension().is_some_and(|e| e.eq_ignore_ascii_case("exe")) {
                    return Err("The program has to be the full path of an .exe file.".into());
                }
                if !exe.is_file() {
                    return Err("The program is no longer there; it may have been updated. Pick it again from the open windows.".into());
                }
                Ok((exe, item.args.clone()))
            }
        }
    }

    fn failed(note: impl Into<String>) -> Opened {
        Opened { status: "failed", note: Some(note.into()) }
    }

    pub fn open(item: &Item) -> Opened {
        let _one = lock(&OPENING);
        let before = windows();
        if let Some(h) = own(item, &before) {
            return settle(item, h, "moved");
        }
        let (exe, args) = match command(item, &before) {
            Ok(c) => c,
            Err(e) => return failed(e),
        };
        let mut cmd = Command::new(&exe);
        cmd.args(&args);
        if let Some(dir) = exe.parent() {
            cmd.current_dir(dir);
        }
        if let Err(e) = cmd.spawn() {
            return failed(match e.raw_os_error() {
                Some(740) => "This program has to run as administrator, so NEXUS cannot open it.".to_string(),
                Some(5) => "Windows does not let other programs start this one. Open it yourself.".to_string(),
                _ => format!("It could not be started: {e}"),
            });
        }
        match new_window(item, &exe, &before) {
            Some(h) => settle(item, h, "opened"),
            None if item.kind == "rustdesk" => failed("No window of its own appeared. In RustDesk turn off Settings, General, Other, Open connection in new tab, and check the ID."),
            None => failed("It was started, but no window appeared in time."),
        }
    }

    /// The window the program opened. Programs that keep to one window give the one they have.
    fn new_window(item: &Item, exe: &Path, before: &[Win]) -> Option<isize> {
        let name = file_name(&exe.to_string_lossy());
        let started = Instant::now();
        let limit = Duration::from_secs(20);
        while started.elapsed() < limit {
            wait(250);
            let taken: Vec<isize> = lock(&OURS).iter().filter(|(id, _)| **id != item.id).map(|(_, (h, _))| *h).collect();
            let all = windows();
            let mine: Vec<&Win> = all.iter().filter(|w| file_name(&w.program) == name && !taken.contains(&w.h)).collect();
            let fresh = |w: &&&Win| !before.iter().any(|b| b.h == w.h);
            let found = if item.kind == "rustdesk" {
                // the ID in the title says it for certain; RustDesk's own main window is never it
                mine.iter().find(|w| is_connection(w, &item.target)).or_else(|| mine.iter().filter(fresh).find(|w| started.elapsed() > Duration::from_secs(5) && !w.title.trim().eq_ignore_ascii_case("rustdesk")))
            } else {
                mine.iter().find(fresh).or_else(|| if started.elapsed() > Duration::from_secs(8) { mine.first() } else { None })
            };
            if let Some(h) = found.map(|w| w.h) {
                // a splash screen goes away again: only a window that stays is the one
                wait(700);
                if unsafe { IsWindow(hwnd(h)).as_bool() && IsWindowVisible(hwnd(h)).as_bool() } {
                    return Some(h);
                }
            }
        }
        None
    }

    fn settle(item: &Item, h: isize, status: &'static str) -> Opened {
        lock(&OURS).insert(item.id.clone(), (h, pid_of(h)));
        let all = monitors();
        let chosen = all.iter().find(|m| m.name == item.monitor);
        let Some(m) = chosen.or_else(|| all.iter().find(|m| m.primary)).or(all.first()) else {
            return failed("No monitor was found.");
        };
        if let Err(e) = put(h, m, item.zone) {
            return failed(if e.code().0 as u32 == 0x8007_0005 { "It is open, but it runs as administrator, and Windows does not let NEXUS move it.".to_string() } else { format!("It is open, but it could not be moved: {}", e.message()) });
        }
        Opened { status, note: chosen.is_none().then(|| "Its monitor is not connected, so it is on the main one.".to_string()) }
    }

    fn put(h: isize, m: &Monitor, zone: super::Zone) -> windows::core::Result<()> {
        let w = hwnd(h);
        let (x, y, cx, cy) = place_of(m, zone);
        let whole = zone.x < 0.01 && zone.y < 0.01 && zone.w > 0.99 && zone.h > 0.99;
        unsafe {
            if IsIconic(w).as_bool() || IsZoomed(w).as_bool() {
                let _ = ShowWindowAsync(w, SW_RESTORE);
                wait(200);
            }
            // twice: on a monitor with another scale the window resizes itself after the first,
            // and many programs go back to where they last were just after they open
            for again in [false, true] {
                let (mut l, mut t, mut r, mut b) = (0, 0, 0, 0);
                if again {
                    if let (Some(o), Some(s)) = (rect(h), seen(h)) {
                        (l, t, r, b) = (s.left - o.left, s.top - o.top, o.right - s.right, o.bottom - s.bottom);
                    }
                }
                SetWindowPos(w, HWND_TOP, x - l, y - t, cx + l + r, cy + t + b, SWP_ASYNCWINDOWPOS)?;
                wait(if again { 60 } else { 350 });
            }
            if whole {
                let _ = ShowWindowAsync(w, SW_MAXIMIZE);
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn screen() -> Monitor {
        Monitor { name: "B".into(), x: -1920, y: 40, w: 1920, h: 1040, primary: false }
    }

    #[test]
    fn zones_become_pixels_and_back() {
        let half = Zone { x: 0.5, y: 0.0, w: 0.5, h: 1.0 };
        assert_eq!(place_of(&screen(), half), (-960, 40, 960, 1040));
        let z = zone_of(&screen(), (-960, 40, 960, 1040));
        assert!((z.x - 0.5).abs() < 1e-9 && (z.w - 0.5).abs() < 1e-9 && z.y == 0.0 && z.h == 1.0);
        // thirds meet without a gap
        let third = |i: f64| place_of(&screen(), Zone { x: i / 3.0, y: 0.0, w: 1.0 / 3.0, h: 1.0 });
        assert_eq!(third(0.0).0 + third(0.0).2, third(1.0).0);
        assert_eq!(third(2.0).0 + third(2.0).2, 0);
    }

    #[test]
    fn only_ids_and_addresses_go_through() {
        assert!(rustdesk_id("123456789").is_some() && rustdesk_id("work-pc@server.net:21116").is_some());
        assert!(rustdesk_id("--password").is_none() && rustdesk_id("12 34").is_none() && rustdesk_id("1").is_none());
        assert!(web_address("https://mail.google.com/mail/u/0/#inbox").is_some());
        assert!(web_address("file:///C:/x").is_none() && web_address("https://a b").is_none() && web_address("--app=https://x").is_none());
    }
}
