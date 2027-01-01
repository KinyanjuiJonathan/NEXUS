// Which RustDesk connections are down (1.1.76). RustDesk tries most dropped connections again by itself, but
// gives up on a computer that stays offline. Its windows do not say so to other programs; its log does.
// Only the lines below are looked at, as they are written; nothing of the log is kept or sent anywhere.
// The wording is the same from RustDesk 1.3.9 to 1.5.5 (src/client.rs, src/client/io_loop.rs).
#![cfg_attr(not(windows), allow(dead_code))]

use std::collections::HashMap;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};

/// How long RustDesk has to be quiet about a connection before it counts as given up.
const QUIET: u64 = 40_000;
/// A failure belongs to the connections that were tried or lost this shortly before.
const NEAR: u64 = 40_000;

#[derive(Default)]
struct Link {
    /// The last time the log said anything about it.
    last: u64,
    down: bool,
    punched: bool,
    failed: bool,
    /// The other side ended it: that is not for NEXUS to undo.
    ended: bool,
}

/// Times are milliseconds on any clock that only goes forward.
#[derive(Default)]
pub struct Links {
    by_id: HashMap<String, Link>,
    reason: Option<u64>,
}

fn plain(id: &str) -> Option<String> {
    let id = id.trim();
    (id.len() >= 6 && id.len() <= 20 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')).then(|| id.to_string())
}

impl Links {
    /// NEXUS has just asked RustDesk to connect.
    pub fn asked(&mut self, id: &str, now: u64) {
        if let Some(id) = plain(id) {
            self.by_id.insert(id, Link { last: now, down: true, ..Link::default() });
        }
    }

    pub fn line(&mut self, line: &str, now: u64) {
        if let Some(id) = line.contains(" punch attempt with ").then(|| line.rsplit(", id: ").next()).flatten().and_then(plain) {
            let l = self.by_id.entry(id).or_default();
            (l.last, l.down, l.punched, l.ended) = (now, true, false, false);
        } else if let Some((_, rest)) = line.split_once("Hole Punched ") {
            if let Some(l) = rest.split(" = ").next().and_then(|id| self.by_id.get_mut(id.trim())) {
                (l.last, l.punched) = (now, true);
            }
        } else if line.contains(" used to establish ") {
            // it does not say which: the one that got furthest, or else every one that is being tried
            let trying = |l: &Link| l.down && now.saturating_sub(l.last) < NEAR;
            let sure = self.by_id.values().any(|l| trying(l) && l.punched);
            for l in self.by_id.values_mut().filter(|l| trying(l) && (l.punched || !sure)) {
                (l.last, l.down, l.failed, l.punched) = (now, false, false, false);
            }
        } else if line.contains("Received CloseReason from the controlled side") {
            self.reason = Some(now);
        } else if let Some(id) = line.split_once("Exit io_loop of id=").and_then(|(_, id)| plain(id)) {
            let ended = self.reason.take().is_some_and(|t| now.saturating_sub(t) < 3_000);
            self.by_id.insert(id, Link { last: now, down: true, ended, ..Link::default() });
        } else if line.contains("Connection closed: ") {
            for l in self.by_id.values_mut().filter(|l| l.down && !l.ended && now.saturating_sub(l.last) < NEAR) {
                (l.last, l.failed) = (now, true);
            }
        }
    }

    /// Down, and at least one try to get it back has failed.
    pub fn is_down(&self, id: &str) -> bool {
        self.by_id.get(id).is_some_and(|l| l.down && l.failed && !l.ended)
    }
    /// Down, and RustDesk is no longer trying.
    pub fn given_up(&self, id: &str, now: u64) -> bool {
        self.is_down(id) && self.by_id.get(id).is_some_and(|l| now.saturating_sub(l.last) >= QUIET)
    }
}

/// Reads what is added to RustDesk's current log.
#[derive(Default)]
pub struct Tail {
    file: Option<PathBuf>,
    at: u64,
    rest: Vec<u8>,
}

impl Tail {
    pub fn new_lines(&mut self, dir: &Path) -> Vec<String> {
        let first = self.file.is_none();
        if first {
            self.file = std::fs::read_dir(dir).ok().and_then(|d| d.flatten().map(|f| f.path()).find(|p| p.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.ends_with("_rCURRENT.log"))));
        }
        let Some(mut f) = self.file.as_ref().and_then(|p| std::fs::File::open(p).ok()) else {
            self.file = None;
            return Vec::new();
        };
        let len = f.metadata().map(|m| m.len()).unwrap_or(0);
        if first {
            self.at = len;
        } else if len < self.at {
            // a new day's file
            self.at = 0;
            self.rest.clear();
        }
        // after a long pause only the end matters
        self.at = self.at.max(len.saturating_sub(1 << 20));
        let mut new = Vec::new();
        if f.seek(SeekFrom::Start(self.at)).is_err() || f.take(1 << 20).read_to_end(&mut new).is_err() {
            return Vec::new();
        }
        self.at += new.len() as u64;
        self.rest.extend(new);
        let Some(end) = self.rest.iter().rposition(|b| *b == b'\n') else { return Vec::new() };
        let done: Vec<u8> = self.rest.drain(..=end).collect();
        String::from_utf8_lossy(&done).lines().map(str::to_string).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const A: &str = "101200301";
    const B: &str = "101200302";
    fn attempt(id: &str) -> String {
        format!("[2027-01-01 20:00:00.1 +03:00] INFO [src/client.rs:471] #1 UDP punch attempt with 10.0.0.5:5000, id: {id}")
    }
    const OFFLINE: &str = "ERROR [src/client.rs:3643] Connection closed: Remote desktop is offline(0)";
    const UP: &str = "INFO [src/client.rs:737] 212ms used to establish TCP connection with UDP punch";

    #[test]
    fn a_computer_that_stays_offline_is_given_up() {
        let mut l = Links::default();
        l.asked(A, 0);
        l.line(&attempt(A), 100);
        l.line(UP, 400);
        assert!(!l.is_down(A));
        l.line(&format!("DEBUG [src/client/io_loop.rs:321] Exit io_loop of id={A}"), 100_000);
        // lost, but nothing has failed yet
        assert!(!l.is_down(A) && !l.given_up(A, 900_000));
        for t in [101_000, 103_000, 107_000] {
            l.line(&attempt(A), t);
            l.line(OFFLINE, t + 50);
        }
        assert!(l.is_down(A) && !l.given_up(A, 120_000) && l.given_up(A, 150_000));
        l.line(&attempt(A), 151_000);
        l.line(UP, 151_500);
        assert!(!l.is_down(A) && !l.given_up(A, 900_000));
    }

    #[test]
    fn without_internet_no_attempt_is_logged_and_all_are_down() {
        let mut l = Links::default();
        for id in [A, B] {
            l.line(&format!("Exit io_loop of id={id}"), 1_000);
        }
        l.line("Connection closed: Failed to connect to rendezvous server: Please try later(0)", 3_000);
        assert!(l.given_up(A, 50_000) && l.given_up(B, 50_000));
    }

    #[test]
    fn ended_by_the_other_side_stays_ended() {
        let mut l = Links::default();
        l.line("INFO Received CloseReason from the controlled side: \"Closed manually by the peer\"", 1_000);
        l.line(&format!("Exit io_loop of id={A}"), 1_010);
        l.line(OFFLINE, 2_000);
        assert!(!l.is_down(A) && !l.given_up(A, 900_000));
    }

    #[test]
    fn one_coming_up_does_not_hide_another_that_is_offline() {
        let mut l = Links::default();
        l.asked(A, 0);
        l.asked(B, 0);
        l.line(&attempt(A), 10);
        l.line(&attempt(B), 20);
        l.line(&format!("UDP Hole Punched {B} = 1.2.3.4:5"), 30);
        l.line(UP, 40);
        l.line(OFFLINE, 50);
        assert!(l.is_down(A) && !l.is_down(B));
        // a connection that works is never touched by another's failure
        l.line(OFFLINE, 60);
        assert!(!l.given_up(B, 900_000));
    }

    #[test]
    fn only_what_is_new_is_read_and_a_new_file_from_its_start() {
        let dir = std::env::temp_dir().join(format!("nexus-rdlog-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("dir");
        let f = dir.join("rustdesk_rCURRENT.log");
        std::fs::write(&f, "old\n").expect("write");
        let mut t = Tail::default();
        assert!(t.new_lines(&dir).is_empty());
        std::fs::write(&f, "old\none\ntw").expect("write");
        assert_eq!(t.new_lines(&dir), vec!["one"]);
        std::fs::write(&f, "old\none\ntwo\n").expect("write");
        assert_eq!(t.new_lines(&dir), vec!["two"]);
        std::fs::write(&f, "new\n").expect("write");
        assert_eq!(t.new_lines(&dir), vec!["new"]);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
