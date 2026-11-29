//! NEXUS TypeQuest: the typing game's own window, and its saved progress.
//!
//! The game runs in a separate window that is only created when the user asks
//! for it (dashboard button, tray, or the global shortcut) and is destroyed
//! when it is closed, so it costs nothing while it is not open. NEXUS never
//! opens or focuses it by itself.
//!
//! Keys are read by the game's own page while its window has the focus, like
//! any other text box. Nothing here listens to the keyboard: the only
//! system-wide key is the launch shortcut, registered with the others in
//! `shortcuts.rs`.

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use nexus_core::{now_ms, ActivityEntry, TqBundle, TqDay, TqSession, TqSummary};
use serde::Serialize;
use serde_json::Value;
use tauri::window::Color;
use tauri::{AppHandle, Emitter, LogicalSize, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};

use crate::state::{broadcast_change, friendly, AppState, CmdResult};

pub const LABEL: &str = "typequest";
/// A round started or stopped (payload: `Play`). The work clock follows it.
pub const PLAY_EVENT: &str = "nexus://typequest-play";
/// Sent to the game when it is asked to open on something while already running (payload: what).
pub const LAUNCH_EVENT: &str = "nexus://typequest-launch";
/// Sent to the game: "close" asks it to save and close itself.
pub const WINDOW_EVENT: &str = "nexus://typequest-window";
/// Sent to every window when the game window opens or closes (payload: `Status`).
pub const STATE_EVENT: &str = "nexus://typequest-state";

const DEFAULT_SIZE: (f64, f64) = (1180.0, 760.0);
const MIN_SIZE: (f64, f64) = (420.0, 280.0);

pub struct TypeQuestState {
    /// A round is being played right now.
    playing: AtomicBool,
    /// The window is being created, so a second request does not create another.
    opening: AtomicBool,
    /// What the game should open on, left by whoever launched it and read once by the window.
    launch: Mutex<Option<String>>,
}

impl TypeQuestState {
    pub fn new() -> Self {
        Self { playing: AtomicBool::new(false), opening: AtomicBool::new(false), launch: Mutex::new(None) }
    }
}

impl Default for TypeQuestState {
    fn default() -> Self {
        Self::new()
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Play {
    pub playing: bool,
    pub at: i64,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub open: bool,
    pub visible: bool,
    pub focused: bool,
    pub minimized: bool,
    pub playing: bool,
}

fn window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window(LABEL)
}

fn status(app: &AppHandle) -> Status {
    let w = window(app);
    let flag = |f: fn(&WebviewWindow) -> tauri::Result<bool>| w.as_ref().and_then(|w| f(w).ok()).unwrap_or(false);
    Status {
        open: w.is_some(),
        visible: flag(WebviewWindow::is_visible),
        focused: flag(WebviewWindow::is_focused),
        minimized: flag(WebviewWindow::is_minimized),
        playing: app.state::<TypeQuestState>().playing.load(Ordering::SeqCst),
    }
}

fn announce(app: &AppHandle) {
    let _ = app.emit(STATE_EVENT, status(app));
}

/// A round stopped, however that came about: tell the work clock.
fn stop_play(app: &AppHandle) {
    if app.state::<TypeQuestState>().playing.swap(false, Ordering::SeqCst) {
        let _ = app.emit(PLAY_EVENT, Play { playing: false, at: now_ms() });
    }
}

fn reveal(w: &WebviewWindow) {
    let _ = w.unminimize();
    let _ = w.show();
    let _ = w.set_focus();
}

fn create(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("index.html?window=typequest".into()))
        .title("NEXUS TypeQuest")
        .inner_size(DEFAULT_SIZE.0, DEFAULT_SIZE.1)
        .min_inner_size(MIN_SIZE.0, MIN_SIZE.1)
        .decorations(false)
        .resizable(true)
        .center()
        // Shown by `typequest_ready` once the first frame is drawn, so there is no white flash.
        .visible(false)
        .background_color(Color(6, 8, 18, 255))
        .build()
}

/// Open the game (or bring it to the front), optionally on a particular challenge.
///
/// Only ever called because the user asked: a button, the tray menu or the shortcut.
pub fn open(app: &AppHandle, launch: Option<String>) {
    let state = app.state::<TypeQuestState>();
    if let Some(w) = window(app) {
        reveal(&w);
        if let Some(what) = launch {
            let _ = app.emit_to(LABEL, LAUNCH_EVENT, what);
        }
        return;
    }
    if let Ok(mut pending) = state.launch.lock() {
        if launch.is_some() || pending.is_none() {
            *pending = launch;
        }
    }
    if state.opening.swap(true, Ordering::SeqCst) {
        return;
    }
    // A window must not be created from inside an event handler on Windows (it deadlocks
    // WebView2), and this is also reached from the tray and the shortcut: use a thread.
    let worker = app.clone();
    let spawned = std::thread::Builder::new().name("nexus-typequest".into()).spawn(move || {
        let made = create(&worker);
        worker.state::<TypeQuestState>().opening.store(false, Ordering::SeqCst);
        match made {
            Ok(_) => {
                announce(&worker);
                // If the page never reports that it is ready, show the window anyway so its error can be read.
                std::thread::sleep(std::time::Duration::from_secs(4));
                if let Some(w) = window(&worker) {
                    if !w.is_visible().unwrap_or(true) {
                        reveal(&w);
                    }
                }
            }
            Err(e) => log::warn!("the TypeQuest window could not be created: {e}"),
        }
    });
    if let Err(e) = spawned {
        app.state::<TypeQuestState>().opening.store(false, Ordering::SeqCst);
        log::warn!("the TypeQuest window could not be started: {e}");
    }
}

/// Ask the game to save and close. If its page does not answer, the window is closed anyway.
fn close_gracefully(app: &AppHandle) {
    let Some(w) = window(app) else { return };
    let _ = w.emit(WINDOW_EVENT, "close");
    let app = app.clone();
    let _ = std::thread::Builder::new().name("nexus-typequest-close".into()).spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(1200));
        if let Some(w) = window(&app) {
            let _ = w.close();
        }
    });
}

/// Whether the shortcut closes the game instead of minimising it (the game's own setting).
fn shortcut_closes(app: &AppHandle) -> bool {
    app.state::<AppState>()
        .store()
        .ok()
        .and_then(|s| s.tq_doc("settings").ok().flatten())
        .and_then(|v| v.get("shortcutAction").and_then(|a| a.as_str()).map(|a| a == "close"))
        .unwrap_or(false)
}

/// The global shortcut: launch the game, put it away when it is in front, bring it back when it is not.
pub fn toggle(app: &AppHandle) {
    let Some(w) = window(app) else {
        open(app, None);
        return;
    };
    let in_front = w.is_visible().unwrap_or(false) && !w.is_minimized().unwrap_or(false) && w.is_focused().unwrap_or(false);
    if !in_front {
        reveal(&w);
    } else if shortcut_closes(app) {
        close_gracefully(app);
    } else {
        // The page pauses the round when its window loses the focus.
        let _ = w.minimize();
    }
}

/// The game window was focused, minimised or closed.
pub fn window_event(window: &tauri::Window, event: &WindowEvent) {
    if window.label() != LABEL {
        return;
    }
    let app = window.app_handle();
    match event {
        WindowEvent::Destroyed => {
            stop_play(app);
            let _ = app.emit(STATE_EVENT, Status { open: false, visible: false, focused: false, minimized: false, playing: false });
        }
        WindowEvent::Focused(focused) => {
            // No round runs while the game is not in front.
            if !focused {
                stop_play(app);
            }
            announce(app);
        }
        _ => {}
    }
}

// ------------------------------------------------------------------ window commands

#[tauri::command]
pub async fn typequest_open(app: AppHandle, launch: Option<String>) -> CmdResult<()> {
    open(&app, launch.filter(|l| !l.trim().is_empty() && l.len() <= 200));
    Ok(())
}

/// Called by the game once it has drawn its first frame. Answers with what it was launched for, if anything.
#[tauri::command]
pub fn typequest_ready(app: AppHandle, state: State<TypeQuestState>) -> Option<String> {
    if let Some(w) = window(&app) {
        reveal(&w);
    }
    announce(&app);
    state.launch.lock().ok().and_then(|mut l| l.take())
}

#[tauri::command]
pub fn typequest_close(app: AppHandle) -> CmdResult<()> {
    stop_play(&app);
    if let Some(w) = window(&app) {
        w.close().map_err(friendly)?;
    }
    Ok(())
}

#[tauri::command]
pub fn typequest_status(app: AppHandle) -> Status {
    status(&app)
}

/// A round started (or is still going) or stopped. Announced to the main window, which pauses and resumes the work clock.
#[tauri::command]
pub fn typequest_play(app: AppHandle, state: State<TypeQuestState>, playing: bool) {
    state.playing.store(playing, Ordering::SeqCst);
    let _ = app.emit(PLAY_EVENT, Play { playing, at: now_ms() });
}

/// How the game window sits on the screen: "window", "compact", "floating" (compact and above other windows) or "fullscreen".
#[tauri::command]
pub fn typequest_window(app: AppHandle, mode: String, pinned: bool, width: Option<f64>, height: Option<f64>) -> CmdResult<()> {
    let Some(w) = window(&app) else { return Ok(()) };
    let fullscreen = mode == "fullscreen";
    if w.is_fullscreen().unwrap_or(false) != fullscreen {
        w.set_fullscreen(fullscreen).map_err(friendly)?;
    }
    w.set_always_on_top(!fullscreen && (pinned || mode == "floating")).map_err(friendly)?;
    if !fullscreen {
        if let (Some(width), Some(height)) = (width, height) {
            if width.is_finite() && height.is_finite() {
                if w.is_maximized().unwrap_or(false) {
                    let _ = w.unmaximize();
                }
                w.set_size(LogicalSize::new(width.clamp(MIN_SIZE.0, 7680.0), height.clamp(MIN_SIZE.1, 4320.0))).map_err(friendly)?;
            }
        }
    }
    Ok(())
}

// ------------------------------------------------------------------ saved progress

/// What the game needs from the rest of NEXUS.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Context {
    /// The user's home time zone (it decides where one day ends and the next begins).
    home_zone: Option<String>,
    reduced_motion: bool,
    hour12: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Loaded {
    docs: BTreeMap<String, Value>,
    /// Recent rounds, newest first, without their detail.
    sessions: Vec<TqSession>,
    days: Vec<TqDay>,
    total_sessions: i64,
    context: Context,
}

/// Everything the game needs to start: its documents, recent rounds and daily totals.
#[tauri::command]
pub fn tq_load(state: State<AppState>, since: i64, since_day: String, limit: i64) -> CmdResult<Loaded> {
    let s = state.store()?;
    let setting = |k: &str| s.get_setting(k).ok().flatten();
    Ok(Loaded {
        docs: s.tq_docs().map_err(friendly)?,
        sessions: s.tq_sessions(since, limit.clamp(0, 5000), None).map_err(friendly)?,
        days: s.tq_days(&since_day).map_err(friendly)?,
        total_sessions: s.tq_session_count().map_err(friendly)?,
        context: Context {
            home_zone: setting("homeZone").and_then(|v| v.as_str().map(str::to_string)),
            reduced_motion: setting("reducedMotion").and_then(|v| v.as_bool()).unwrap_or(false),
            hour12: setting("hour12").and_then(|v| v.as_bool()).unwrap_or(true),
        },
    })
}

/// Save a finished round together with every document it changed, and its entries for the NEXUS history.
#[tauri::command]
pub fn tq_commit(
    app: AppHandle,
    win: WebviewWindow,
    state: State<AppState>,
    session: Option<TqSession>,
    docs: BTreeMap<String, Value>,
    activity: Option<Vec<ActivityEntry>>,
) -> CmdResult<()> {
    let activity = activity.unwrap_or_default();
    state.store()?.tq_commit(session.as_ref(), &docs, &activity).map_err(friendly)?;
    // Other windows only need to reload the NEXUS history when something was written into it.
    broadcast_change(&app, win.label(), if activity.is_empty() { "typequest" } else { "typequest-activity" });
    Ok(())
}

/// One round with its detail (per-key figures, speed over time, mistakes).
#[tauri::command]
pub fn tq_session(state: State<AppState>, id: String) -> CmdResult<Option<TqSession>> {
    state.store()?.tq_session(&id).map_err(friendly)
}

#[tauri::command]
pub fn tq_sessions(state: State<AppState>, since: i64, limit: i64, mode: Option<String>) -> CmdResult<Vec<TqSession>> {
    state.store()?.tq_sessions(since, limit.clamp(0, 20_000), mode.as_deref()).map_err(friendly)
}

/// The fastest rounds of one game: the personal leaderboard.
#[tauri::command]
pub fn tq_top(state: State<AppState>, mode: String, variant: Option<String>, limit: i64) -> CmdResult<Vec<TqSession>> {
    state.store()?.tq_top(&mode, variant.as_deref(), limit.clamp(0, 200)).map_err(friendly)
}

#[tauri::command]
pub fn tq_days(state: State<AppState>, since_day: String) -> CmdResult<Vec<TqDay>> {
    state.store()?.tq_days(&since_day).map_err(friendly)
}

/// What the NEXUS dashboard shows about the game.
#[tauri::command]
pub fn tq_summary(state: State<AppState>, since_day: String) -> CmdResult<TqSummary> {
    state.store()?.tq_summary(&since_day).map_err(friendly)
}

fn safety_copy(state: &AppState, what: &str) -> CmdResult<PathBuf> {
    Ok(state.backups_dir().ok_or("the data folder is not known yet")?.join(format!("nexus-before-typequest-{what}-{:015}.db", now_ms())))
}

/// Write all game progress to a file.
#[tauri::command]
pub fn tq_export(state: State<AppState>, path: String) -> CmdResult<()> {
    let bundle = state.store()?.tq_export().map_err(friendly)?;
    let text = serde_json::to_string_pretty(&bundle).map_err(friendly)?;
    std::fs::write(&path, text).map_err(|e| format!("could not write the export file: {e}"))
}

/// Replace the game's progress with an export file. The whole database is copied to the backups folder first. Returns where.
#[tauri::command]
pub fn tq_import(app: AppHandle, win: WebviewWindow, state: State<AppState>, path: String) -> CmdResult<String> {
    let text = std::fs::read_to_string(&path).map_err(|e| format!("could not read the file: {e}"))?;
    let bundle: TqBundle = serde_json::from_str(&text).map_err(|_| "that file is not a TypeQuest export".to_string())?;
    let safety = safety_copy(&state, "restore")?;
    {
        let mut s = state.store()?;
        s.backup_to(&safety).map_err(friendly)?;
        s.tq_import(&bundle).map_err(friendly)?;
    }
    broadcast_change(&app, win.label(), "typequest");
    Ok(safety.to_string_lossy().into())
}

/// Start the game again from nothing. The whole database is copied to the backups folder first. Returns where.
#[tauri::command]
pub fn tq_reset(app: AppHandle, win: WebviewWindow, state: State<AppState>) -> CmdResult<String> {
    let safety = safety_copy(&state, "reset")?;
    {
        let mut s = state.store()?;
        s.backup_to(&safety).map_err(friendly)?;
        s.tq_reset().map_err(friendly)?;
    }
    broadcast_change(&app, win.label(), "typequest");
    Ok(safety.to_string_lossy().into())
}

/// Save a picture made by the game (a certificate) where the user chose to keep it.
#[tauri::command]
pub fn tq_save_image(path: String, bytes: Vec<u8>) -> CmdResult<()> {
    const PNG: [u8; 8] = [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A];
    if !path.to_ascii_lowercase().ends_with(".png") || bytes.len() > 16 * 1024 * 1024 || !bytes.starts_with(&PNG) {
        return Err("Only PNG pictures can be saved from here.".into());
    }
    std::fs::write(&path, bytes).map_err(|e| format!("could not save the picture: {e}"))
}
