//! Putting text on the Windows clipboard.

use windows::Win32::Foundation::{GlobalFree, HANDLE, HWND};
use windows::Win32::System::DataExchange::{CloseClipboard, EmptyClipboard, OpenClipboard, SetClipboardData};
use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};

/// CF_UNICODETEXT
const UNICODE_TEXT: u32 = 13;

pub fn set_text(text: &str) -> Result<(), String> {
    let wide: Vec<u16> = text.replace('\n', "\r\n").encode_utf16().chain(std::iter::once(0)).collect();
    // SAFETY: the clipboard is opened, filled with one global allocation it then owns, and closed;
    // on any failure before handing it over, the allocation is freed here.
    unsafe {
        // another program may hold the clipboard for a moment
        let mut opened = false;
        for _ in 0..10 {
            if OpenClipboard(HWND::default()).is_ok() {
                opened = true;
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(20));
        }
        if !opened {
            return Err("The clipboard is in use by another program. Try again.".into());
        }
        let result = (|| -> Result<(), String> {
            EmptyClipboard().map_err(|e| e.message().to_string())?;
            let bytes = wide.len() * 2;
            let mem = GlobalAlloc(GMEM_MOVEABLE, bytes).map_err(|e| e.message().to_string())?;
            let ptr = GlobalLock(mem) as *mut u16;
            if ptr.is_null() {
                let _ = GlobalFree(mem);
                return Err("Could not prepare the text for the clipboard.".into());
            }
            std::ptr::copy_nonoverlapping(wide.as_ptr(), ptr, wide.len());
            let _ = GlobalUnlock(mem);
            if let Err(e) = SetClipboardData(UNICODE_TEXT, HANDLE(mem.0)) {
                let _ = GlobalFree(mem);
                return Err(e.message().to_string());
            }
            Ok(())
        })();
        let _ = CloseClipboard();
        result.map_err(|e| format!("Could not copy ({e})."))
    }
}
