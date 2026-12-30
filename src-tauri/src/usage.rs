//! How many PCs use NEXUS. Once a day this copy says "I was used today" to the project's own
//! database (Supabase): a random number made on this PC, the NEXUS version and the Windows version,
//! and nothing else. It is automatic; Settings → Backup & privacy says what is sent. The manager
//! reads totals with a manager code. `docs/nexus-users.sql` sets up the other end.

use std::path::Path;

use serde_json::{json, Value};
use tauri::{AppHandle, State};

use crate::state::{AppState, CmdResult};

const API: &str = "https://ekkngafwlvmyqwrgwxtn.supabase.co/rest/v1/rpc";
/// The publishable key: made to be inside apps. It can only call the two functions below.
const KEY: &str = "sb_publishable_grqrKTRX12GLGz6j-3b_6A_tgy9p-BC";
const ID_FILE: &str = "install-id";

/// This PC's random number. Kept in a file rather than the database, so that a restored backup
/// or a preview's copy of the data does not carry it to another copy.
fn install_id(dir: &Path) -> CmdResult<String> {
    let file = dir.join(ID_FILE);
    if let Some(id) = std::fs::read_to_string(&file).ok().and_then(|t| uuid::Uuid::parse_str(t.trim()).ok()) {
        return Ok(id.to_string());
    }
    let id = uuid::Uuid::new_v4().to_string();
    std::fs::write(&file, &id).map_err(|e| format!("Could not save this PC's number ({e})."))?;
    Ok(id)
}

/// What the database's refusal means, in plain words.
fn explain(status: u16, body: &str) -> String {
    let message = serde_json::from_str::<Value>(body).ok().and_then(|v| v["message"].as_str().map(str::to_string)).unwrap_or_default();
    if message.contains("wrong manager code") {
        "That manager code is not right. Run nexus-users.sql in Supabase again to get a new one.".into()
    } else if status == 404 {
        "The database is not set up yet. Run nexus-users.sql in Supabase's SQL Editor first.".into()
    } else {
        format!("The users database answered {status}. If the project was paused in Supabase, restore it there.")
    }
}

async fn call(base: &str, function: &str, body: Value) -> Result<Value, String> {
    let client = reqwest::Client::builder().timeout(std::time::Duration::from_secs(15)).build().map_err(|e| e.to_string())?;
    let resp = client
        .post(format!("{base}/{function}"))
        .header("apikey", KEY)
        .header("content-type", "application/json")
        .body(body.to_string())
        .send()
        .await
        .map_err(|_| "The users database could not be reached. Check the internet connection.".to_string())?;
    let status = resp.status();
    let text = resp.text().await.unwrap_or_default();
    if !status.is_success() {
        return Err(explain(status.as_u16(), &text));
    }
    Ok(serde_json::from_str(&text).unwrap_or(Value::Null))
}

/// Say that NEXUS was used today. Never from NEXUS Preview or a development build.
#[tauri::command]
pub async fn usage_ping(app: AppHandle, state: State<'_, AppState>, windows: String) -> CmdResult<bool> {
    if cfg!(debug_assertions) || crate::releases::is_preview(&app) {
        return Ok(false);
    }
    let dir = state.data_dir().ok_or("NEXUS is still starting.")?.to_path_buf();
    call(API, "nexus_ping", json!({ "p_install": install_id(&dir)?, "p_version": env!("CARGO_PKG_VERSION"), "p_windows": windows })).await?;
    Ok(true)
}

fn entry() -> CmdResult<keyring::Entry> {
    keyring::Entry::new("NEXUS", "usage-manager").map_err(|e| format!("The Windows credential store is not available ({e})."))
}

/// Check the manager code against the database, and keep it in the Windows Credential Manager when it is right.
#[tauri::command]
pub async fn usage_connect(code: String) -> CmdResult<Value> {
    let code = code.trim().to_string();
    let stats = call(API, "nexus_stats", json!({ "p_code": code })).await?;
    entry()?.set_password(&code).map_err(|e| format!("The code could not be saved ({e})."))?;
    Ok(stats)
}

#[tauri::command]
pub fn usage_disconnect() -> CmdResult<()> {
    match entry()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(format!("The code could not be removed ({e}).")),
    }
}

fn pending() -> CmdResult<keyring::Entry> {
    keyring::Entry::new("NEXUS", "usage-manager-new").map_err(|e| format!("The Windows credential store is not available ({e})."))
}

/// `nexus-users.sql` for a code this PC made: only the code's fingerprint is in the text, so nobody has to see or type it.
fn setup_sql(code: &str) -> String {
    use sha2::Digest;
    let sql = include_str!("../../docs/nexus-users.sql");
    let tables = sql.split("-- Your manager code.").next().unwrap_or(sql);
    let print: String = sha2::Sha256::digest(code.as_bytes()).iter().map(|b| format!("{b:02x}")).collect();
    format!(
        "{tables}-- The manager's computer may read the totals. This is only a fingerprint of its code.\ninsert into nexus_private.manager (one, code_hash) values (true, '{print}')\n  on conflict (one) do update set code_hash = excluded.code_hash;\n\nselect 'Done. Go back to NEXUS and press Show the numbers.' as \"NEXUS\";\n"
    )
}

/// On the manager's computer (the one with the release key): make a code, keep it here, and return the text to run in Supabase.
#[tauri::command]
pub fn usage_setup() -> CmdResult<String> {
    if !crate::releases::release_key_status() {
        return Err("Only the computer with the release key can do this.".into());
    }
    let entry = pending()?;
    let code = match entry.get_password() {
        Ok(c) if c.len() == 64 => c,
        _ => {
            let c = format!("{}{}", uuid::Uuid::new_v4().simple(), uuid::Uuid::new_v4().simple());
            entry.set_password(&c).map_err(|e| format!("The code could not be saved ({e})."))?;
            c
        }
    };
    Ok(setup_sql(&code))
}

/// After the text was run in Supabase: the totals. The new code replaces the old one only now that it works.
#[tauri::command]
pub async fn usage_finish() -> CmdResult<Value> {
    let code = pending()?.get_password().map_err(|_| "Copy the setup text first.".to_string())?;
    let stats = call(API, "nexus_stats", json!({ "p_code": code })).await.map_err(|e| {
        if e.contains("not right") {
            "Supabase does not know this computer yet. Paste the copied text into the SQL Editor there and press Run, then try again.".into()
        } else {
            e
        }
    })?;
    entry()?.set_password(&code).map_err(|e| format!("The code could not be saved ({e})."))?;
    let _ = pending()?.delete_credential();
    Ok(stats)
}

/// The totals, or None when no manager code is saved on this PC.
#[tauri::command]
pub async fn usage_stats() -> CmdResult<Option<Value>> {
    let code = match entry()?.get_password() {
        Ok(c) => c,
        Err(keyring::Error::NoEntry) => return Ok(None),
        Err(e) => return Err(format!("The manager code could not be read ({e}).")),
    };
    call(API, "nexus_stats", json!({ "p_code": code })).await.map(Some)
}

/// Downloads of the installers of one version, as GitHub counts them.
#[derive(serde::Serialize, Debug, PartialEq)]
pub struct Downloads {
    version: String,
    day: String,
    count: u64,
    /// A test build: not released.
    test: bool,
}

/// NEXUS's own installers only: not NEXUS Preview, and not the checksum files.
fn downloads(releases: &Value) -> Vec<Downloads> {
    let text = |v: &Value| v.as_str().unwrap_or_default().to_string();
    releases
        .as_array()
        .into_iter()
        .flatten()
        .filter(|r| r["draft"] != json!(true))
        .map(|r| Downloads {
            version: text(&r["tag_name"]).trim_start_matches('v').to_string(),
            test: r["prerelease"] == json!(true),
            day: text(&r["published_at"]).chars().take(10).collect(),
            count: r["assets"]
                .as_array()
                .into_iter()
                .flatten()
                .filter(|a| {
                    let name = text(&a["name"]);
                    name.starts_with("NEXUS_") && (name.ends_with(".exe") || name.ends_with(".msi"))
                })
                .filter_map(|a| a["download_count"].as_u64())
                .sum(),
        })
        .collect()
}

/// How often each version was downloaded. Public numbers from GitHub: no key is needed.
#[tauri::command]
pub async fn usage_downloads() -> CmdResult<Vec<Downloads>> {
    let mut all = Vec::new();
    for page in 1..=10 {
        let part = crate::releases::public_releases(page).await?;
        let full = part.as_array().is_some_and(|a| a.len() == 100);
        all.extend(downloads(&part));
        if !full {
            break;
        }
    }
    Ok(all)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_real_installers_count_as_downloads() {
        let a = |n: &str, c: u64| json!({ "name": n, "download_count": c });
        let list = json!([
            { "tag_name": "v1.1.60", "published_at": "2026-12-23T19:00:00Z", "draft": false, "assets": [
                a("NEXUS_1.1.60_x64-setup.exe", 5), a("NEXUS_1.1.60_x64_en-US.msi", 1),
                a("NEXUS_1.1.60_x64-setup.exe.sha256", 9), a("NEXUS-Preview_1.1.60_x64-preview.exe", 7)] },
            { "tag_name": "v1.1.61", "published_at": "2026-12-24T09:00:00Z", "draft": false, "prerelease": true, "assets": [a("NEXUS_1.1.61_x64-setup.exe", 2)] },
            { "tag_name": "v9.9.9", "draft": true, "assets": [] }
        ]);
        assert_eq!(downloads(&list), vec![Downloads { version: "1.1.60".into(), day: "2026-12-23".into(), count: 6, test: false }, Downloads { version: "1.1.61".into(), day: "2026-12-24".into(), count: 2, test: true }]);
        assert!(downloads(&Value::Null).is_empty());
    }

    #[test]
    fn the_setup_text_holds_the_fingerprint_and_never_the_code() {
        let code = "a".repeat(64);
        let sql = setup_sql(&code);
        assert!(!sql.contains(&code));
        assert!(sql.contains("ffe054fe7ae0cb6dc65c3af9b61d5209f439851db43d0ba5997337df154668eb"));
        assert!(sql.contains("create or replace function public.nexus_stats") && !sql.contains("new_code"));
    }

    #[test]
    fn the_number_is_made_once_and_kept() {
        let dir = std::env::temp_dir().join(format!("nexus-usage-{}", std::process::id()));
        std::fs::create_dir_all(&dir).expect("dir");
        let a = install_id(&dir).expect("made");
        assert_eq!(install_id(&dir).expect("kept"), a);
        std::fs::write(dir.join(ID_FILE), "damaged").expect("write");
        assert_ne!(install_id(&dir).expect("made again"), "damaged");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn refusals_are_explained() {
        assert!(explain(400, r#"{"code":"P0001","message":"wrong manager code"}"#).contains("not right"));
        assert!(explain(404, r#"{"code":"PGRST202","message":"Could not find the function"}"#).contains("not set up"));
        assert!(explain(540, "").contains("paused"));
    }
}
