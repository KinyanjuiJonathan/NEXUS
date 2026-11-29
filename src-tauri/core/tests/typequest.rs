//! TypeQuest persistence: the v6 migration leaves existing data alone, rounds
//! and documents are saved together, and game progress can be exported,
//! restored and reset without touching the rest of NEXUS.

use std::collections::BTreeMap;

use nexus_core::typequest::{BUNDLE_APP, BUNDLE_FORMAT};
use nexus_core::*;
use serde_json::{json, Value};

fn session(id: &str, started_at: i64, mode: &str, wpm: f64) -> TqSession {
    TqSession {
        id: id.into(),
        started_at,
        ended_at: started_at + 60_000,
        day: "2026-11-28".into(),
        mode: mode.into(),
        variant: "60".into(),
        duration_ms: 60_000,
        wpm,
        raw_wpm: wpm + 2.0,
        accuracy: 96.0,
        consistency: 71.0,
        chars: (wpm * 5.0) as i64,
        keystrokes: 300,
        errors: 12,
        words: wpm as i64,
        max_combo: 44,
        score: 1200,
        xp: 80,
        coins: 6,
        completed: true,
        counted: true,
        detail: Some(json!({ "keys": { "b": { "h": 9, "m": 3 } }, "timeline": [40, 44, 47] })),
    }
}

fn docs(pairs: &[(&str, Value)]) -> BTreeMap<String, Value> {
    pairs.iter().map(|(k, v)| (k.to_string(), v.clone())).collect()
}

fn task(id: &str, title: &str) -> Task {
    Task {
        id: id.into(),
        title: title.into(),
        notes: String::new(),
        priority: "high".into(),
        category_id: "work".into(),
        status: "todo".into(),
        due_at: Some(1_800_000_000_000),
        due_tz: Some("Africa/Nairobi".into()),
        estimate_min: Some(45),
        spent_ms: 0,
        sort_order: 0.0,
        recurrence: None,
        reminders: vec![15],
        subtasks: vec![],
        completed_at: None,
        archived_at: None,
        deleted_at: None,
        created_at: 1,
        updated_at: 1,
    }
}

/// A database exactly as NEXUS 1.1.29 (schema v5) left it, with data in every table a user would have.
fn v5_database(path: &std::path::Path) {
    let mut conn = rusqlite::Connection::open(path).unwrap();
    for (i, sql) in migrations::MIGRATIONS[..5].iter().enumerate() {
        let tx = conn.transaction().unwrap();
        tx.execute_batch(sql).unwrap();
        tx.pragma_update(None, "user_version", i as i64 + 1).unwrap();
        tx.commit().unwrap();
    }
    conn.execute(
        "INSERT INTO tasks (id, title, priority, category_id, status, spent_ms, created_at, updated_at) VALUES ('t1','Quarterly report','high','work','in_progress',5400000,1,1)",
        [],
    )
    .unwrap();
    conn.execute("INSERT INTO subtasks (id, task_id, title, done, sort_order) VALUES ('s1','t1','Outline',1,0)", []).unwrap();
    conn.execute(
        "INSERT INTO events (id, title, start_at, end_at, tz, task_id, created_at, updated_at, fixed, sched) VALUES ('e1','Client call',1000,2000,'America/Chicago',NULL,1,1,1,NULL)",
        [],
    )
    .unwrap();
    conn.execute("INSERT INTO settings (key, value, updated_at) VALUES ('theme','\"dark\"',1), ('idleMinutes','3',1)", []).unwrap();
    conn.execute("INSERT INTO work_sessions (id, started_at, ended_at, pauses, note, created_at, updated_at) VALUES ('w1',1000,NULL,'[]','',1000,1000)", []).unwrap();
    conn.execute("INSERT INTO activity_log (id, at, kind, title, detail, ref_id) VALUES ('a1',5,'clock_in','Clocked in','','w1')", []).unwrap();
    conn.execute("INSERT INTO records (kind, id, data, updated_at) VALUES ('account','acc1','{\"id\":\"acc1\",\"name\":\"Upwork\",\"taxPct\":16}',1)", []).unwrap();
    conn.execute("INSERT INTO reminders (id, owner_kind, owner_id, title, body, fire_at, created_at) VALUES ('r1','task','t1','Due','',9000000000000,1)", []).unwrap();
    conn.execute("INSERT INTO app_meta (key, value) VALUES ('last_auto_backup','123')", []).unwrap();
}

#[test]
fn the_v6_migration_adds_the_game_tables_and_changes_nothing_else() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("nexus.db");
    v5_database(&path);

    let s = Store::open(&path).unwrap();
    assert_eq!(migrations::LATEST, 6, "this test describes the step from schema 5 to 6");
    assert_eq!(s.schema_version().unwrap(), 6);
    assert!(s.quick_check().unwrap());

    // a copy of the database as it was is in the backups folder
    let backups: Vec<String> = std::fs::read_dir(dir.path().join("backups")).unwrap().map(|e| e.unwrap().file_name().to_string_lossy().to_string()).collect();
    assert_eq!(backups.len(), 1);
    assert!(backups[0].starts_with("nexus-pre-v6-"), "{backups:?}");
    let before = rusqlite::Connection::open(dir.path().join("backups").join(&backups[0])).unwrap();
    assert_eq!(before.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0)).unwrap(), 5);
    assert_eq!(before.query_row("SELECT COUNT(*) FROM tasks", [], |r| r.get::<_, i64>(0)).unwrap(), 1);

    // every piece of existing data is exactly as it was
    let snap = s.load_snapshot().unwrap();
    assert_eq!(snap.tasks.len(), 1);
    assert_eq!(snap.tasks[0].title, "Quarterly report");
    assert_eq!(snap.tasks[0].spent_ms, 5_400_000);
    assert_eq!(snap.tasks[0].subtasks.len(), 1);
    assert_eq!(snap.events[0].title, "Client call");
    assert_eq!(snap.events[0].fixed, Some(true));
    assert_eq!(snap.settings["theme"], json!("dark"));
    assert_eq!(snap.settings["idleMinutes"], json!(3));
    assert_eq!(snap.work_sessions.len(), 1);
    assert_eq!(snap.work_sessions[0].ended_at, None);
    assert_eq!(s.list_activity(0, 10).unwrap().len(), 1);
    assert_eq!(snap.categories.len(), 4);
    assert_eq!(s.list_records("account").unwrap()[0]["taxPct"], json!(16));
    assert_eq!(s.upcoming_reminders(0, 10).unwrap().len(), 1);
    assert_eq!(s.get_meta("last_auto_backup").unwrap().as_deref(), Some("123"));

    // the game starts empty
    assert!(s.tq_is_empty().unwrap());
    assert!(s.tq_docs().unwrap().is_empty());
    assert!(s.tq_sessions(0, 100, None).unwrap().is_empty());
    assert!(s.tq_days("0000-00-00").unwrap().is_empty());

    // opening again does not migrate or back up a second time
    drop(s);
    let again = Store::open(&path).unwrap();
    assert_eq!(again.schema_version().unwrap(), 6);
    assert_eq!(std::fs::read_dir(dir.path().join("backups")).unwrap().count(), 1);
}

#[test]
fn a_round_and_its_documents_are_saved_together_and_survive_reopening() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("nexus.db");
    {
        let mut s = Store::open(&path).unwrap();
        let entry = ActivityEntry { id: "tq-1".into(), at: 1_000, kind: "typing_session".into(), title: "TypeQuest · Speed test".into(), detail: "62 WPM · 96%".into(), ref_id: Some("s1".into()) };
        s.tq_commit(
            Some(&session("s1", 1_000, "speed", 62.0)),
            &docs(&[("profile", json!({ "xp": 80, "coins": 6 })), ("keys", json!({ "b": { "h": 9, "m": 3 } }))]),
            &[entry],
        )
        .unwrap();
        // documents alone (settings changed, nothing played)
        s.tq_commit(None, &docs(&[("settings", json!({ "sfx": 0.6 }))]), &[]).unwrap();
        // saving a document again replaces it
        s.tq_commit(None, &docs(&[("profile", json!({ "xp": 95, "coins": 6 }))]), &[]).unwrap();
    }
    let s = Store::open(&path).unwrap();
    let saved = s.tq_docs().unwrap();
    assert_eq!(saved.len(), 3);
    assert_eq!(saved["profile"], json!({ "xp": 95, "coins": 6 }));
    assert_eq!(s.tq_doc("settings").unwrap(), Some(json!({ "sfx": 0.6 })));
    assert_eq!(s.tq_doc("nothing").unwrap(), None);

    // lists leave the detail out; one round carries it
    let list = s.tq_sessions(0, 10, None).unwrap();
    assert_eq!(list.len(), 1);
    assert_eq!(list[0].detail, None);
    assert_eq!(list[0].wpm, 62.0);
    assert!(list[0].completed && list[0].counted);
    let full = s.tq_session("s1").unwrap().unwrap();
    assert_eq!(full.detail.unwrap()["keys"]["b"]["m"], json!(3));
    assert!(s.tq_session("missing").unwrap().is_none());

    // the round shows up in the NEXUS history
    let log = s.list_activity(0, 10).unwrap();
    assert_eq!(log.len(), 1);
    assert_eq!(log[0].kind, "typing_session");
    assert_eq!(log[0].ref_id.as_deref(), Some("s1"));
}

#[test]
fn nothing_is_saved_when_any_part_of_a_commit_is_invalid() {
    let mut s = Store::open_in_memory().unwrap();
    s.tq_commit(None, &docs(&[("profile", json!({ "xp": 10 }))]), &[]).unwrap();

    // a bad document name
    let bad_doc = s.tq_commit(Some(&session("s1", 1_000, "race", 50.0)), &docs(&[("profile", json!({ "xp": 999 })), ("Bad Key!", json!(1))]), &[]);
    assert!(bad_doc.is_err());
    // a bad round
    let mut broken = session("s2", 1_000, "race", 50.0);
    broken.accuracy = 140.0;
    assert!(s.tq_commit(Some(&broken), &docs(&[("profile", json!({ "xp": 999 }))]), &[]).is_err());
    // a bad history entry
    let no_title = ActivityEntry { id: "x".into(), at: 1, kind: "typing_session".into(), title: "  ".into(), detail: String::new(), ref_id: None };
    assert!(s.tq_commit(Some(&session("s3", 1_000, "race", 50.0)), &docs(&[("profile", json!({ "xp": 999 }))]), &[no_title]).is_err());

    assert_eq!(s.tq_doc("profile").unwrap(), Some(json!({ "xp": 10 })), "the profile is as it was");
    assert_eq!(s.tq_session_count().unwrap(), 0, "no round was saved");
    assert!(s.list_activity(0, 10).unwrap().is_empty());
}

#[test]
fn rounds_that_make_no_sense_are_refused() {
    let mut s = Store::open_in_memory().unwrap();
    let none = BTreeMap::new();
    let mut check = |edit: &dyn Fn(&mut TqSession)| {
        let mut x = session("s", 1_000, "speed", 50.0);
        edit(&mut x);
        s.tq_commit(Some(&x), &none, &[]).is_err()
    };
    assert!(check(&|x| x.id = " ".into()));
    assert!(check(&|x| x.mode = String::new()));
    assert!(check(&|x| x.day = "28 November".into()));
    assert!(check(&|x| x.day = "2026-11-2x".into()));
    assert!(check(&|x| x.ended_at = x.started_at - 1));
    assert!(check(&|x| x.duration_ms = -5));
    assert!(check(&|x| x.wpm = f64::NAN));
    assert!(check(&|x| x.wpm = 900.0));
    assert!(check(&|x| x.accuracy = -1.0));
    assert!(check(&|x| x.errors = -1));
    assert!(!check(&|_| {}), "a normal round is accepted");
}

#[test]
fn rounds_are_listed_ranked_and_totalled_by_day() {
    let mut s = Store::open_in_memory().unwrap();
    let none = BTreeMap::new();
    let mut a = session("a", 1_000, "speed", 40.0);
    a.day = "2026-11-27".into();
    let mut b = session("b", 2_000, "speed", 60.0);
    b.duration_ms = 180_000; // three minutes at 60
    b.keystrokes = 900;
    b.errors = 18;
    let mut c = session("c", 3_000, "race", 80.0);
    c.counted = false; // typed with help: never a record
    let mut d = session("d", 4_000, "speed", 70.0);
    d.variant = "15".into();
    d.completed = false; // abandoned
    for x in [&a, &b, &c, &d] {
        s.tq_commit(Some(x), &none, &[]).unwrap();
    }

    // newest first, limited, filtered by game and by time
    let ids = |v: Vec<TqSession>| v.into_iter().map(|x| x.id).collect::<Vec<_>>();
    assert_eq!(ids(s.tq_sessions(0, 10, None).unwrap()), vec!["d", "c", "b", "a"]);
    assert_eq!(ids(s.tq_sessions(0, 2, None).unwrap()), vec!["d", "c"]);
    assert_eq!(ids(s.tq_sessions(0, 10, Some("race")).unwrap()), vec!["c"]);
    assert_eq!(ids(s.tq_sessions(2_500, 10, None).unwrap()), vec!["d", "c"]);
    assert_eq!(s.tq_session_count().unwrap(), 4);

    // personal bests: only finished rounds that count
    assert_eq!(ids(s.tq_top("speed", None, 10).unwrap()), vec!["b", "a"]);
    assert_eq!(ids(s.tq_top("speed", Some("60"), 1).unwrap()), vec!["b"]);
    assert!(s.tq_top("race", None, 10).unwrap().is_empty());
    assert!(s.tq_top("speed", Some("15"), 10).unwrap().is_empty());

    let days = s.tq_days("2026-11-01").unwrap();
    assert_eq!(days.iter().map(|d| d.day.as_str()).collect::<Vec<_>>(), vec!["2026-11-27", "2026-11-28"]);
    let today = &days[1];
    assert_eq!(today.sessions, 3);
    assert_eq!(today.duration_ms, 180_000 + 60_000 + 60_000);
    assert_eq!(today.best_wpm, 70.0, "the best speed ignores the round that does not count");
    // speed averaged by time: (60 × 3 min + 80 × 1 min + 70 × 1 min) / 5 min
    assert!((today.avg_wpm - 66.0).abs() < 1e-9, "{}", today.avg_wpm);
    // accuracy from the keystrokes themselves: 1500 keystrokes, 42 wrong
    assert!((today.accuracy - 97.2).abs() < 1e-9, "{}", today.accuracy);
    assert_eq!(today.xp, 240);
    assert_eq!(s.tq_days("2026-11-28").unwrap().len(), 1);

    // the dashboard summary
    s.tq_commit(None, &docs(&[("profile", json!({ "xp": 1 })), ("keys", json!({ "big": true })), ("missions", json!([]))]), &[]).unwrap();
    let sum = s.tq_summary("2026-11-28").unwrap();
    assert_eq!(sum.total_sessions, 4);
    assert_eq!(sum.last.unwrap().id, "d");
    assert_eq!(sum.days.len(), 1);
    assert!(sum.docs.contains_key("profile") && sum.docs.contains_key("missions"));
    assert!(!sum.docs.contains_key("keys"), "the large key statistics are not part of the summary");
}

#[test]
fn game_progress_can_be_exported_restored_and_reset_on_its_own() {
    let mut s = Store::open_in_memory().unwrap();
    s.upsert_task(&task("t1", "Stays put")).unwrap();
    s.set_setting("theme", &json!("light")).unwrap();
    s.tq_commit(Some(&session("s1", 1_000, "campaign", 33.0)), &docs(&[("profile", json!({ "xp": 500, "level": 4 })), ("campaign", json!({ "w1-1": 3 }))]), &[]).unwrap();
    s.tq_commit(Some(&session("s2", 2_000, "zen", 28.0)), &BTreeMap::new(), &[]).unwrap();

    let bundle = s.tq_export().unwrap();
    assert_eq!(bundle.app, BUNDLE_APP);
    assert_eq!(bundle.format, BUNDLE_FORMAT);
    assert_eq!(bundle.sessions.len(), 2);
    assert!(bundle.sessions[0].detail.is_some(), "the export carries each round's detail");
    let text = serde_json::to_string(&bundle).unwrap();

    // progress made after the export is replaced by the restore, and only the game is touched
    s.tq_commit(Some(&session("s3", 3_000, "race", 71.0)), &docs(&[("profile", json!({ "xp": 900, "level": 6 })), ("records", json!({ "race": 71 }))]), &[]).unwrap();
    s.tq_import(&serde_json::from_str(&text).unwrap()).unwrap();
    assert_eq!(s.tq_session_count().unwrap(), 2);
    assert_eq!(s.tq_doc("profile").unwrap(), Some(json!({ "xp": 500, "level": 4 })));
    assert_eq!(s.tq_doc("records").unwrap(), None, "a document that was not in the export is gone");
    assert_eq!(s.tq_session("s1").unwrap().unwrap().detail.unwrap()["timeline"], json!([40, 44, 47]));
    assert_eq!(s.list_tasks().unwrap().len(), 1);
    assert_eq!(s.get_setting("theme").unwrap(), Some(json!("light")));

    // files that are not a TypeQuest export, or come from a newer version, are refused and change nothing
    let mut other = bundle.clone();
    other.app = "Something else".into();
    assert!(s.tq_import(&other).is_err());
    let mut newer = bundle.clone();
    newer.format = BUNDLE_FORMAT + 1;
    assert!(s.tq_import(&newer).is_err());
    let mut broken = bundle.clone();
    broken.sessions[1].accuracy = 250.0;
    assert!(s.tq_import(&broken).is_err());
    assert_eq!(s.tq_session_count().unwrap(), 2);
    assert_eq!(s.tq_doc("profile").unwrap(), Some(json!({ "xp": 500, "level": 4 })));

    // reset forgets the game and nothing else
    s.tq_reset().unwrap();
    assert!(s.tq_is_empty().unwrap());
    assert_eq!(s.list_tasks().unwrap().len(), 1);
    assert_eq!(s.get_setting("theme").unwrap(), Some(json!("light")));
}

#[test]
fn the_nexus_export_carries_the_game_and_older_exports_leave_it_alone() {
    let mut s = Store::open_in_memory().unwrap();
    s.upsert_task(&task("t1", "Report")).unwrap();

    // never played: the export has no game section at all
    let plain = s.export_bundle().unwrap();
    assert!(plain.typequest.is_none());
    let plain_text = serde_json::to_string(&plain).unwrap();
    assert!(!plain_text.contains("typequest"));

    s.tq_commit(Some(&session("s1", 1_000, "speed", 55.0)), &docs(&[("profile", json!({ "xp": 120 }))]), &[]).unwrap();
    let with_game = serde_json::to_string(&s.export_bundle().unwrap()).unwrap();
    assert!(with_game.contains("\"typequest\""));

    // importing an export from before the game existed keeps the game as it is
    s.import_bundle(&serde_json::from_str(&plain_text).unwrap()).unwrap();
    assert_eq!(s.tq_session_count().unwrap(), 1);
    assert_eq!(s.tq_doc("profile").unwrap(), Some(json!({ "xp": 120 })));
    assert_eq!(s.list_tasks().unwrap().len(), 1);

    // importing one that has the game restores it too
    let mut fresh = Store::open_in_memory().unwrap();
    fresh.tq_commit(None, &docs(&[("profile", json!({ "xp": 5 }))]), &[]).unwrap();
    fresh.import_bundle(&serde_json::from_str(&with_game).unwrap()).unwrap();
    assert_eq!(fresh.tq_doc("profile").unwrap(), Some(json!({ "xp": 120 })));
    assert_eq!(fresh.tq_session("s1").unwrap().unwrap().wpm, 55.0);
    assert_eq!(fresh.list_tasks().unwrap()[0].title, "Report");
}

#[test]
fn database_backups_carry_the_game_and_restoring_an_older_backup_is_safe() {
    let dir = tempfile::tempdir().unwrap();
    let mut s = Store::open(dir.path().join("nexus.db")).unwrap();
    s.tq_commit(Some(&session("s1", 1_000, "defender", 48.0)), &docs(&[("profile", json!({ "xp": 77 }))]), &[]).unwrap();

    // a full backup has the game in it
    let backup = dir.path().join("with-game.db");
    s.backup_to(&backup).unwrap();
    let copy = Store::open(&backup).unwrap();
    assert_eq!(copy.tq_doc("profile").unwrap(), Some(json!({ "xp": 77 })));
    assert_eq!(copy.tq_session_count().unwrap(), 1);
    drop(copy);

    // a backup from before the game existed can still be restored: it is migrated, and the game starts empty
    let old = dir.path().join("old").join("nexus.db");
    std::fs::create_dir_all(old.parent().unwrap()).unwrap();
    v5_database(&old);
    let safety = dir.path().join("safety.db");
    s.restore_from(&old, &safety).unwrap();
    assert_eq!(s.schema_version().unwrap(), migrations::LATEST);
    assert_eq!(s.list_tasks().unwrap()[0].title, "Quarterly report");
    assert!(s.tq_is_empty().unwrap());
    // … and what was there before the restore, game included, is in the safety copy
    let kept = Store::open(&safety).unwrap();
    assert_eq!(kept.tq_doc("profile").unwrap(), Some(json!({ "xp": 77 })));

    // restoring the newer backup brings the game back
    s.restore_from(&backup, dir.path().join("safety2.db")).unwrap();
    assert_eq!(s.tq_session("s1").unwrap().unwrap().mode, "defender");
}

#[test]
fn a_damaged_document_does_not_stop_the_game_from_loading() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("nexus.db");
    {
        let mut s = Store::open(&path).unwrap();
        s.tq_commit(None, &docs(&[("profile", json!({ "xp": 3 })), ("keys", json!({ "a": 1 }))]), &[]).unwrap();
    }
    {
        let conn = rusqlite::Connection::open(&path).unwrap();
        conn.execute("UPDATE tq_docs SET value = '{not json' WHERE key = 'keys'", []).unwrap();
    }
    let s = Store::open(&path).unwrap();
    let saved = s.tq_docs().unwrap();
    assert_eq!(saved.len(), 1);
    assert_eq!(saved["profile"], json!({ "xp": 3 }));
    assert_eq!(s.tq_doc("keys").unwrap(), None);
}
