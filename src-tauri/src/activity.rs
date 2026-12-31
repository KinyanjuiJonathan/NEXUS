//! Background activity monitor.
//!
//! Once a second this samples system-wide keyboard/mouse idle time and the
//! lock state, feeds `nexus_core::activity::Tracker`, and broadcasts its
//! away / back events (with exact timestamps) as `nexus://activity`. The work
//! clock in the UI is driven by those events, so it stays accurate while the
//! NEXUS window is minimised or hidden and across lock, sleep and resume.
//!
//! It also records a heartbeat, so time while NEXUS was not running at all
//! (closed, crashed, PC switched off) is never counted as work.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use nexus_core::activity::{Sample, Tracker};
use nexus_core::now_ms;
use nexus_core::pctime::{self, PcTime};
use serde::Serialize;
use serde_json::json;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::state::AppState;

pub const EVENT: &str = "nexus://activity";
pub const HEARTBEAT_KEY: &str = "workHeartbeat";
const DEFAULT_THRESHOLD_MS: u64 = 60_000;
/// Idle time after which running focus timers are paused too.
const LONG_IDLE_MS: u64 = 5 * 60_000;
const HEARTBEAT_EVERY: u32 = 30;
/// While nobody is at the PC, the window hears about it this often. It must come from here: Windows slows the
/// timers of a hidden window down to about one a minute, so the window cannot keep time by itself.
pub const IDLE_EVENT: &str = "nexus://idle";
const IDLE_EVERY: u32 = 5;
const IDLE_FROM_MS: u64 = 60_000;
/// A longer silence between two samples means the PC was asleep.
const ASLEEP_GAP_MS: i64 = 10_000;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct IdleNews {
    idle_ms: u64,
    /// When the PC last woke up, or NEXUS started (epoch ms).
    woke_at: i64,
    /// Another program asked Windows not to sleep.
    kept_awake: bool,
    /// Already sent to sleep, with nobody back since.
    asleep: bool,
}

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ActivitySnapshot {
    /// False where system-wide activity can't be read (anything but Windows).
    pub supported: bool,
    pub away: bool,
    /// When the user went away (epoch ms), while away.
    pub since: Option<i64>,
    pub idle_seconds: Option<u64>,
    pub locked: bool,
}

pub struct ActivityState {
    threshold_ms: AtomicU64,
    snapshot: Mutex<ActivitySnapshot>,
    /// How long the PC was on and idle today, saved with every heartbeat.
    pc: Mutex<PcTime>,
}

impl ActivityState {
    pub fn new() -> Self {
        Self { threshold_ms: AtomicU64::new(DEFAULT_THRESHOLD_MS), snapshot: Mutex::new(ActivitySnapshot::default()), pc: Mutex::new(PcTime::default()) }
    }
}

impl Default for ActivityState {
    fn default() -> Self {
        Self::new()
    }
}

/// (milliseconds since the last input, session locked)
#[cfg(windows)]
fn sample(check_lock: bool, was_locked: bool) -> Option<(u64, bool)> {
    let idle = crate::win_session::idle_ms()?;
    // The lock query is a call into the session service: every other second is plenty.
    let locked = if check_lock { crate::win_session::session_locked() } else { was_locked };
    Some((idle, locked))
}

#[cfg(not(windows))]
fn sample(_check_lock: bool, _was_locked: bool) -> Option<(u64, bool)> {
    None
}

/// Remember that NEXUS was running and watching at this moment.
pub fn beat(app: &AppHandle) {
    let changed = app.state::<ActivityState>().pc.lock().ok().and_then(|mut p| p.take_changed());
    if let Ok(store) = app.state::<AppState>().store() {
        let _ = store.set_setting(HEARTBEAT_KEY, &json!(now_ms()));
        if let Some(day) = changed {
            let _ = store.put_record(pctime::KIND, &json!(day));
        }
    };
}

/// What was stored for today before a restart; days older than a year or so go.
fn resume_pc_time(app: &AppHandle) {
    let today = pctime::day_id(now_ms());
    let stored = app.state::<AppState>().store().ok().and_then(|store| {
        let _ = store.prune_records(pctime::KIND, &pctime::oldest_id(now_ms()));
        store.list_records_from(pctime::KIND, &today).ok()
    });
    let day = stored.unwrap_or_default().into_iter().filter_map(|v| serde_json::from_value::<pctime::Day>(v).ok()).find(|d| d.id == today);
    if let (Some(day), Ok(mut pc)) = (day, app.state::<ActivityState>().pc.lock()) {
        pc.resume(day);
    };
}

/// The on and idle spans of the last `days` days, today's up to the last half minute.
#[tauri::command]
pub fn pc_time(app: AppHandle, days: i64) -> Result<Vec<serde_json::Value>, String> {
    let from = pctime::day_id(now_ms() - days.clamp(1, pctime::KEEP_DAYS) * 86_400_000);
    app.state::<AppState>().store().map_err(|e| e.to_string())?.list_records_from(pctime::KIND, &from).map_err(|e| e.to_string())
}

pub fn start(app: AppHandle) {
    let spawned = std::thread::Builder::new().name("nexus-activity".into()).spawn(move || {
        let started = Instant::now();
        resume_pc_time(&app);
        crate::sleep::watch();
        let mut last_idle = 0u64;
        let mut tracker = Tracker::new(DEFAULT_THRESHOLD_MS, LONG_IDLE_MS);
        let mut locked = false;
        let mut tick: u32 = 0;
        let mut woke_at = now_ms();
        let mut last_loop = woke_at;
        let mut told_idle = false;
        loop {
            std::thread::sleep(Duration::from_secs(1));
            if app.state::<AppState>().quitting.load(Ordering::SeqCst) {
                break;
            }
            tick = tick.wrapping_add(1);
            let at = now_ms();
            if at - last_loop > ASLEEP_GAP_MS {
                woke_at = at;
            }
            last_loop = at;
            let state = app.state::<ActivityState>();
            if let Some((idle_ms, now_locked)) = sample(tick.is_multiple_of(2), locked) {
                locked = now_locked;
                if idle_ms < last_idle {
                    crate::sleep::somebody_is_back();
                }
                last_idle = idle_ms;
                let asleep = crate::sleep::asleep();
                let away = idle_ms >= IDLE_FROM_MS;
                // every few seconds while away, and at once when somebody is back
                if (away && tick.is_multiple_of(IDLE_EVERY)) || (!away && told_idle) {
                    told_idle = away;
                    let _ = app.emit_to("main", IDLE_EVENT, IdleNews { idle_ms, woke_at, kept_awake: away && crate::sleep::kept_awake(), asleep });
                }
                let threshold = state.threshold_ms.load(Ordering::Relaxed);
                tracker.set_threshold(threshold);
                let finished = state.pc.lock().ok().and_then(|mut p| p.feed(now_ms(), idle_ms, threshold, asleep));
                if let (Some(day), Ok(store)) = (finished, app.state::<AppState>().store()) {
                    let _ = store.put_record(pctime::KIND, &json!(day));
                }
                let events = tracker.feed(Sample { now_ms: now_ms(), mono_ms: started.elapsed().as_millis() as u64, idle_ms, locked, asleep });
                if let Ok(mut snap) = state.snapshot.lock() {
                    *snap = ActivitySnapshot {
                        supported: true,
                        away: tracker.away_since().is_some(),
                        since: tracker.away_since(),
                        idle_seconds: Some(idle_ms / 1000),
                        locked,
                    };
                }
                for event in events {
                    let _ = app.emit(EVENT, event);
                }
            }
            if tick.is_multiple_of(HEARTBEAT_EVERY) {
                beat(&app);
            }
        }
    });
    if let Err(e) = spawned {
        log::warn!("activity monitor could not start: {e}");
    }
}

#[tauri::command]
pub fn activity_state(state: State<ActivityState>) -> ActivitySnapshot {
    state.snapshot.lock().map(|s| s.clone()).unwrap_or_default()
}

/// Set how long without input counts as away (the work clock's idle limit).
#[tauri::command]
pub fn activity_configure(state: State<ActivityState>, idle_seconds: u64) {
    state.threshold_ms.store(idle_seconds.clamp(5, 24 * 3600) * 1000, Ordering::Relaxed);
}
