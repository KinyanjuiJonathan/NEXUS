//! How long the computer was on, and how long of that nobody used it.
//!
//! Fed about once a second. Time while the PC sleeps or is off is in neither
//! figure: no sample arrives then. Some PCs go on running for a while with their
//! screen off after they were sent to sleep; `asleep` says so, and that time is
//! sleep as well. Idle time counts from the last keyboard or
//! mouse input once that is `threshold` ago, so short pauses are not idle.
//! Kept per UTC day as plain spans; the page cuts them into the user's days.

use serde::{Deserialize, Serialize};

pub const KIND: &str = "pctime";
/// Days that are kept.
pub const KEEP_DAYS: i64 = 400;
const DAY_MS: i64 = 86_400_000;
/// A longer silence between two samples means the PC was asleep (or the clock was changed).
const GAP_MS: i64 = 10_000;

/// Start and end, epoch ms.
pub type Span = [i64; 2];

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Day {
    pub id: String,
    #[serde(default)]
    pub on: Vec<Span>,
    #[serde(default)]
    pub idle: Vec<Span>,
    /// Asleep between two samples, or since it was sent to sleep (1.1.74).
    #[serde(default)]
    pub sleep: Vec<Span>,
}

/// The record's id for the UTC day of `ms`: sorts by date.
pub fn day_id(ms: i64) -> String {
    format!("d{:06}", ms.div_euclid(DAY_MS))
}

/// The first id that is still kept at `ms`.
pub fn oldest_id(ms: i64) -> String {
    day_id(ms - KEEP_DAYS * DAY_MS)
}

fn extend(spans: &mut Vec<Span>, from: i64, to: i64) {
    match spans.last_mut() {
        Some(last) if from <= last[1] && to >= last[1] => last[1] = to,
        _ => spans.push([from, to]),
    }
}

#[derive(Debug, Default)]
pub struct PcTime {
    day: Day,
    last: Option<i64>,
    last_idle: u64,
    /// Awake time since the last input that is not idle time yet.
    pending: Vec<Span>,
    idle: bool,
    dirty: bool,
}

impl PcTime {
    /// Carry on with what was stored for today before a restart.
    pub fn resume(&mut self, stored: Day) {
        if self.day.on.is_empty() && self.day.idle.is_empty() {
            self.day = stored;
        }
    }

    /// One sample. Returns the finished record when a new UTC day began.
    pub fn feed(&mut self, now: i64, idle_ms: u64, threshold_ms: u64, asleep: bool) -> Option<Day> {
        let input = idle_ms < self.last_idle;
        self.last_idle = idle_ms;
        let last = self.last.replace(now);
        let mut finished = None;
        let id = day_id(now);
        if self.day.id != id {
            let old = std::mem::replace(&mut self.day, Day { id, ..Day::default() });
            if !old.id.is_empty() {
                finished = Some(old);
            }
        }
        if let Some(l) = last.filter(|l| now > *l && (asleep || now - l > GAP_MS)) {
            // asleep: neither on nor idle. Being idle before it goes on afterwards, until somebody is back
            extend(&mut self.day.sleep, l, now);
            self.dirty = true;
            if input {
                self.idle = false;
                self.pending.clear();
            }
            return finished;
        }
        let awake = last.filter(|l| (1..=GAP_MS).contains(&(now - l)));
        if input {
            // used again: what was idle ends at that moment, and short pauses are forgotten
            if let (true, Some(from)) = (self.idle, awake) {
                let at = (now - idle_ms as i64).clamp(from, now);
                if at > from {
                    extend(&mut self.day.idle, from, at);
                }
            }
            self.idle = false;
            self.pending.clear();
        }
        let from = awake?.min(now);
        self.dirty = true;
        extend(&mut self.day.on, from, now);
        if self.idle {
            extend(&mut self.day.idle, from, now);
        } else {
            let from = if input { (now - idle_ms as i64).clamp(from, now) } else { from };
            extend(&mut self.pending, from, now);
            let waited: i64 = self.pending.iter().map(|s| s[1] - s[0]).sum();
            if waited >= threshold_ms as i64 {
                self.idle = true;
                for s in std::mem::take(&mut self.pending) {
                    extend(&mut self.day.idle, s[0], s[1]);
                }
            }
        }
        finished
    }

    /// Today's record, when it changed since the last call.
    pub fn take_changed(&mut self) -> Option<Day> {
        std::mem::take(&mut self.dirty).then(|| self.day.clone())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const T0: i64 = 1_798_000_000_000 - 1_798_000_000_000 % DAY_MS + 8 * 3_600_000;
    const MIN: i64 = 60_000;

    /// Seconds with input at the given moments; everything else is untouched.
    fn run(p: &mut PcTime, from_s: i64, to_s: i64, inputs: &[i64], last_input: &mut i64) {
        for s in from_s..to_s {
            if inputs.contains(&s) {
                *last_input = s;
            }
            p.feed(T0 + s * 1000, ((s - *last_input) * 1000) as u64, MIN as u64, false);
        }
    }
    fn total(v: &[Span]) -> i64 {
        v.iter().map(|s| (s[1] - s[0]) / 1000).sum()
    }

    #[test]
    fn counts_idle_from_the_last_input_and_forgets_short_pauses() {
        let mut p = PcTime::default();
        let mut li = 0;
        // used at 0, 30 (short pause), 60; then nothing for five minutes; used again at 360
        run(&mut p, 0, 400, &[0, 30, 60, 360], &mut li);
        assert_eq!(p.day.on, vec![[T0, T0 + 399_000]]);
        assert_eq!(p.day.idle.len(), 1, "{:?}", p.day.idle);
        assert!((p.day.idle[0][0] - (T0 + 60_000)).abs() <= 1000);
        assert_eq!(p.day.idle[0][1], T0 + 360_000);
    }

    #[test]
    fn sleep_is_neither_on_nor_idle() {
        let mut p = PcTime::default();
        let mut li = 0;
        run(&mut p, 0, 200, &[0], &mut li);
        // asleep for two hours, still nobody there for a minute after it wakes
        run(&mut p, 7_400, 7_460, &[], &mut li);
        assert_eq!(p.day.on.len(), 2);
        assert_eq!(total(&p.day.on), 199 + 59);
        assert_eq!(total(&p.day.idle), 199 + 59);
        assert_eq!(p.day.sleep, vec![[T0 + 199_000, T0 + 7_400_000]]);
        // asleep before a pause became idle: the hours asleep do not make it idle
        let mut q = PcTime::default();
        let mut li = 0;
        run(&mut q, 0, 31, &[0], &mut li);
        run(&mut q, 7_200, 7_211, &[], &mut li);
        assert!(q.day.idle.is_empty());
    }

    #[test]
    fn idle_is_never_more_than_on_and_a_new_day_starts_a_new_record() {
        let mut p = PcTime::default();
        let mut li = 0;
        let midnight = 16 * 3600;
        let mut done = None;
        for s in midnight - 100..midnight + 100 {
            if s == midnight - 100 {
                li = s;
            }
            done = done.or(p.feed(T0 + s * 1000, ((s - li) * 1000) as u64, MIN as u64, false));
        }
        let old = done.expect("yesterday's record");
        assert_eq!(old.id, day_id(T0));
        assert_eq!(p.day.id, day_id(T0 + DAY_MS));
        assert_eq!(total(&old.on) + total(&p.day.on), 199);
        assert_eq!(total(&old.idle) + total(&p.day.idle), 199);
        assert!(day_id(T0) < day_id(T0 + DAY_MS) && oldest_id(T0) < day_id(T0));
    }

    #[test]
    fn a_restart_carries_on_and_only_changes_are_written() {
        let mut p = PcTime::default();
        assert!(p.take_changed().is_none());
        let stored = Day { id: day_id(T0), on: vec![[T0 - 5_000, T0 - 1_000]], idle: vec![], sleep: vec![] };
        p.resume(stored);
        p.feed(T0, 0, 60_000, false);
        p.feed(T0 + 1000, 0, 60_000, false);
        assert_eq!(p.take_changed().unwrap().on, vec![[T0 - 5_000, T0 - 1_000], [T0, T0 + 1000]]);
        assert!(p.take_changed().is_none());
        // the clock set back: nothing is counted twice
        p.feed(T0 - 50_000, 0, 60_000, false);
        assert!(p.take_changed().is_none());
    }

    #[test]
    fn a_pc_that_runs_on_with_its_screen_off_is_asleep_not_idle() {
        let mut p = PcTime::default();
        for s in 0..=600 {
            p.feed(T0 + s * 1000, (s * 1000) as u64, MIN as u64, false);
        }
        // sent to sleep after ten minutes, but its programs run on for an hour
        for s in 601..=4200 {
            p.feed(T0 + s * 1000, (s * 1000) as u64, MIN as u64, true);
        }
        // somebody is back
        for s in 4201..4260 {
            p.feed(T0 + s * 1000, ((s - 4201) * 1000) as u64, MIN as u64, false);
        }
        assert!((total(&p.day.idle) - 600).abs() <= 1, "{:?}", p.day.idle);
        assert_eq!(total(&p.day.sleep), 3600);
        assert!((total(&p.day.on) - 659).abs() <= 1, "{:?}", p.day.on);
    }
}
