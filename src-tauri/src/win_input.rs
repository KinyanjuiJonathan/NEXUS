//! Windows keyboard output and focus handling for the Auto Typer.

use std::collections::HashMap;
use std::sync::mpsc;
use std::thread::JoinHandle;

use windows::Win32::Foundation::{HINSTANCE, HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::Media::{timeBeginPeriod, timeEndPeriod};
use windows::Win32::System::Threading::GetCurrentThreadId;
use windows::Win32::UI::Input::KeyboardAndMouse::{
    GetAsyncKeyState, GetKeyState, MapVirtualKeyW, SendInput, VkKeyScanW, INPUT, INPUT_0, INPUT_KEYBOARD, INPUT_MOUSE, KEYBDINPUT, KEYBD_EVENT_FLAGS,
    MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP, MOUSEINPUT, MOUSE_EVENT_FLAGS,
    KEYEVENTF_EXTENDEDKEY, KEYEVENTF_KEYUP, KEYEVENTF_UNICODE, MAPVK_VK_TO_VSC, VIRTUAL_KEY, VK_BACK, VK_CAPITAL, VK_CONTROL, VK_DELETE,
    VK_END, VK_ESCAPE, VK_HOME, VK_LEFT, VK_RETURN, VK_RIGHT, VK_SHIFT, VK_TAB,
};
use windows::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, GetAncestor, GetCursorPos, GetForegroundWindow, SetCursorPos, GetMessageW, GetWindowThreadProcessId, PostThreadMessageW, SetWindowsHookExW,
    UnhookWindowsHookEx, WindowFromPoint, GA_ROOT, HHOOK, MSG, MSLLHOOKSTRUCT, WH_MOUSE_LL, WM_LBUTTONDBLCLK, WM_LBUTTONDOWN, WM_LBUTTONUP, WM_MBUTTONDBLCLK, WM_MBUTTONDOWN, WM_MBUTTONUP, WM_QUIT,
    WM_RBUTTONDBLCLK, WM_RBUTTONDOWN, WM_RBUTTONUP, WM_XBUTTONDBLCLK, WM_XBUTTONDOWN, WM_XBUTTONUP,
};

/// How a key was pressed, so the release mirrors it exactly.
#[derive(Clone)]
enum Sent {
    Vk(VIRTUAL_KEY, bool),
    /// A key that this keyboard layout only produces with Shift: Shift is pressed around it.
    Shifted(VIRTUAL_KEY),
    Unicode(Vec<u16>),
}

fn named(key: &str) -> Option<Sent> {
    Some(match key {
        "<shift>" => Sent::Vk(VK_SHIFT, false),
        "<mod>" => Sent::Vk(VK_CONTROL, false),
        "<backspace>" => Sent::Vk(VK_BACK, false),
        "<enter>" => Sent::Vk(VK_RETURN, false),
        "<tab>" => Sent::Vk(VK_TAB, false),
        "<delete>" => Sent::Vk(VK_DELETE, true),
        "<left>" => Sent::Vk(VK_LEFT, true),
        "<right>" => Sent::Vk(VK_RIGHT, true),
        "<home>" => Sent::Vk(VK_HOME, true),
        "<end>" => Sent::Vk(VK_END, true),
        _ => return None,
    })
}

fn send(sent: &Sent, down: bool) {
    let up = if down { KEYBD_EVENT_FLAGS(0) } else { KEYEVENTF_KEYUP };
    let input = |vk: VIRTUAL_KEY, scan: u16, flags: KEYBD_EVENT_FLAGS| INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: vk, wScan: scan, dwFlags: flags, time: 0, dwExtraInfo: 0 } },
    };
    let inputs: Vec<INPUT> = match sent {
        Sent::Vk(vk, extended) => {
            let scan = unsafe { MapVirtualKeyW(vk.0 as u32, MAPVK_VK_TO_VSC) } as u16;
            let ext = if *extended { KEYEVENTF_EXTENDEDKEY } else { KEYBD_EVENT_FLAGS(0) };
            vec![input(*vk, scan, up | ext)]
        }
        Sent::Shifted(vk) => {
            let key = input(*vk, unsafe { MapVirtualKeyW(vk.0 as u32, MAPVK_VK_TO_VSC) } as u16, up);
            let shift = |flags| input(VK_SHIFT, unsafe { MapVirtualKeyW(VK_SHIFT.0 as u32, MAPVK_VK_TO_VSC) } as u16, flags);
            // Shift goes down before the key and comes up after it.
            if down {
                vec![shift(KEYBD_EVENT_FLAGS(0)), key]
            } else {
                vec![key, shift(KEYEVENTF_KEYUP)]
            }
        }
        Sent::Unicode(units) => units.iter().map(|u| input(VIRTUAL_KEY(0), *u, KEYEVENTF_UNICODE | up)).collect(),
    };
    unsafe {
        SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
    }
}

/// Sends planned keys as real keystrokes.
pub struct Keyboard {
    held: HashMap<String, Sent>,
    /// Caps Lock was on when typing began and has been switched off for the run.
    caps_was_on: bool,
}

impl Keyboard {
    #[allow(clippy::new_without_default)]
    pub fn new() -> Self {
        unsafe {
            // Finer sleep granularity, so short key holds and gaps come out as planned.
            timeBeginPeriod(1);
        }
        let caps_was_on = unsafe { GetKeyState(VK_CAPITAL.0 as i32) } & 1 != 0;
        let kb = Self { held: HashMap::new(), caps_was_on };
        if caps_was_on {
            kb.tap_caps();
        }
        kb
    }

    fn tap_caps(&self) {
        send(&Sent::Vk(VK_CAPITAL, false), true);
        send(&Sent::Vk(VK_CAPITAL, false), false);
    }

    fn modifier_held(&self) -> bool {
        self.held.contains_key("<shift>") || self.held.contains_key("<mod>")
    }

    /// Every character this keyboard layout can produce is sent as its real key
    /// (with Shift around it when the layout needs Shift). Characters sent as
    /// "Unicode input" are misread by programs that look at raw key codes
    /// (remote desktops, virtual machines, some editors): a comma arrives as "z"
    /// and a hyphen as "x". Only characters the layout has no key for (accents
    /// on a US keyboard, emoji) still go as exact characters.
    fn resolve(&self, key: &str) -> Sent {
        if let Some(s) = named(key) {
            return s;
        }
        let units: Vec<u16> = key.encode_utf16().collect();
        if units.len() == 1 {
            let scan = unsafe { VkKeyScanW(units[0]) };
            if scan != -1 {
                // low byte = virtual key, high byte = modifiers the layout needs for this character
                let vk = VIRTUAL_KEY(scan as u16 & 0xff);
                match scan as u16 >> 8 {
                    0 => return Sent::Vk(vk, false),
                    // Shift only. With Shift or Ctrl already held the planned combination is sent as it is.
                    1 if !self.modifier_held() => return Sent::Shifted(vk),
                    _ => {}
                }
            }
        }
        Sent::Unicode(units)
    }

    pub fn key(&mut self, key: &str, down: bool) {
        if down {
            let sent = self.resolve(key);
            send(&sent, true);
            self.held.insert(key.to_string(), sent);
        } else if let Some(sent) = self.held.remove(key) {
            send(&sent, false);
        }
    }
}

impl Drop for Keyboard {
    fn drop(&mut self) {
        let held: Vec<Sent> = self.held.drain().map(|(_, s)| s).collect();
        for sent in held {
            send(&sent, false);
        }
        if self.caps_was_on {
            self.tap_caps();
        }
        unsafe {
            timeEndPeriod(1);
        }
    }
}

/// True while the Esc key is physically held: the emergency stop.
pub fn escape_pressed() -> bool {
    (unsafe { GetAsyncKeyState(VK_ESCAPE.0 as i32) } as u16) & 0x8000 != 0
}

/// The window that has keyboard focus, as (handle, belongs to this app).
pub fn foreground() -> Option<(isize, bool)> {
    let hwnd = unsafe { GetForegroundWindow() };
    if hwnd.0.is_null() {
        return None;
    }
    let mut pid = 0u32;
    unsafe {
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
    }
    Some((hwnd.0 as isize, pid == std::process::id()))
}

unsafe extern "system" fn swallow_clicks(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code >= 0 {
        let msg = wparam.0 as u32;
        let click = [
            WM_LBUTTONDOWN, WM_LBUTTONUP, WM_LBUTTONDBLCLK, WM_RBUTTONDOWN, WM_RBUTTONUP, WM_RBUTTONDBLCLK, WM_MBUTTONDOWN, WM_MBUTTONUP,
            WM_MBUTTONDBLCLK, WM_XBUTTONDOWN, WM_XBUTTONUP, WM_XBUTTONDBLCLK,
        ];
        if click.contains(&msg) {
            // SAFETY: for WH_MOUSE_LL with code >= 0, lparam points to an MSLLHOOKSTRUCT for the duration of the call.
            let info = &*(lparam.0 as *const MSLLHOOKSTRUCT);
            // A click on NEXUS itself goes through, so Stop can always be pressed. The window under the pointer
            // is the web view (another process), so the test is on the top-level window that holds it.
            if !on_own_window(info.pt) {
                return LRESULT(1);
            }
        }
    }
    CallNextHookEx(HHOOK::default(), code, wparam, lparam)
}

/// Whether the screen point is over one of this app's own windows.
fn on_own_window(pt: windows::Win32::Foundation::POINT) -> bool {
    // SAFETY: plain window queries; a null or foreign window simply answers "no".
    unsafe {
        let under = WindowFromPoint(pt);
        if under.0.is_null() {
            return false;
        }
        let top = GetAncestor(under, GA_ROOT);
        let mut pid = 0u32;
        GetWindowThreadProcessId(if top.0.is_null() { under } else { top }, Some(&mut pid));
        pid == std::process::id()
    }
}

/// Where the mouse pointer is, in screen pixels.
pub fn pointer() -> Option<(i32, i32)> {
    let mut p = windows::Win32::Foundation::POINT::default();
    // SAFETY: `p` is a valid POINT for the call to fill in.
    unsafe { GetCursorPos(&mut p) }.ok()?;
    Some((p.x, p.y))
}

/// Whether a screen point is over one of this app's own windows.
pub fn point_on_own_window(x: i32, y: i32) -> bool {
    on_own_window(windows::Win32::Foundation::POINT { x, y })
}

/// Move the pointer to a screen point and click once with the left button.
pub fn click_at(x: i32, y: i32) {
    let button = |flags: MOUSE_EVENT_FLAGS| INPUT { r#type: INPUT_MOUSE, Anonymous: INPUT_0 { mi: MOUSEINPUT { dwFlags: flags, ..Default::default() } } };
    // SAFETY: plain input calls with fully initialised structures.
    unsafe {
        let _ = SetCursorPos(x, y);
        std::thread::sleep(std::time::Duration::from_millis(45));
        SendInput(&[button(MOUSEEVENTF_LEFTDOWN)], std::mem::size_of::<INPUT>() as i32);
        std::thread::sleep(std::time::Duration::from_millis(35));
        SendInput(&[button(MOUSEEVENTF_LEFTUP)], std::mem::size_of::<INPUT>() as i32);
    }
}

/// Press Ctrl+V in the app that has the focus, and Enter after it when asked.
pub fn paste(enter: bool) {
    let pause = || std::thread::sleep(std::time::Duration::from_millis(30));
    let ctrl = Sent::Vk(VK_CONTROL, false);
    let v = Sent::Vk(VIRTUAL_KEY(0x56), false);
    send(&ctrl, true);
    pause();
    send(&v, true);
    pause();
    send(&v, false);
    pause();
    send(&ctrl, false);
    if enter {
        std::thread::sleep(std::time::Duration::from_millis(180));
        let key = Sent::Vk(VK_RETURN, false);
        send(&key, true);
        pause();
        send(&key, false);
    }
}

/// While this exists, mouse clicks on other apps are ignored (the pointer still
/// moves), so a stray click can't take the caret out of the target text box.
/// Clicks on NEXUS itself still work.
pub struct ClickBlocker {
    thread_id: u32,
    thread: Option<JoinHandle<()>>,
}

impl ClickBlocker {
    pub fn start() -> Option<Self> {
        let (tx, rx) = mpsc::channel::<Option<u32>>();
        // A low-level hook is serviced by the message loop of the thread that installed it.
        let thread = std::thread::spawn(move || unsafe {
            let hook = match SetWindowsHookExW(WH_MOUSE_LL, Some(swallow_clicks), HINSTANCE::default(), 0) {
                Ok(h) => h,
                Err(_) => {
                    let _ = tx.send(None);
                    return;
                }
            };
            let _ = tx.send(Some(GetCurrentThreadId()));
            let mut msg = MSG::default();
            while GetMessageW(&mut msg, HWND::default(), 0, 0).0 > 0 {}
            let _ = UnhookWindowsHookEx(hook);
        });
        match rx.recv().ok().flatten() {
            Some(thread_id) => Some(Self { thread_id, thread: Some(thread) }),
            None => {
                let _ = thread.join();
                None
            }
        }
    }
}

impl Drop for ClickBlocker {
    fn drop(&mut self) {
        unsafe {
            let _ = PostThreadMessageW(self.thread_id, WM_QUIT, WPARAM(0), LPARAM(0));
        }
        if let Some(t) = self.thread.take() {
            let _ = t.join();
        }
    }
}
