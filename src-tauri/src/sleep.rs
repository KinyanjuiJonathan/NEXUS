//! Letting the PC sleep when nobody is there (1.1.72, off unless the user turns it on).
//! When to do it is decided in the main window (src/lib/autoSleep.ts); this only does it.

use std::sync::atomic::{AtomicBool, Ordering};

use tauri::AppHandle;

/// NEXUS sent the PC to sleep and nobody has been back since. Some PCs only turn their screen off and run on.
static SENT_TO_SLEEP: AtomicBool = AtomicBool::new(false);
/// Windows says the PC is asleep, whoever started it (the lid, the power button, Windows itself).
static SUSPENDED: AtomicBool = AtomicBool::new(false);

pub fn asleep() -> bool {
    SENT_TO_SLEEP.load(Ordering::Relaxed) || SUSPENDED.load(Ordering::Relaxed)
}
/// The keyboard or mouse was used.
pub fn somebody_is_back() {
    SENT_TO_SLEEP.store(false, Ordering::Relaxed);
    SUSPENDED.store(false, Ordering::Relaxed);
}
/// Hear from Windows when the PC goes to sleep and wakes up.
pub fn watch() {
    #[cfg(windows)]
    win::watch();
}

/// Whether another program keeps the PC awake: a video, a call, a download, a presentation.
pub fn kept_awake() -> bool {
    #[cfg(windows)]
    return win::kept_awake();
    #[cfg(not(windows))]
    false
}

/// Put the PC to sleep now, unless somebody touched it less than `min_idle_ms` ago: then it answers false.
/// Everything in NEXUS is already saved; the work clock is paused.
#[tauri::command]
pub async fn power_sleep(app: AppHandle, min_idle_ms: u64) -> Result<bool, String> {
    #[cfg(windows)]
    {
        use tauri::Manager;
        if crate::win_session::idle_ms().is_some_and(|idle| idle < min_idle_ms) {
            return Ok(false);
        }
        crate::activity::beat(&app);
        let window = app.get_webview_window("main").and_then(|w| w.hwnd().ok()).map(|h| h.0 as isize).ok_or("NEXUS has no window to ask from.")?;
        // the call returns only when the PC wakes up again
        SENT_TO_SLEEP.store(true, Ordering::Relaxed);
        let done = tauri::async_runtime::spawn_blocking(move || win::sleep(window)).await.map_err(|e| e.to_string()).and_then(|r| r);
        // only a PC that goes to sleep by way of its screen is still on its way there; any other is awake again, or refused
        if done != Ok(true) {
            SENT_TO_SLEEP.store(false, Ordering::Relaxed);
        }
        done.map(|_| true)
    }
    #[cfg(not(windows))]
    {
        let _ = (app, min_idle_ms);
        Err("Only on Windows.".into())
    }
}

#[cfg(windows)]
mod win {
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{CloseHandle, BOOLEAN, HANDLE, HWND, LPARAM, LUID, WPARAM};
    use windows::Win32::Security::{
        AdjustTokenPrivileges, LookupPrivilegeValueW, LUID_AND_ATTRIBUTES, SE_PRIVILEGE_ENABLED, SE_SHUTDOWN_NAME, TOKEN_ADJUST_PRIVILEGES, TOKEN_PRIVILEGES, TOKEN_QUERY,
    };
    use windows::Win32::System::Power::{
        CallNtPowerInformation, GetPwrCapabilities, PowerRegisterSuspendResumeNotification, SetSuspendState, SystemExecutionState, DEVICE_NOTIFY_SUBSCRIBE_PARAMETERS, SYSTEM_POWER_CAPABILITIES,
    };
    use windows::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};
    use windows::Win32::UI::WindowsAndMessaging::{PostMessageW, DEVICE_NOTIFY_CALLBACK, PBT_APMRESUMEAUTOMATIC, PBT_APMRESUMESUSPEND, PBT_APMSUSPEND, SC_MONITORPOWER, WM_SYSCOMMAND};

    pub fn kept_awake() -> bool {
        let mut state = 0u32;
        let out = std::ptr::from_mut(&mut state).cast::<core::ffi::c_void>();
        let status = unsafe { CallNtPowerInformation(SystemExecutionState, None, 0, Some(out), std::mem::size_of::<u32>() as u32) };
        // ES_SYSTEM_REQUIRED (1) or ES_DISPLAY_REQUIRED (2)
        status.0 >= 0 && state & 3 != 0
    }

    unsafe extern "system" fn power_news(_: *const core::ffi::c_void, kind: u32, _: *const core::ffi::c_void) -> u32 {
        match kind {
            PBT_APMSUSPEND => super::SUSPENDED.store(true, super::Ordering::Relaxed),
            PBT_APMRESUMEAUTOMATIC | PBT_APMRESUMESUSPEND => super::SUSPENDED.store(false, super::Ordering::Relaxed),
            _ => {}
        }
        0
    }

    pub fn watch() {
        // both live as long as NEXUS runs
        let how = Box::leak(Box::new(DEVICE_NOTIFY_SUBSCRIBE_PARAMETERS { Callback: Some(power_news), Context: std::ptr::null_mut() }));
        let mut handle: *mut core::ffi::c_void = std::ptr::null_mut();
        let r = unsafe { PowerRegisterSuspendResumeNotification(DEVICE_NOTIFY_CALLBACK, HANDLE(std::ptr::from_mut(how).cast()), &mut handle) };
        if r.0 != 0 {
            log::warn!("sleep and wake-up are not reported: {}", r.0);
        }
    }

    /// True when the PC goes to sleep by way of its screen, and may run on for a while; false once it is awake again.
    pub fn sleep(window: isize) -> Result<bool, String> {
        let mut caps = SYSTEM_POWER_CAPABILITIES::default();
        let known = unsafe { GetPwrCapabilities(&mut caps) }.0 != 0;
        let classic = caps.SystemS1.0 != 0 || caps.SystemS2.0 != 0 || caps.SystemS3.0 != 0;
        if known && !classic {
            if caps.AoAc.0 == 0 {
                return Err("This PC has no sleep mode that programs can use.".into());
            }
            // Modern Standby: these PCs go to sleep when their screen is turned off
            return unsafe { PostMessageW(HWND(window as *mut _), WM_SYSCOMMAND, WPARAM(SC_MONITORPOWER as usize), LPARAM(2)) }.map(|()| true).map_err(|e| e.to_string());
        }
        allow_sleep();
        // sleep, not hibernation; nothing is forced, and alarms may still wake the PC
        if unsafe { SetSuspendState(BOOLEAN(0), BOOLEAN(0), BOOLEAN(0)) }.0 != 0 {
            Ok(false)
        } else {
            Err(windows::core::Error::from_win32().to_string())
        }
    }

    /// Windows lets a program put the PC to sleep only with this right switched on.
    fn allow_sleep() {
        unsafe {
            let mut token = HANDLE::default();
            if OpenProcessToken(GetCurrentProcess(), TOKEN_ADJUST_PRIVILEGES | TOKEN_QUERY, &mut token).is_err() {
                return;
            }
            let mut luid = LUID::default();
            if LookupPrivilegeValueW(PCWSTR::null(), SE_SHUTDOWN_NAME, &mut luid).is_ok() {
                let rights = TOKEN_PRIVILEGES { PrivilegeCount: 1, Privileges: [LUID_AND_ATTRIBUTES { Luid: luid, Attributes: SE_PRIVILEGE_ENABLED }] };
                let _ = AdjustTokenPrivileges(token, false, Some(&rights), 0, None, None);
            }
            let _ = CloseHandle(token);
        }
    }
}
