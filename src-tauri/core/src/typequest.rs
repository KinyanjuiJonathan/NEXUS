//! NEXUS TypeQuest persistence: the typing game's saved state and its history of rounds.
//!
//! The game keeps its state as a handful of JSON documents (`tq_docs`): the
//! player's profile, per-key statistics, campaign progress, missions,
//! unlocked items, settings and a round that was left unfinished. Every
//! round that is played becomes one row of `tq_sessions`.
//!
//! A finished round changes several documents at once (experience, key
//! statistics, missions …). They are written together with the session row in
//! a single transaction, so a crash or power cut can never leave the profile
//! saying one thing and the history another.
//!
//! Nothing here touches the rest of the NEXUS data.

use std::collections::BTreeMap;

use rusqlite::{params, OptionalExtension, Row};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::{now_ms, ActivityEntry, Error, Result, Store};

/// Marks a TypeQuest export file.
pub const BUNDLE_APP: &str = "NEXUS TypeQuest";
/// Version of the export file layout.
pub const BUNDLE_FORMAT: i64 = 1;
/// No single document may grow past this (a guard against a runaway write, far above real use).
const MAX_DOC_BYTES: usize = 4 * 1024 * 1024;

fn yes() -> bool {
    true
}

/// One round of the game.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TqSession {
    pub id: String,
    pub started_at: i64,
    pub ended_at: i64,
    /// The calendar day it belongs to, in the user's home time zone (YYYY-MM-DD).
    pub day: String,
    /// Which game: "campaign", "race", "defender", "speed", "code" …
    pub mode: String,
    /// What exactly was played: a level, a test length, a language …
    #[serde(default)]
    pub variant: String,
    /// Time spent typing; pauses are not included.
    pub duration_ms: i64,
    /// Words per minute, five characters to a word, correct characters only.
    pub wpm: f64,
    /// Words per minute counting every character typed.
    #[serde(default)]
    pub raw_wpm: f64,
    /// Share of keystrokes that were right, 0 to 100. A mistake counts even when it was corrected.
    pub accuracy: f64,
    /// Evenness of the typing rhythm, 0 to 100.
    #[serde(default)]
    pub consistency: f64,
    /// Correct characters.
    pub chars: i64,
    pub keystrokes: i64,
    pub errors: i64,
    #[serde(default)]
    pub words: i64,
    #[serde(default)]
    pub max_combo: i64,
    #[serde(default)]
    pub score: i64,
    #[serde(default)]
    pub xp: i64,
    #[serde(default)]
    pub coins: i64,
    /// False when the round was abandoned part-way.
    #[serde(default = "yes")]
    pub completed: bool,
    /// False when the round does not count towards records (abandoned, or typed with help).
    #[serde(default = "yes")]
    pub counted: bool,
    /// Per-key figures, speed over time and the mistakes of this round. Left out of lists; read with one session.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub detail: Option<Value>,
}

/// What was practised on one day.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TqDay {
    pub day: String,
    pub sessions: i64,
    pub duration_ms: i64,
    pub chars: i64,
    pub keystrokes: i64,
    pub errors: i64,
    pub words: i64,
    /// Best counted speed of the day.
    pub best_wpm: f64,
    /// Average speed, weighted by the time each round took.
    pub avg_wpm: f64,
    /// Share of the day's keystrokes that were right, 0 to 100.
    pub accuracy: f64,
    pub xp: i64,
}

/// The whole game, as written to an export file.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TqBundle {
    pub app: String,
    pub format: i64,
    pub exported_at: i64,
    #[serde(default)]
    pub docs: BTreeMap<String, Value>,
    #[serde(default)]
    pub sessions: Vec<TqSession>,
}

/// What the NEXUS dashboard shows about the game.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TqSummary {
    /// The documents the dashboard reads (profile, missions, settings, campaign).
    pub docs: BTreeMap<String, Value>,
    /// The last days that had any practice, oldest first.
    pub days: Vec<TqDay>,
    /// The most recent round.
    pub last: Option<TqSession>,
    pub total_sessions: i64,
}

const SUMMARY_DOCS: [&str; 4] = ["profile", "missions", "settings", "campaign"];

const COLUMNS: &str = "id, started_at, ended_at, day, mode, variant, duration_ms, wpm, raw_wpm, accuracy, consistency, \
     chars, keystrokes, errors, words, max_combo, score, xp, coins, completed, counted";

fn valid_key(key: &str) -> bool {
    !key.is_empty() && key.len() <= 64 && key.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || matches!(b, b'_' | b'-' | b'.' | b':'))
}

fn valid_day(day: &str) -> bool {
    let b = day.as_bytes();
    b.len() == 10 && b[4] == b'-' && b[7] == b'-' && b.iter().enumerate().all(|(i, c)| i == 4 || i == 7 || c.is_ascii_digit())
}

fn check_session(s: &TqSession) -> Result<()> {
    let bad = |what: &str| Err(Error::Invalid(format!("this round cannot be saved: {what}")));
    if s.id.trim().is_empty() || s.id.len() > 80 {
        return bad("it has no id");
    }
    if s.mode.trim().is_empty() || s.mode.len() > 40 || s.variant.len() > 120 {
        return bad("its game mode is missing");
    }
    if !valid_day(&s.day) {
        return bad("its day is not a date");
    }
    if s.ended_at < s.started_at || s.duration_ms < 0 {
        return bad("it ends before it starts");
    }
    for (name, v, max) in [("speed", s.wpm, 500.0), ("raw speed", s.raw_wpm, 600.0), ("accuracy", s.accuracy, 100.0), ("consistency", s.consistency, 100.0)] {
        if !v.is_finite() || v < 0.0 || v > max {
            return bad(&format!("its {name} is out of range"));
        }
    }
    if s.chars < 0 || s.keystrokes < 0 || s.errors < 0 || s.words < 0 || s.max_combo < 0 || s.xp < 0 || s.coins < 0 {
        return bad("it has a negative count");
    }
    Ok(())
}

fn check_doc(key: &str, value: &Value) -> Result<String> {
    if !valid_key(key) {
        return Err(Error::Invalid(format!("'{key}' is not a valid TypeQuest document name")));
    }
    let text = value.to_string();
    if text.len() > MAX_DOC_BYTES {
        return Err(Error::Invalid(format!("the TypeQuest document '{key}' is too large to save")));
    }
    Ok(text)
}

fn row_to_session(r: &Row) -> rusqlite::Result<TqSession> {
    Ok(TqSession {
        id: r.get(0)?,
        started_at: r.get(1)?,
        ended_at: r.get(2)?,
        day: r.get(3)?,
        mode: r.get(4)?,
        variant: r.get(5)?,
        duration_ms: r.get(6)?,
        wpm: r.get(7)?,
        raw_wpm: r.get(8)?,
        accuracy: r.get(9)?,
        consistency: r.get(10)?,
        chars: r.get(11)?,
        keystrokes: r.get(12)?,
        errors: r.get(13)?,
        words: r.get(14)?,
        max_combo: r.get(15)?,
        score: r.get(16)?,
        xp: r.get(17)?,
        coins: r.get(18)?,
        completed: r.get::<_, i64>(19)? != 0,
        counted: r.get::<_, i64>(20)? != 0,
        detail: None,
    })
}

fn insert_session(conn: &rusqlite::Connection, s: &TqSession) -> Result<()> {
    check_session(s)?;
    let detail = match &s.detail {
        Some(v) if !v.is_null() => v.to_string(),
        _ => "{}".to_string(),
    };
    if detail.len() > MAX_DOC_BYTES {
        return Err(Error::Invalid("the detail of this round is too large to save".into()));
    }
    conn.execute(
        r#"INSERT INTO tq_sessions (id, started_at, ended_at, day, mode, variant, duration_ms, wpm, raw_wpm, accuracy, consistency,
             chars, keystrokes, errors, words, max_combo, score, xp, coins, completed, counted, detail)
           VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22)
           ON CONFLICT(id) DO UPDATE SET
             started_at=excluded.started_at, ended_at=excluded.ended_at, day=excluded.day, mode=excluded.mode,
             variant=excluded.variant, duration_ms=excluded.duration_ms, wpm=excluded.wpm, raw_wpm=excluded.raw_wpm,
             accuracy=excluded.accuracy, consistency=excluded.consistency, chars=excluded.chars,
             keystrokes=excluded.keystrokes, errors=excluded.errors, words=excluded.words, max_combo=excluded.max_combo,
             score=excluded.score, xp=excluded.xp, coins=excluded.coins, completed=excluded.completed,
             counted=excluded.counted, detail=excluded.detail"#,
        params![
            s.id, s.started_at, s.ended_at, s.day, s.mode, s.variant, s.duration_ms, s.wpm, s.raw_wpm, s.accuracy,
            s.consistency, s.chars, s.keystrokes, s.errors, s.words, s.max_combo, s.score, s.xp, s.coins,
            s.completed as i64, s.counted as i64, detail
        ],
    )?;
    Ok(())
}

fn put_doc(conn: &rusqlite::Connection, key: &str, value: &Value, now: i64) -> Result<()> {
    let text = check_doc(key, value)?;
    conn.execute(
        "INSERT INTO tq_docs (key, value, updated_at) VALUES (?1, ?2, ?3)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        params![key, text, now],
    )?;
    Ok(())
}

impl Store {
    // ------------------------------------------------------------ documents

    /// Every saved document of the game, by key.
    pub fn tq_docs(&self) -> Result<BTreeMap<String, Value>> {
        let mut stmt = self.conn.prepare("SELECT key, value FROM tq_docs")?;
        let mut out = BTreeMap::new();
        for row in stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))? {
            let (k, v) = row?;
            // A document that cannot be read is left out rather than failing the whole load;
            // the game then starts that part afresh and the stored text stays where it is until overwritten.
            if let Ok(v) = serde_json::from_str::<Value>(&v) {
                out.insert(k, v);
            }
        }
        Ok(out)
    }

    pub fn tq_doc(&self, key: &str) -> Result<Option<Value>> {
        let v: Option<String> = self.conn.query_row("SELECT value FROM tq_docs WHERE key = ?1", [key], |r| r.get(0)).optional()?;
        Ok(v.and_then(|s| serde_json::from_str(&s).ok()))
    }

    /// Save documents, a round and its history entries together: all of it or none of it.
    pub fn tq_commit(&mut self, session: Option<&TqSession>, docs: &BTreeMap<String, Value>, activity: &[ActivityEntry]) -> Result<()> {
        // check everything before anything is written
        if let Some(s) = session {
            check_session(s)?;
        }
        for (k, v) in docs {
            check_doc(k, v)?;
        }
        for a in activity {
            if a.title.trim().is_empty() || a.kind.trim().is_empty() {
                return Err(Error::Invalid("activity entries need a kind and a title".into()));
            }
        }
        let now = now_ms();
        let tx = self.conn.transaction()?;
        if let Some(s) = session {
            insert_session(&tx, s)?;
        }
        for (k, v) in docs {
            put_doc(&tx, k, v, now)?;
        }
        for a in activity {
            tx.execute(
                "INSERT OR REPLACE INTO activity_log (id, at, kind, title, detail, ref_id) VALUES (?1,?2,?3,?4,?5,?6)",
                params![a.id, a.at, a.kind, a.title, a.detail, a.ref_id],
            )?;
        }
        tx.commit()?;
        Ok(())
    }

    // ------------------------------------------------------------ rounds

    /// Rounds since `since`, newest first, without their detail.
    pub fn tq_sessions(&self, since: i64, limit: i64, mode: Option<&str>) -> Result<Vec<TqSession>> {
        let sql = format!(
            "SELECT {COLUMNS} FROM tq_sessions WHERE started_at >= ?1 AND (?2 IS NULL OR mode = ?2) ORDER BY started_at DESC LIMIT ?3"
        );
        let mut stmt = self.conn.prepare(&sql)?;
        let rows = stmt.query_map(params![since, mode, limit.max(0)], row_to_session)?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    /// One round with its detail.
    pub fn tq_session(&self, id: &str) -> Result<Option<TqSession>> {
        let sql = format!("SELECT {COLUMNS}, detail FROM tq_sessions WHERE id = ?1");
        let found = self
            .conn
            .query_row(&sql, [id], |r| {
                let mut s = row_to_session(r)?;
                let detail: String = r.get(21)?;
                s.detail = serde_json::from_str(&detail).ok();
                Ok(s)
            })
            .optional()?;
        Ok(found)
    }

    /// The fastest counted, completed rounds of one game (and, when given, one variant of it).
    pub fn tq_top(&self, mode: &str, variant: Option<&str>, limit: i64) -> Result<Vec<TqSession>> {
        let sql = format!(
            "SELECT {COLUMNS} FROM tq_sessions WHERE mode = ?1 AND (?2 IS NULL OR variant = ?2) AND counted = 1 AND completed = 1 \
             ORDER BY wpm DESC, accuracy DESC, started_at ASC LIMIT ?3"
        );
        let mut stmt = self.conn.prepare(&sql)?;
        let rows = stmt.query_map(params![mode, variant, limit.max(0)], row_to_session)?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    pub fn tq_session_count(&self) -> Result<i64> {
        Ok(self.conn.query_row("SELECT COUNT(*) FROM tq_sessions", [], |r| r.get(0))?)
    }

    /// Totals per day from `since_day` (YYYY-MM-DD) on, oldest first. Days without practice are not listed.
    pub fn tq_days(&self, since_day: &str) -> Result<Vec<TqDay>> {
        let mut stmt = self.conn.prepare(
            r#"SELECT day, COUNT(*), SUM(duration_ms), SUM(chars), SUM(keystrokes), SUM(errors), SUM(words),
                      MAX(CASE WHEN counted = 1 THEN wpm ELSE 0 END),
                      CASE WHEN SUM(duration_ms) > 0 THEN SUM(wpm * duration_ms) / SUM(duration_ms) ELSE 0 END,
                      CASE WHEN SUM(keystrokes) > 0 THEN 100.0 * (SUM(keystrokes) - SUM(errors)) / SUM(keystrokes) ELSE 0 END,
                      SUM(xp)
               FROM tq_sessions WHERE day >= ?1 GROUP BY day ORDER BY day"#,
        )?;
        let rows = stmt.query_map([since_day], |r| {
            Ok(TqDay {
                day: r.get(0)?,
                sessions: r.get(1)?,
                duration_ms: r.get(2)?,
                chars: r.get(3)?,
                keystrokes: r.get(4)?,
                errors: r.get(5)?,
                words: r.get(6)?,
                best_wpm: r.get(7)?,
                avg_wpm: r.get(8)?,
                accuracy: r.get::<_, f64>(9)?.clamp(0.0, 100.0),
                xp: r.get(10)?,
            })
        })?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    /// What the NEXUS dashboard needs, in one read.
    pub fn tq_summary(&self, since_day: &str) -> Result<TqSummary> {
        let mut docs = BTreeMap::new();
        for key in SUMMARY_DOCS {
            if let Some(v) = self.tq_doc(key)? {
                docs.insert(key.to_string(), v);
            }
        }
        Ok(TqSummary {
            docs,
            days: self.tq_days(since_day)?,
            last: self.tq_sessions(0, 1, None)?.into_iter().next(),
            total_sessions: self.tq_session_count()?,
        })
    }

    // ------------------------------------------------------------ export, restore, reset

    /// True when the game has never been played or set up on this database.
    pub fn tq_is_empty(&self) -> Result<bool> {
        let docs: i64 = self.conn.query_row("SELECT COUNT(*) FROM tq_docs", [], |r| r.get(0))?;
        Ok(docs == 0 && self.tq_session_count()? == 0)
    }

    /// Everything the game has saved.
    pub fn tq_export(&self) -> Result<TqBundle> {
        let sql = format!("SELECT {COLUMNS}, detail FROM tq_sessions ORDER BY started_at");
        let mut stmt = self.conn.prepare(&sql)?;
        let sessions = stmt
            .query_map([], |r| {
                let mut s = row_to_session(r)?;
                let detail: String = r.get(21)?;
                s.detail = serde_json::from_str(&detail).ok();
                Ok(s)
            })?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        Ok(TqBundle { app: BUNDLE_APP.into(), format: BUNDLE_FORMAT, exported_at: now_ms(), docs: self.tq_docs()?, sessions })
    }

    /// Replace the game's saved state with an export. Either all of it is put in place or nothing changes.
    pub fn tq_import(&mut self, bundle: &TqBundle) -> Result<()> {
        if bundle.app != BUNDLE_APP {
            return Err(Error::Invalid("that file is not a TypeQuest export".into()));
        }
        if bundle.format > BUNDLE_FORMAT {
            return Err(Error::Invalid("that TypeQuest export was made by a newer version of NEXUS. Please update NEXUS.".into()));
        }
        for s in &bundle.sessions {
            check_session(s)?;
        }
        for (k, v) in &bundle.docs {
            check_doc(k, v)?;
        }
        let now = now_ms();
        let tx = self.conn.transaction()?;
        tx.execute("DELETE FROM tq_sessions", [])?;
        tx.execute("DELETE FROM tq_docs", [])?;
        for s in &bundle.sessions {
            insert_session(&tx, s)?;
        }
        for (k, v) in &bundle.docs {
            put_doc(&tx, k, v, now)?;
        }
        tx.commit()?;
        Ok(())
    }

    /// Forget all game progress. The rest of NEXUS is untouched.
    pub fn tq_reset(&mut self) -> Result<()> {
        let tx = self.conn.transaction()?;
        tx.execute("DELETE FROM tq_sessions", [])?;
        tx.execute("DELETE FROM tq_docs", [])?;
        tx.commit()?;
        Ok(())
    }
}
