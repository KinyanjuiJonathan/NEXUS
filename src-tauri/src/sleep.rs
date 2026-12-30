//! Letting the PC sleep when nobody is there (1.1.72, off unless the user turns it on).
//! When to do it is decided in the main window (src/lib/autoSleep.ts); this only does it.

use tauri::AppHandle;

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
        tauri::async_runtime::spawn_blocking(move || win::sleep(window)).await.map_err(|e| e.to_string())?.map(|()| true)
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
    use windows::Win32::System::Power::{CallNtPowerInformation, GetPwrCapabilities, SetSuspendState, SystemExecutionState, SYSTEM_POWER_CAPABILITIES};
    use windows::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};
    use windows::Win32::UI::WindowsAndMessaging::{PostMessageW, SC_MONITORPOWER, WM_SYSCOMMAND};

    pub fn kept_awake() -> bool {
        let mut state = 0u32;
        let out = std::ptr::from_mut(&mut state).cast::<core::ffi::c_void>();
        let status = unsafe { CallNtPowerInformation(SystemExecutionState, None, 0, Some(out), std::mem::size_of::<u32>() as u32) };
        // ES_SYSTEM_REQUIRED (1) or ES_DISPLAY_REQUIRED (2)
        status.0 >= 0 && state & 3 != 0
    }

    pub fn sleep(window: isize) -> Result<(), String> {
        let mut caps = SYSTEM_POWER_CAPABILITIES::default();
        let known = unsafe { GetPwrCapabilities(&mut caps) }.0 != 0;
        let classic = caps.SystemS1.0 != 0 || caps.SystemS2.0 != 0 || caps.SystemS3.0 != 0;
        if known && !classic {
            if caps.AoAc.0 == 0 {
                return Err("This PC has no sleep mode that programs can use.".into());
            }
            // Modern Standby: these PCs go to sleep when their screen is turned off
            return unsafe { PostMessageW(HWND(window as *mut _), WM_SYSCOMMAND, WPARAM(SC_MONITORPOWER as usize), LPARAM(2)) }.map_err(|e| e.to_string());
        }
        allow_sleep();
        // sleep, not hibernation; nothing is forced, and alarms may still wake the PC
        if unsafe { SetSuspendState(BOOLEAN(0), BOOLEAN(0), BOOLEAN(0)) }.0 != 0 {
            Ok(())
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
