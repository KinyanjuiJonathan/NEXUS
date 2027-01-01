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
    /// Windows with the same group share one place, as tabs under a bar. Empty: a window by itself.
    #[serde(default)]
    pub group: String,
    /// Its name on that bar.
    #[serde(default)]
    pub label: String,
}

#[derive(Clone, Debug, Serialize)]
pub struct Monitor {
    pub name: String,
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
    pub primary: bool,
    /// 1.0 at 100 %, 1.5 at 150 %.
    pub scale: f64,
}

/// How high the bar above windows that share a place is, before the monitor's scale.
#[cfg_attr(not(windows), allow(dead_code))]
const BAR: f64 = 34.0;
/// RustDesk's own bar, and what stays free at its right: +, minimise, maximise, close (27 each, after a
/// margin of 10) and a little to drag the window by. From its source, tabbar_widget.dart.
#[cfg_attr(not(windows), allow(dead_code))]
const RD_BAR: f64 = 28.0;
#[cfg_attr(not(windows), allow(dead_code))]
const RD_FREE: f64 = 10.0 + 4.0 * 27.0 + 36.0;

/// Where the tabs go on the bar of a RustDesk window that is seen at (x, y) and is `w` wide.
#[cfg_attr(not(windows), allow(dead_code))]
fn on_its_bar(x: i32, y: i32, w: i32, scale: f64) -> (i32, i32, i32, i32) {
    (x, y, (w - (RD_FREE * scale).round() as i32).max((80.0 * scale) as i32), (RD_BAR * scale).round() as i32)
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

// ---------------------------------------------------------------- RustDesk's computers

/// A computer RustDesk knows, by the name its windows carry.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Computer {
    pub id: String,
    pub name: String,
}

#[derive(Clone, Debug, Default, Serialize)]
pub struct RustDesk {
    /// Where its program is, if it was found.
    pub program: Option<String>,
    /// Whether it opens connections as tabs of one window (its own default). Then none gets a window of its own.
    pub tabs: bool,
    /// Last used first.
    pub computers: Vec<Computer>,
}

/// What is read of the file RustDesk keeps for each computer. Everything else in it, the password too, is skipped.
#[derive(Default, Deserialize)]
struct Peer {
    #[serde(default)]
    info: PeerInfo,
    #[serde(default)]
    options: PeerOptions,
}
#[derive(Default, Deserialize)]
struct PeerInfo {
    #[serde(default)]
    hostname: String,
}
#[derive(Default, Deserialize)]
struct PeerOptions {
    #[serde(default)]
    alias: String,
}

/// The name RustDesk puts on a connection's tab and window: the alias or the ID, with the computer's own name.
fn peer_name(id: &str, alias: &str, hostname: &str) -> String {
    let label = if alias.is_empty() { id } else { alias };
    if hostname.is_empty() || label.to_lowercase().contains(&hostname.to_lowercase()) {
        label.into()
    } else {
        format!("{label}@{hostname}")
    }
}

fn computers_in(config: &std::path::Path) -> Vec<Computer> {
    let Ok(dir) = std::fs::read_dir(config.join("peers")) else { return Vec::new() };
    let mut found: Vec<(std::time::SystemTime, Computer)> = dir
        .flatten()
        .filter_map(|f| {
            let path = f.path();
            let id = path.file_stem()?.to_str()?.to_string();
            if path.extension()?.to_str()? != "toml" || rustdesk_id(&id).is_none() || id.starts_with("base64_") {
                return None;
            }
            let peer: Peer = toml::from_str(&std::fs::read_to_string(&path).ok()?).unwrap_or_default();
            let used = f.metadata().and_then(|m| m.modified()).unwrap_or(std::time::UNIX_EPOCH);
            Some((used, Computer { name: peer_name(&id, peer.options.alias.trim(), peer.info.hostname.trim()), id }))
        })
        .collect();
    found.sort_by_key(|f| std::cmp::Reverse(f.0));
    found.into_iter().map(|(_, c)| c).collect()
}

/// RustDesk's "Open connection in new tab" is on unless it was turned off.
fn opens_tabs(config: &std::path::Path) -> bool {
    #[derive(Default, Deserialize)]
    struct Local {
        #[serde(default)]
        options: std::collections::HashMap<String, toml::Value>,
    }
    let local: Local = std::fs::read_to_string(config.join("RustDesk_local.toml")).ok().and_then(|s| toml::from_str(&s).ok()).unwrap_or_default();
    local.options.get("enable-open-new-connections-in-tabs").and_then(|v| v.as_str()) != Some("N")
}

/// A window's title without what RustDesk adds to the connection's name.
#[cfg_attr(not(windows), allow(dead_code))]
fn title_name(title: &str) -> &str {
    title.split(" - Remote Desktop").next().unwrap_or(title).trim()
}

fn rustdesk_config() -> Option<std::path::PathBuf> {
    std::env::var_os("APPDATA").map(|d| std::path::Path::new(&d).join("RustDesk").join("config"))
}

/// The computers RustDesk knows on this PC, so that nobody has to type an ID.
#[tauri::command]
pub async fn screens_computers() -> CmdResult<RustDesk> {
    tauri::async_runtime::spawn_blocking(|| {
        let config = rustdesk_config();
        RustDesk {
            #[cfg(windows)]
            program: win::rustdesk_program(),
            #[cfg(not(windows))]
            program: None,
            tabs: config.as_deref().is_some_and(opens_tabs),
            computers: config.as_deref().map(computers_in).unwrap_or_default(),
        }
    })
    .await
    .map_err(|e| e.to_string())
}

// ---------------------------------------------------------------- the bar above windows that share a place

#[cfg_attr(not(windows), allow(dead_code))]
pub const BAR_PREFIX: &str = "tabs-";
/// Sent to a bar when its tabs changed (payload: `Vec<Tab>`).
#[cfg_attr(not(windows), allow(dead_code))]
const TABS_EVENT: &str = "nexus://tabs";

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Tab {
    pub id: String,
    pub label: String,
    pub open: bool,
    pub front: bool,
    /// RustDesk only: "off" when the other computer is offline, "busy" while NEXUS connects again.
    pub state: &'static str,
}

/// Show the bar for windows that share a place, or bring it up to date: tabs for those that are open, and for
/// the `wanted` ones, which are being opened. It goes when the last of them closes.
#[tauri::command]
pub async fn screens_bar(app: tauri::AppHandle, group: String, items: Vec<Item>, wanted: Vec<String>) -> CmdResult<()> {
    if group.is_empty() || group.len() > 64 || !group.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return Err("This is not a group of windows.".into());
    }
    #[cfg(windows)]
    return win::bar(&app, &group, items, &wanted).map_err(|e| e.to_string());
    #[cfg(not(windows))]
    {
        let _ = (app, items, wanted);
        Err(ELSEWHERE.into())
    }
}

#[tauri::command]
pub async fn screens_bar_tabs(window: tauri::WebviewWindow) -> CmdResult<Vec<Tab>> {
    #[cfg(windows)]
    return Ok(win::tabs_of(window.label()));
    #[cfg(not(windows))]
    {
        let _ = window;
        Err(ELSEWHERE.into())
    }
}

/// A tab was pressed: bring its window to the front, opening it first when it is closed.
#[tauri::command]
pub async fn screens_bar_pick(window: tauri::WebviewWindow, id: String) -> CmdResult<Opened> {
    #[cfg(windows)]
    {
        let label = window.label().to_string();
        return tauri::async_runtime::spawn_blocking(move || win::pick(&label, &id)).await.map_err(|e| e.to_string());
    }
    #[cfg(not(windows))]
    {
        let _ = (window, id);
        Err(ELSEWHERE.into())
    }
}

/// Connect again, whether RustDesk has given up or not: a tab's button.
#[tauri::command]
pub async fn screens_bar_again(window: tauri::WebviewWindow, id: String) -> CmdResult<Opened> {
    #[cfg(windows)]
    {
        let Some(item) = win::item_of(window.label(), &id) else { return Err("This tab is no longer in the layout.".into()) };
        return tauri::async_runtime::spawn_blocking(move || win::again(&item)).await.map_err(|e| e.to_string());
    }
    #[cfg(not(windows))]
    {
        let _ = (window, id);
        Err(ELSEWHERE.into())
    }
}

/// The same from the Screens page.
#[tauri::command]
pub async fn screens_again(item: Item) -> CmdResult<Opened> {
    #[cfg(windows)]
    return tauri::async_runtime::spawn_blocking(move || win::again(&item)).await.map_err(|e| e.to_string());
    #[cfg(not(windows))]
    {
        let _ = item;
        Err(ELSEWHERE.into())
    }
}

/// Whether computers that went offline are connected again by themselves.
#[tauri::command]
pub fn screens_auto_reconnect(on: bool) {
    AUTO.store(on, std::sync::atomic::Ordering::Relaxed);
}
static AUTO: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// The ids of the items whose computer is offline.
#[tauri::command]
pub async fn screens_offline(items: Vec<Item>) -> CmdResult<Vec<String>> {
    #[cfg(windows)]
    return tauri::async_runtime::spawn_blocking(move || win::offline(&items)).await.map_err(|e| e.to_string());
    #[cfg(not(windows))]
    {
        let _ = items;
        Ok(Vec::new())
    }
}

/// The X of a tab: close its window.
#[tauri::command]
pub async fn screens_bar_close(window: tauri::WebviewWindow, id: String) -> CmdResult<()> {
    #[cfg(windows)]
    {
        if let Some(item) = win::item_of(window.label(), &id) {
            win::put_away(&[item], false);
        }
        return Ok(());
    }
    #[cfg(not(windows))]
    {
        let _ = (window, id);
        Err(ELSEWHERE.into())
    }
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
pub async fn screens_open(app: tauri::AppHandle, item: Item) -> CmdResult<Opened> {
    #[cfg(windows)]
    return tauri::async_runtime::spawn_blocking(move || win::open(&app, &item)).await.map_err(|e| e.to_string());
    #[cfg(not(windows))]
    {
        let _ = (app, item);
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
pub use win::{is_tab_bar, remote_windows};

#[cfg(windows)]
mod win {
    use std::collections::{HashMap, HashSet};
    use std::ffi::c_void;
    use std::path::{Path, PathBuf};
    use std::process::Command;
    use std::sync::{LazyLock, Mutex, MutexGuard};
    use std::sync::atomic::Ordering::Relaxed;
    use std::time::{Duration, Instant};

    use windows::core::{w, PCWSTR, PWSTR};
    use windows::Win32::Foundation::{CloseHandle, BOOL, HWND, LPARAM, RECT, TRUE, WPARAM};
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS};
    use windows::Win32::Graphics::Gdi::{EnumDisplayMonitors, GetMonitorInfoW, MonitorFromWindow, HDC, HMONITOR, MONITORINFO, MONITORINFOEXW, MONITOR_DEFAULTTONEAREST};
    use windows::Win32::System::Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION};
    use tauri::{Emitter, Manager};
    use windows::Win32::System::SystemInformation::GetTickCount;
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
    use windows::Win32::UI::HiDpi::{GetDpiForMonitor, MDT_EFFECTIVE_DPI};
    use windows::Win32::UI::Shell::{AssocQueryStringW, ASSOCF_IS_PROTOCOL, ASSOCSTR_EXECUTABLE};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetForegroundWindow, GetWindow, GetWindowLongW, GetWindowRect, GetWindowTextW, GetWindowThreadProcessId, IsIconic, IsWindow, IsWindowVisible, IsZoomed, PostMessageW, SetForegroundWindow, SetWindowPos, ShowWindowAsync, GWL_EXSTYLE,
        GW_HWNDPREV, GW_OWNER, HWND_NOTOPMOST, HWND_TOP, HWND_TOPMOST, SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, SW_HIDE, SW_MAXIMIZE, SW_MINIMIZE, SW_RESTORE, SW_SHOWMINNOACTIVE, SW_SHOWNA, WM_CLOSE, WS_EX_TOOLWINDOW,
        WS_EX_TOPMOST,
    };

    use crate::rustdesk_log::{Links, Tail};

    use super::{peer_name, place_of, rustdesk_config, rustdesk_id, title_name, web_address, zone_of, Item, Monitor, OpenWindow, Opened, Peer, Tab, AUTO, on_its_bar, BAR, BAR_PREFIX, TABS_EVENT};

    /// The window NEXUS opened for an item, with its process: Windows uses window numbers again.
    static OURS: LazyLock<Mutex<HashMap<String, (isize, u32)>>> = LazyLock::new(Default::default);
    /// One at a time, so that a new window is never taken for another item's.
    static OPENING: Mutex<()> = Mutex::new(());

    /// What RustDesk's log says about its connections.
    static LINKS: LazyLock<Mutex<(Links, Tail)>> = LazyLock::new(Default::default);
    static START: LazyLock<Instant> = LazyLock::new(Instant::now);
    /// Items being connected again: their tab stays although the window is gone for a moment.
    static AGAIN: LazyLock<Mutex<HashSet<String>>> = LazyLock::new(Default::default);
    /// By item: how often NEXUS tried, and when it may again.
    static TRIES: LazyLock<Mutex<HashMap<String, (usize, u64)>>> = LazyLock::new(Default::default);
    /// RustDesk windows without a bar, to be connected again too.
    static ALONE: LazyLock<Mutex<Vec<Item>>> = LazyLock::new(Default::default);
    /// Minutes between tries. The last one goes on.
    const WAITS: [u64; 4] = [1, 2, 5, 10];

    fn now_ms() -> u64 {
        START.elapsed().as_millis() as u64
    }
    fn read_log() {
        let Some(dir) = rustdesk_config().and_then(|c| c.parent().map(|p| p.join("log"))) else { return };
        let now = now_ms();
        let mut l = lock(&LINKS);
        for line in l.1.new_lines(&dir) {
            l.0.line(&line, now);
        }
    }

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
        let (mut dpi, mut dpi_y) = (96u32, 96u32);
        let _ = unsafe { GetDpiForMonitor(m, MDT_EFFECTIVE_DPI, &mut dpi, &mut dpi_y) };
        Some(Monitor { name: wide(&info.szDevice), x: r.left, y: r.top, w: r.right - r.left, h: r.bottom - r.top, primary: info.monitorInfo.dwFlags & 1 != 0, scale: f64::from(dpi.max(48)) / 96.0 })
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

    /// The window NEXUS opened for an item, if it is still open. Only these get tabs and are connected again:
    /// a computer opened in RustDesk itself stays as RustDesk shows it.
    fn ours(item: &Item) -> Option<isize> {
        let (h, pid) = lock(&OURS).get(&item.id).copied()?;
        // RustDesk hides a window that is closed, and uses it again
        if unsafe { IsWindow(hwnd(h)).as_bool() && IsWindowVisible(hwnd(h)).as_bool() } && pid_of(h) == pid {
            return Some(h);
        }
        lock(&OURS).remove(&item.id);
        None
    }

    /// The same for what was asked for by name, such as Open and Close: then also one opened by hand.
    fn own(item: &Item, all: &[Win]) -> Option<isize> {
        if let Some(h) = ours(item) {
            return Some(h);
        }
        // a connection opened by hand, or before NEXUS was started again
        if item.kind != "rustdesk" {
            return None;
        }
        let name = window_name(&item.target);
        all.iter().find(|w| is_connection(w, &item.target, name.as_deref())).map(|w| w.h)
    }

    /// The name RustDesk's window for this ID carries, read from the file it keeps for that computer.
    fn window_name(id: &str) -> Option<String> {
        let id = rustdesk_id(id).filter(|i| !i.contains(':'))?;
        let text = std::fs::read_to_string(rustdesk_config()?.join("peers").join(format!("{id}.toml"))).ok()?;
        let peer: Peer = toml::from_str(&text).ok()?;
        Some(peer_name(id, peer.options.alias.trim(), peer.info.hostname.trim()))
    }
    fn is_rustdesk(w: &Win) -> bool {
        file_name(&w.program).starts_with("rustdesk")
    }
    /// RustDesk's own window, with the list of computers.
    fn is_rustdesk_main(w: &Win) -> bool {
        is_rustdesk(w) && w.title.trim().eq_ignore_ascii_case("rustdesk")
    }
    fn is_connection(w: &Win, id: &str, name: Option<&str>) -> bool {
        if !is_rustdesk(w) || is_rustdesk_main(w) || id.is_empty() {
            return false;
        }
        let title = title_name(&w.title);
        name.is_some_and(|n| n.eq_ignore_ascii_case(title)) || title.replace(' ', "").split('@').next() == Some(id)
    }

    /// Every window with another computer's screen, whoever opened it.
    pub fn remote_windows() -> Vec<isize> {
        windows().into_iter().filter(|w| is_rustdesk(w) && !is_rustdesk_main(w)).map(|w| w.h).collect()
    }
    /// NEXUS's tabs, which lie on such a window.
    pub fn is_tab_bar(h: isize) -> bool {
        if h == 0 || pid_of(h) != std::process::id() {
            return false;
        }
        let mut text = [0u16; 32];
        let n = unsafe { GetWindowTextW(hwnd(h), &mut text) }.max(0) as usize;
        String::from_utf16_lossy(&text[..n]) == "NEXUS tabs"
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

    pub fn rustdesk_program() -> Option<String> {
        rustdesk(&windows()).map(|p| p.to_string_lossy().into_owned())
    }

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

    pub fn open(app: &tauri::AppHandle, item: &Item) -> Opened {
        let done = open_it(item);
        if item.kind == "rustdesk" {
            watch(app);
        }
        done
    }
    fn open_it(item: &Item) -> Opened {
        let _one = lock(&OPENING);
        let before = windows();
        if let Some(h) = own(item, &before) {
            remember(item);
            return settle(item, h, "moved");
        }
        if item.kind == "rustdesk" {
            // from here on its log is followed
            read_log();
            lock(&LINKS).0.asked(&item.target, now_ms());
            remember(item);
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
            None if item.kind == "rustdesk" => failed("No window of its own appeared. In RustDesk turn off Settings, General, Other, Open connection in new tab, close its window with the tabs, and try again."),
            None => failed("It was started, but no window appeared in time."),
        }
    }

    fn remember(item: &Item) {
        if item.kind == "rustdesk" && item.group.is_empty() {
            let mut alone = lock(&ALONE);
            alone.retain(|i| i.id != item.id);
            alone.push(item.clone());
        }
    }

    pub fn offline(items: &[Item]) -> Vec<String> {
        let l = lock(&LINKS);
        items.iter().filter(|i| i.kind == "rustdesk" && l.0.is_down(&i.target)).map(|i| i.id.clone()).collect()
    }

    /// Close a connection's window and open it again, where it was, behind what it was behind.
    pub fn again(item: &Item) -> Opened {
        if !lock(&AGAIN).insert(item.id.clone()) {
            return failed("It is being connected already.");
        }
        let done = connect_again(item);
        lock(&AGAIN).remove(&item.id);
        done
    }
    fn connect_again(item: &Item) -> Opened {
        let Some(h) = own(item, &windows()) else { return open_it(item) };
        let using = unsafe { GetForegroundWindow() };
        let (place, zoomed, small) = unsafe { (rect(h), IsZoomed(hwnd(h)).as_bool(), IsIconic(hwnd(h)).as_bool()) };
        // the tab that is in front of it, if it is not itself in front
        let beside: Vec<isize> = lock(&BARS).values().find(|b| b.open.contains(&h)).map(|b| b.open.clone()).unwrap_or_default();
        let front = front_of(&beside).filter(|f| *f != h);
        if unsafe { PostMessageW(hwnd(h), WM_CLOSE, WPARAM(0), LPARAM(0)) }.is_err() {
            return failed("Its window could not be closed.");
        }
        let asked = Instant::now();
        while unsafe { IsWindow(hwnd(h)).as_bool() && IsWindowVisible(hwnd(h)).as_bool() } {
            if asked.elapsed() > Duration::from_secs(6) {
                return failed("RustDesk did not close its window. It may be asking something.");
            }
            wait(100);
        }
        wait(400);
        let done = open_it(item);
        if let Some(new) = own(item, &windows()) {
            unsafe {
                if small {
                    let _ = ShowWindowAsync(hwnd(new), SW_SHOWMINNOACTIVE);
                } else if zoomed {
                    let _ = ShowWindowAsync(hwnd(new), SW_MAXIMIZE);
                } else if let Some(r) = place {
                    let _ = SetWindowPos(hwnd(new), HWND_TOP, r.left, r.top, r.right - r.left, r.bottom - r.top, SWP_NOZORDER | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS);
                }
                if let Some(f) = front {
                    let _ = SetWindowPos(hwnd(new), hwnd(f), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS);
                }
                // back to what was being used
                if using.0 as isize != h && IsWindow(using).as_bool() {
                    let _ = SetForegroundWindow(using);
                }
            }
        }
        done
    }

    fn untouched_ms() -> u32 {
        let mut info = LASTINPUTINFO { cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
        if unsafe { GetLastInputInfo(&mut info) }.as_bool() {
            unsafe { GetTickCount() }.wrapping_sub(info.dwTime)
        } else {
            0
        }
    }

    /// Connects again what RustDesk has given up on: one at a time, and only while nobody is typing, because a
    /// new window comes to the front for a moment.
    fn reconnect() {
        read_log();
        let mut items: Vec<Item> = lock(&BARS).values().flat_map(|b| b.items.iter().filter(|i| i.kind == "rustdesk").cloned().collect::<Vec<_>>()).collect();
        {
            let mut alone = lock(&ALONE);
            if OPENING.try_lock().is_ok() && lock(&AGAIN).is_empty() {
                alone.retain(|i| ours(i).is_some());
            }
            items.extend(alone.iter().cloned());
        }
        let now = now_ms();
        let due = {
            let links = lock(&LINKS);
            let mut tries = lock(&TRIES);
            tries.retain(|id, _| items.iter().any(|i| i.id == *id && links.0.is_down(&i.target)) || lock(&AGAIN).contains(id));
            items.into_iter().find(|i| links.0.given_up(&i.target, now) && tries.get(&i.id).is_none_or(|t| t.1 <= now))
        };
        let Some(item) = due else { return };
        if !AUTO.load(Relaxed) || !lock(&AGAIN).is_empty() || ours(&item).is_none() || untouched_ms() < 4_000 {
            return;
        }
        {
            let mut tries = lock(&TRIES);
            let t = tries.entry(item.id.clone()).or_insert((0, 0));
            *t = (t.0 + 1, now + WAITS[t.0.min(WAITS.len() - 1)] * 60_000);
        }
        std::thread::spawn(move || again(&item));
    }

    /// The window the program opened. Programs that keep to one window give the one they have.
    fn new_window(item: &Item, exe: &Path, before: &[Win]) -> Option<isize> {
        let name = file_name(&exe.to_string_lossy());
        let connection = if item.kind == "rustdesk" { window_name(&item.target) } else { None };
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
                mine.iter().find(|w| is_connection(w, &item.target, connection.as_deref())).or_else(|| mine.iter().filter(fresh).find(|w| started.elapsed() > Duration::from_secs(5) && !is_rustdesk_main(w)))
            } else if name.starts_with("rustdesk") {
                mine.iter().find(|w| is_rustdesk_main(w))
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
        // windows that share a place leave room for their bar; on RustDesk's the tabs lie on its own
        let bar = if item.group.is_empty() || item.kind == "rustdesk" { 0 } else { (BAR * m.scale).round() as i32 };
        let mut done = put(h, m, item.zone, bar);
        if done.is_ok() && status == "opened" {
            // some programs, RustDesk too, go back to their last place a moment after they open
            wait(900);
            let (x, y, _, _) = place_of(m, item.zone);
            if seen(h).is_some_and(|r| (r.left - x).abs() > 12 || (r.top - y - bar).abs() > 12) {
                done = put(h, m, item.zone, bar);
            }
        }
        if let Err(e) = done {
            return failed(if e.code().0 as u32 == 0x8007_0005 { "It is open, but it runs as administrator, and Windows does not let NEXUS move it.".to_string() } else { format!("It is open, but it could not be moved: {}", e.message()) });
        }
        Opened { status, note: chosen.is_none().then(|| "Its monitor is not connected, so it is on the main one.".to_string()) }
    }

    fn put(h: isize, m: &Monitor, zone: super::Zone, bar: i32) -> windows::core::Result<()> {
        let w = hwnd(h);
        let (x, y, cx, cy) = place_of(m, zone);
        let (y, cy) = (y + bar, (cy - bar).max(90));
        let whole = bar == 0 && zone.x < 0.01 && zone.y < 0.01 && zone.w > 0.99 && zone.h > 0.99;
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

    // ------------------------------------------------------------ the bars

    struct Bar {
        items: Vec<Item>,
        sent: Vec<Tab>,
        /// Looks in a row at which none of its windows was open.
        empty: u8,
        /// The tabs lie on RustDesk's own bar, and follow the window in front.
        inside: bool,
        /// Its open windows, and the one that was in front.
        open: Vec<isize>,
        front: isize,
        /// Items whose window was open, and how many looks it has been gone since.
        seen: HashMap<String, u8>,
    }
    /// By window label.
    static BARS: LazyLock<Mutex<HashMap<String, Bar>>> = LazyLock::new(Default::default);
    static WATCHING: Mutex<bool> = Mutex::new(false);

    pub fn item_of(label: &str, id: &str) -> Option<Item> {
        lock(&BARS).get(label)?.items.iter().find(|i| i.id == id).cloned()
    }

    fn tabs(items: &[Item], all: &[Win]) -> Vec<Tab> {
        let windows: Vec<Option<isize>> = items.iter().map(ours).collect();
        // EnumWindows goes from the front to the back
        let front = all.iter().map(|w| w.h).find(|h| windows.contains(&Some(*h)) && !unsafe { IsIconic(hwnd(*h)) }.as_bool());
        let (links, again) = (lock(&LINKS), lock(&AGAIN));
        let state = |i: &Item| if again.contains(&i.id) { "busy" } else if i.kind == "rustdesk" && links.0.is_down(&i.target) { "off" } else { "" };
        items.iter().zip(windows).map(|(i, h)| Tab { id: i.id.clone(), label: i.label.clone(), open: h.is_some(), front: h.is_some() && h == front, state: state(i) }).collect()
    }

    pub fn tabs_of(label: &str) -> Vec<Tab> {
        let items = lock(&BARS).get(label).map(|b| b.items.clone()).unwrap_or_default();
        tabs(&items, &windows())
    }

    pub fn bar(app: &tauri::AppHandle, group: &str, items: Vec<Item>, wanted: &[String]) -> tauri::Result<()> {
        let items: Vec<Item> = items.into_iter().filter(|i| wanted.contains(&i.id) || lock(&AGAIN).contains(&i.id) || ours(i).is_some()).collect();
        let Some(first) = items.first() else { return Ok(()) };
        let all = monitors();
        let Some(m) = all.iter().find(|m| m.name == first.monitor).or_else(|| all.iter().find(|m| m.primary)).or(all.first()) else { return Ok(()) };
        let (x, y, cx, _) = place_of(m, first.zone);
        let inside = items.iter().all(|i| i.kind == "rustdesk");
        let (x, y, cx, cy) = if inside { on_its_bar(x, y, cx, m.scale) } else { (x, y, cx, (BAR * m.scale).round() as i32) };
        let label = format!("{BAR_PREFIX}{group}");
        lock(&BARS).insert(label.clone(), Bar { items, sent: Vec::new(), empty: 0, inside, open: Vec::new(), front: 0, seen: HashMap::new() });
        let (w, new) = match app.get_webview_window(&label) {
            Some(w) => (w, false),
            None => (
                tauri::WebviewWindowBuilder::new(app, &label, tauri::WebviewUrl::App(if inside { "index.html?window=tabs&inside=1" } else { "index.html?window=tabs" }.into()))
                    .title("NEXUS tabs")
                    .inner_size(400.0, BAR)
                    .decorations(false)
                    .resizable(false)
                    .shadow(false)
                    .skip_taskbar(true)
                    .focused(false)
                    .visible(false)
                    .background_color(tauri::window::Color(10, 15, 28, 255))
                    .build()?,
                true,
            ),
        };
        // twice: moving to a monitor with another scale changes the size
        for _ in 0..2 {
            w.set_position(tauri::PhysicalPosition::new(x, y))?;
            w.set_size(tauri::PhysicalSize::new(cx.max(1) as u32, cy.max(1) as u32))?;
        }
        if new {
            w.show()?;
        }
        watch(app);
        Ok(())
    }

    pub fn pick(label: &str, id: &str) -> Opened {
        let Some(item) = item_of(label, id) else { return failed("This tab is no longer in the layout.") };
        // the window may have been moved or resized: the next one comes where the last one was
        let last = lock(&BARS).get(label).filter(|b| b.inside).and_then(|b| front_of(&b.open));
        if let Some(h) = own(&item, &windows()) {
            if let Some(last) = last.filter(|l| *l != h) {
                same_place(h, last);
            }
            unsafe {
                if IsIconic(hwnd(h)).as_bool() {
                    let _ = ShowWindowAsync(hwnd(h), SW_RESTORE);
                }
                let _ = SetForegroundWindow(hwnd(h));
            }
            return Opened { status: "moved", note: None };
        }
        let done = open_it(&item);
        if let (true, Some(last), Some(h)) = (done.status != "failed", last, own(&item, &windows())) {
            same_place(h, last);
        }
        done
    }

    fn same_place(h: isize, as_this: isize) {
        unsafe {
            if IsZoomed(hwnd(as_this)).as_bool() {
                let _ = ShowWindowAsync(hwnd(h), SW_MAXIMIZE);
                return;
            }
            if IsZoomed(hwnd(h)).as_bool() || IsIconic(hwnd(h)).as_bool() {
                let _ = ShowWindowAsync(hwnd(h), SW_RESTORE);
                wait(150);
            }
            if let (Some(to), Some(now)) = (rect(as_this), rect(h)) {
                if to != now {
                    let _ = SetWindowPos(hwnd(h), HWND_TOP, to.left, to.top, to.right - to.left, to.bottom - to.top, SWP_NOZORDER | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS);
                }
            }
        }
    }

    /// The one of these windows that lies on top. Cheap: it only asks Windows for the order.
    fn front_of(open: &[isize]) -> Option<isize> {
        let mut order: Vec<isize> = Vec::new();
        let _ = unsafe { EnumWindows(Some(add_window), LPARAM(std::ptr::from_mut(&mut order) as isize)) };
        order.into_iter().find(|h| open.contains(h) && unsafe { IsWindowVisible(hwnd(*h)).as_bool() && !IsIconic(hwnd(*h)).as_bool() })
    }

    /// Keeps the tabs on the bar of the RustDesk window in front: its place, its width, and just above it.
    fn follow(app: &tauri::AppHandle, label: &str) {
        let Some((open, last)) = lock(&BARS).get(label).filter(|b| b.inside).map(|b| (b.open.clone(), b.front)) else { return };
        if open.is_empty() {
            return;
        }
        let Some(me) = app.get_webview_window(label).and_then(|w| w.hwnd().ok()).map(|h| h.0 as isize) else { return };
        let mut front = front_of(&open);
        // RustDesk's minimise button puts away the whole place, not only the tab in front
        if last != 0 && unsafe { IsIconic(hwnd(last)) }.as_bool() && front.is_some() {
            for h in open.iter().filter(|h| !unsafe { IsIconic(hwnd(**h)) }.as_bool()) {
                let _ = unsafe { ShowWindowAsync(hwnd(*h), SW_MINIMIZE) };
            }
            front = None;
        }
        if let Some(b) = lock(&BARS).get_mut(label) {
            b.front = front.unwrap_or(0);
        }
        let to = front.and_then(|h| {
            let r = seen(h)?;
            let on = unsafe { MonitorFromWindow(hwnd(h), MONITOR_DEFAULTTONEAREST) };
            let mut info = MONITORINFO { cbSize: std::mem::size_of::<MONITORINFO>() as u32, ..Default::default() };
            if !unsafe { GetMonitorInfoW(on, &mut info) }.as_bool() {
                return None;
            }
            let (all, work) = (info.rcMonitor, info.rcWork);
            let zoomed = unsafe { IsZoomed(hwnd(h)) }.as_bool();
            // in full screen RustDesk has no bar
            if !zoomed && r.left <= all.left && r.top <= all.top && r.right >= all.right && r.bottom >= all.bottom {
                return None;
            }
            let (x, y, right) = if zoomed { (r.left.max(work.left), r.top.max(work.top), r.right.min(work.right)) } else { (r.left, r.top, r.right) };
            Some((h, on_its_bar(x, y, right - x, monitor(on)?.scale)))
        });
        unsafe {
            let shown = IsWindowVisible(hwnd(me)).as_bool();
            let Some((front, (x, y, cx, cy))) = to else {
                if shown {
                    let _ = ShowWindowAsync(hwnd(me), SW_HIDE);
                }
                return;
            };
            if rect(me).is_none_or(|r| (r.left, r.top, r.right - r.left, r.bottom - r.top) != (x, y, cx, cy)) {
                let _ = SetWindowPos(hwnd(me), HWND_TOP, x, y, cx, cy, SWP_NOZORDER | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS);
            }
            // above everything only while it is being used, so that a click in RustDesk never covers it;
            // otherwise right above its window, under whatever covers that
            let active = GetForegroundWindow().0 as isize;
            let on_top = GetWindowLongW(hwnd(me), GWL_EXSTYLE) as u32 & WS_EX_TOPMOST.0 != 0;
            let after = if active == front || active == me {
                (!on_top).then_some(HWND_TOPMOST)
            } else {
                match GetWindow(hwnd(front), GW_HWNDPREV) {
                    Ok(p) if p.0 as isize == me && !on_top => None,
                    Ok(p) if p.0 as isize != me && GetWindowLongW(p, GWL_EXSTYLE) as u32 & WS_EX_TOPMOST.0 == 0 => Some(p),
                    _ => Some(HWND_NOTOPMOST),
                }
            };
            if let Some(after) = after {
                let _ = SetWindowPos(hwnd(me), after, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS);
            }
            if !shown {
                let _ = ShowWindowAsync(hwnd(me), SW_SHOWNA);
            }
        }
    }

    /// Keeps the bars in step with their windows for as long as there are bars. A thread of its own:
    /// timers in a hidden web page are slowed down.
    fn watch(app: &tauri::AppHandle) {
        let mut on = lock(&WATCHING);
        if *on {
            return;
        }
        *on = true;
        drop(on);
        let app = app.clone();
        std::thread::spawn(move || loop {
            let all = windows();
            reconnect();
            let labels: Vec<String> = lock(&BARS).keys().cloned().collect();
            for label in &labels {
                look(&app, label, &all);
            }
            // tabs on a window's own bar have to keep up with it while it is dragged
            for _ in 0..12 {
                wait(50);
                for label in &labels {
                    follow(&app, label);
                }
            }
            let bars = lock(&BARS);
            if bars.is_empty() && lock(&ALONE).is_empty() {
                *lock(&WATCHING) = false;
                return;
            }
        });
    }

    fn look(app: &tauri::AppHandle, label: &str, all: &[Win]) {
        let Some(items) = lock(&BARS).get(label).map(|b| b.items.clone()) else { return };
        let Some(w) = app.get_webview_window(label) else {
            lock(&BARS).remove(label);
            return;
        };
        // a closed window takes its tab with it; one that did not open yet keeps its tab
        let closed: Vec<String> = {
            let here: Vec<(String, bool)> = items.iter().map(|i| (i.id.clone(), ours(i).is_some())).collect();
            let again = lock(&AGAIN).clone();
            let mut bars = lock(&BARS);
            let Some(b) = bars.get_mut(label) else { return };
            for (id, open) in here {
                if open || again.contains(&id) {
                    b.seen.insert(id, 0);
                } else if let Some(n) = b.seen.get_mut(&id) {
                    *n += 1;
                }
            }
            let closed: Vec<String> = b.seen.iter().filter(|(_, n)| **n >= 2).map(|(id, _)| id.clone()).collect();
            b.seen.retain(|id, _| !closed.contains(id));
            b.items.retain(|i| !closed.contains(&i.id));
            closed
        };
        let items: Vec<Item> = items.into_iter().filter(|i| !closed.contains(&i.id)).collect();
        let now = tabs(&items, all);
        let open: Vec<isize> = items.iter().filter_map(ours).collect();
        let opening = OPENING.try_lock().is_err();
        let (changed, over, inside) = {
            let mut bars = lock(&BARS);
            let Some(b) = bars.get_mut(label) else { return };
            b.empty = if open.is_empty() && !opening { b.empty.saturating_add(1) } else { 0 };
            let changed = b.sent != now;
            if changed {
                b.sent.clone_from(&now);
            }
            b.open.clone_from(&open);
            (changed, b.empty >= 4 || b.items.is_empty(), b.inside)
        };
        if over {
            lock(&BARS).remove(label);
            let _ = w.close();
            return;
        }
        if changed {
            let _ = app.emit_to(label, TABS_EVENT, &now);
        }
        if inside {
            return;
        }
        // it goes away with its windows when they are all minimised
        let any = open.is_empty() || open.iter().any(|h| !unsafe { IsIconic(hwnd(*h)) }.as_bool());
        let shown = w.is_visible().unwrap_or(true);
        if any != shown {
            let _ = if any { w.show() } else { w.hide() };
        }
        // and comes up with them; not over one that fills the screen
        let front = unsafe { GetForegroundWindow() }.0 as isize;
        if any && open.contains(&front) {
            if let (Ok(at), Ok(size), Some(r)) = (w.outer_position(), w.outer_size(), seen(front)) {
                if r.top >= at.y + size.height as i32 - 4 {
                    if let Ok(h) = w.hwnd() {
                        let _ = unsafe { SetWindowPos(hwnd(h.0 as isize), HWND_TOP, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS) };
                    }
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn screen() -> Monitor {
        Monitor { name: "B".into(), x: -1920, y: 40, w: 1920, h: 1040, primary: false, scale: 1.0 }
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
    fn tabs_leave_rustdesks_buttons_free() {
        assert_eq!(on_its_bar(100, 50, 900, 1.0), (100, 50, 746, 28));
        // at 150 % everything in RustDesk is half as large again
        assert_eq!(on_its_bar(-960, 0, 960, 1.5), (-960, 0, 960 - 231, 42));
        assert_eq!(on_its_bar(0, 0, 160, 1.0).2, 80);
    }

    #[test]
    fn rustdesk_computers_are_found_by_the_name_of_their_window() {
        let dir = std::env::temp_dir().join(format!("nexus-rustdesk-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("peers")).expect("dir");
        let put = |id: &str, text: &str| std::fs::write(dir.join("peers").join(format!("{id}.toml")), text).expect("write");
        put("123456789", "password = [1, 2, 3]\nview_style = 'adaptive'\n\n[options]\nalias = 'Office- Ann'\nos-password = 'x'\n\n[info]\nusername = 'ann'\nhostname = 'lenovom'\nplatform = 'Windows'\n");
        put("987654321", "password = []\n\n[info]\nusername = ''\nhostname = 'studio'\n");
        put("555000111", "not toml at all [");
        std::fs::write(dir.join("peers").join("notes.txt"), "").expect("write");
        let mut all = computers_in(&dir);
        all.sort_by(|a, b| a.id.cmp(&b.id));
        let names: Vec<_> = all.iter().map(|c| (c.id.as_str(), c.name.as_str())).collect();
        assert_eq!(names, vec![("123456789", "Office- Ann@lenovom"), ("555000111", "555000111"), ("987654321", "987654321@studio")]);
        assert_eq!(title_name("Office- Ann@lenovom - Remote Desktop - RustDesk"), "Office- Ann@lenovom");
        assert_eq!(peer_name("1", "Studio PC", "studio"), "Studio PC");
        // tabs are RustDesk's default
        assert!(opens_tabs(&dir));
        std::fs::write(dir.join("RustDesk_local.toml"), "remote_id = ''\n[options]\nenable-open-new-connections-in-tabs = 'N'\n").expect("write");
        assert!(!opens_tabs(&dir));
        assert!(computers_in(&dir.join("none")).is_empty());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn only_ids_and_addresses_go_through() {
        assert!(rustdesk_id("123456789").is_some() && rustdesk_id("work-pc@server.net:21116").is_some());
        assert!(rustdesk_id("--password").is_none() && rustdesk_id("12 34").is_none() && rustdesk_id("1").is_none());
        assert!(web_address("https://mail.google.com/mail/u/0/#inbox").is_some());
        assert!(web_address("file:///C:/x").is_none() && web_address("https://a b").is_none() && web_address("--app=https://x").is_none());
    }
}
