//! Release control: how the person who publishes NEXUS tries a test build and decides what every
//! copy runs.
//!
//! * The GitHub key (a fine-grained token that can only release this repository) lives in the
//!   Windows Credential Manager, like the AI keys, and never reaches the web UI. Only the PC that
//!   has it sees release control, so taskers and other users can never publish.
//! * **Preview this update** copies the current data to NEXUS Preview, a second app with its own
//!   name and data folder, installs the test build's preview installer and opens it. Everything
//!   done in the preview stays there.
//! * **Approve and publish** turns the test build into the latest full release; every copy then
//!   installs it by itself. **Roll back** marks the latest release withdrawn and makes an earlier
//!   one the latest again; every copy on the withdrawn version goes back.
//! * Without the key, `release_status` still tells any copy whether its own version was withdrawn.

use std::path::{Path, PathBuf};

use nexus_core::update::{approved_name, bundle_notes, can_roll_back, is_approved, is_version_tag, is_withdrawn, parse_sha256, preview_installer_name, restored_name, schema_of, version_key, withdrawn_name};
use serde::Serialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager, State};

use crate::state::{AppState, CmdResult};

const API: &str = "https://api.github.com/repos/KinyanjuiJonathan/NEXUS";
const DOWNLOADS: &str = "https://github.com/KinyanjuiJonathan/NEXUS/releases/download/";
const SERVICE: &str = "NEXUS";
const ACCOUNT: &str = "github-release";
const AGENT: &str = "NEXUS-desktop";
/// The preview copy's data folder sits next to the normal one: com.nexus.productivity.preview.
const PREVIEW_SUFFIX: &str = ".preview";
/// The preview copy takes this file as its database the next time it starts.
pub const INCOMING: &str = "incoming.db";

fn entry() -> Result<keyring::Entry, String> {
    keyring::Entry::new(SERVICE, ACCOUNT).map_err(|e| format!("The Windows credential store is not available ({e})."))
}

fn token() -> Result<String, String> {
    match entry()?.get_password() {
        Ok(t) if !t.trim().is_empty() => Ok(t),
        Ok(_) | Err(keyring::Error::NoEntry) => Err("Connect your GitHub key first (Release control).".into()),
        Err(e) => Err(format!("The GitHub key could not be read ({e}).")),
    }
}

/// What this copy calls itself: in the taskbar, the tray and its window titles.
pub fn app_name(app: &AppHandle) -> &'static str {
    if is_preview(app) {
        "NEXUS Preview"
    } else {
        "NEXUS"
    }
}

/// Name NEXUS Preview's windows as such, so that hovering its icon in the taskbar tells it from NEXUS.
pub fn name_windows(app: &AppHandle) {
    if !is_preview(app) {
        return;
    }
    for (label, title) in [("main", "NEXUS Preview"), ("overlay", "NEXUS Preview Overlay")] {
        if let Some(w) = app.get_webview_window(label) {
            let _ = w.set_title(title);
        }
    }
}

/// Whether this copy is NEXUS Preview, the side-by-side copy for test builds.
pub fn is_preview(app: &AppHandle) -> bool {
    app.config().identifier.ends_with(PREVIEW_SUFFIX)
}

fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder().timeout(std::time::Duration::from_secs(30)).build().map_err(|e| e.to_string())
}

/// One call to GitHub's API. With a key, as its owner; without, anonymously (reading only).
async fn github(base: &str, method: reqwest::Method, path: &str, key: Option<&str>, body: Option<Value>) -> Result<Value, String> {
    let mut req = client()?
        .request(method, format!("{base}{path}"))
        .header("user-agent", AGENT)
        .header("accept", "application/vnd.github+json")
        .header("x-github-api-version", "2022-11-28");
    if let Some(k) = key {
        req = req.bearer_auth(k);
    }
    if let Some(b) = body {
        req = req.json(&b);
    }
    let resp = req.send().await.map_err(|e| format!("GitHub could not be reached ({}).", if e.is_timeout() { "it took too long".to_string() } else { e.to_string() }))?;
    let status = resp.status();
    let v: Value = resp.json().await.unwrap_or(Value::Null);
    if status.is_success() {
        return Ok(v);
    }
    let said = v["message"].as_str().unwrap_or_default();
    Err(match status.as_u16() {
        401 => "GitHub refused the key: it may have expired or been deleted. Connect a new one.".into(),
        403 if said.contains("rate limit") => "GitHub has had too many requests from this connection. Try again in a few minutes.".into(),
        403 | 404 if key.is_some() => format!("The key cannot do that: it needs Contents and Issues set to \"Read and write\" for this repository ({said})."),
        404 => "Not found on GitHub.".into(),
        422 => format!("GitHub did not accept that ({said})."),
        n => format!("GitHub answered {n} ({said})."),
    })
}

// ---------------------------------------------------------------- the key

/// Save the GitHub key after checking that it opens this repository.
#[tauri::command]
pub async fn release_key_set(key: String) -> CmdResult<String> {
    let key = key.trim().to_string();
    if key.len() < 20 || key.chars().any(|c| c.is_whitespace() || c.is_control()) {
        return Err("That doesn't look like a GitHub key. It starts with github_pat_.".into());
    }
    let repo = github(API, reqwest::Method::GET, "", Some(&key), None).await?;
    if repo["permissions"]["push"].as_bool() == Some(false) {
        return Err("That key's account cannot publish to the NEXUS repository.".into());
    }
    entry()?.set_password(&key).map_err(|e| format!("The key could not be saved ({e})."))?;
    Ok(repo["full_name"].as_str().unwrap_or("KinyanjuiJonathan/NEXUS").to_string())
}

#[tauri::command]
pub fn release_key_clear() -> CmdResult<()> {
    match entry()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(format!("The key could not be removed ({e}).")),
    }
}

/// Whether this PC has the GitHub key, which makes it the one that controls releases.
#[tauri::command]
pub fn release_key_status() -> bool {
    token().is_ok()
}

// ---------------------------------------------------------------- releases

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ReleaseRow {
    pub tag: String,
    pub name: String,
    pub notes: String,
    pub published_at: String,
    pub url: String,
    pub prerelease: bool,
    pub withdrawn: bool,
    /// A test build approved for the next bundled release.
    pub approved: bool,
    /// The latest full release: what every copy runs.
    pub latest: bool,
    /// Data format (database schema version), when it is known.
    pub schema: Option<i64>,
    pub preview_url: String,
    pub preview_sha256: String,
}

fn row(v: &Value, latest: &str) -> ReleaseRow {
    let text = |k: &str| v[k].as_str().unwrap_or_default().to_string();
    let tag = text("tag_name");
    let notes = text("body");
    let preview = preview_installer_name(&tag).and_then(|file| v["assets"].as_array()?.iter().find(|a| a["name"].as_str() == Some(file.as_str())).cloned());
    let asset = |k: &str| preview.as_ref().and_then(|a| a[k].as_str()).unwrap_or_default().to_string();
    ReleaseRow {
        withdrawn: is_withdrawn(&text("name")),
        approved: is_approved(&text("name")),
        latest: !latest.is_empty() && tag == latest,
        schema: schema_of(&tag, &notes),
        prerelease: v["prerelease"].as_bool().unwrap_or(false),
        name: text("name"),
        published_at: text("published_at"),
        url: text("html_url"),
        preview_url: asset("browser_download_url"),
        preview_sha256: asset("digest").trim_start_matches("sha256:").to_ascii_lowercase(),
        notes,
        tag,
    }
}

/// One page of the public list of releases, up to 100.
pub async fn public_releases(page: u32) -> Result<Value, String> {
    github(API, reqwest::Method::GET, &format!("/releases?per_page=100&page={page}"), None, None).await
}

async fn list(base: &str, key: Option<&str>) -> Result<Vec<ReleaseRow>, String> {
    let latest = github(base, reqwest::Method::GET, "/releases/latest", key, None).await.ok();
    let latest = latest.as_ref().and_then(|v| v["tag_name"].as_str()).unwrap_or_default().to_string();
    let all = github(base, reqwest::Method::GET, "/releases?per_page=100", key, None).await?;
    let mut rows: Vec<ReleaseRow> = all
        .as_array()
        .map(|a| a.iter().filter(|r| !r["draft"].as_bool().unwrap_or(true) && is_version_tag(r["tag_name"].as_str().unwrap_or_default())).map(|r| row(r, &latest)).collect())
        .unwrap_or_default();
    // When GitHub reports no checksum for a preview installer, the one published next to it is used.
    for r in rows.iter_mut().filter(|r| !r.preview_url.is_empty() && r.preview_sha256.is_empty() && r.prerelease && !r.withdrawn) {
        if let Ok(resp) = client()?.get(format!("{}.sha256", r.preview_url)).header("user-agent", AGENT).send().await {
            if resp.status().is_success() {
                let text = resp.text().await.unwrap_or_default();
                r.preview_sha256 = parse_sha256(&text[..text.len().min(512)]).unwrap_or_default();
            }
        }
    }
    Ok(rows)
}

/// The recent releases, newest first, for release control.
#[tauri::command]
pub async fn release_list() -> CmdResult<Vec<ReleaseRow>> {
    list(API, Some(&token()?)).await
}

async fn by_tag(base: &str, tag: &str, key: Option<&str>) -> Result<Value, String> {
    if !is_version_tag(tag) {
        return Err("That is not a NEXUS version.".into());
    }
    github(base, reqwest::Method::GET, &format!("/releases/tags/{tag}"), key, None).await
}

/// The test builds a release of `tag` brings to everyone: those after the latest full release, up to
/// and including `tag`, not withdrawn, oldest first, as (tag, notes). Each build contains every
/// change before it, so publishing the newest releases them all.
async fn bundle(base: &str, key: &str, tag: &str) -> Vec<(String, String)> {
    let Some(top) = version_key(tag) else { return vec![] };
    let latest = github(base, reqwest::Method::GET, "/releases/latest", Some(key), None).await.ok();
    let floor = latest.as_ref().and_then(|v| version_key(v["tag_name"].as_str().unwrap_or_default()));
    let Ok(all) = github(base, reqwest::Method::GET, "/releases?per_page=100", Some(key), None).await else { return vec![] };
    let mut parts: Vec<([u64; 4], String, String)> = all
        .as_array()
        .into_iter()
        .flatten()
        .filter(|r| r["prerelease"].as_bool() == Some(true) && !r["draft"].as_bool().unwrap_or(true) && !is_withdrawn(r["name"].as_str().unwrap_or_default()))
        .filter_map(|r| {
            let t = r["tag_name"].as_str()?;
            let k = version_key(t)?;
            (k <= top && floor.is_none_or(|f| k > f)).then(|| (k, t.to_string(), r["body"].as_str().unwrap_or_default().to_string()))
        })
        .collect();
    parts.sort_by_key(|p| p.0);
    parts.into_iter().map(|(_, t, n)| (t, n)).collect()
}

const RELEASED: &str = "<!-- nexus-released:";

/// `notes` with the moment of the release at the end, replacing an earlier one.
fn released_notes(notes: &str, at: i64) -> String {
    let plain = match notes.find(RELEASED) {
        Some(i) => format!("{}{}", &notes[..i], notes[i..].find("-->").map_or("", |j| &notes[i + j + 3..])),
        None => notes.to_string(),
    };
    format!("{}\n{RELEASED} {at} -->", plain.trim_end())
}

async fn publish(base: &str, key: &str, tag: &str) -> Result<(), String> {
    let rel = by_tag(base, tag, Some(key)).await?;
    let id = rel["id"].as_u64().ok_or("That release has no id on GitHub.")?;
    let name = restored_name(rel["name"].as_str().unwrap_or(tag));
    let mut patch = json!({ "prerelease": false, "make_latest": "true", "name": name });
    // Several test builds released together: the notes every copy sees list them all.
    let parts = bundle(base, key, tag).await;
    let notes = if parts.len() > 1 && parts.last().is_some_and(|p| p.0 == tag) { bundle_notes(&parts) } else { rel["body"].as_str().unwrap_or_default().to_string() };
    // GitHub keeps only the day the test build was made, so the moment it went to everyone is noted here:
    // the limit on how often updates go out counts from it, on every PC with release control.
    patch["body"] = json!(released_notes(&notes, nexus_core::now_ms()));
    github(base, reqwest::Method::PATCH, &format!("/releases/{id}"), Some(key), Some(patch)).await?;
    Ok(())
}

async fn approve(base: &str, key: &str, tag: &str, approved: bool) -> Result<(), String> {
    let rel = by_tag(base, tag, Some(key)).await?;
    let name = rel["name"].as_str().unwrap_or(tag);
    if rel["prerelease"].as_bool() != Some(true) || is_withdrawn(name) {
        return Err("Only a test build that is waiting for approval can be approved.".into());
    }
    let id = rel["id"].as_u64().ok_or("That release has no id on GitHub.")?;
    let name = if approved { approved_name(name) } else { restored_name(name) };
    github(base, reqwest::Method::PATCH, &format!("/releases/{id}"), Some(key), Some(json!({ "name": name }))).await?;
    Ok(())
}

/// Approve a test build for the next bundled release (or take the approval back). Nothing is published.
#[tauri::command]
pub async fn release_approve(tag: String, approved: bool) -> CmdResult<()> {
    approve(API, &token()?, &tag, approved).await
}

/// Approve a test build: it becomes the latest full release, and every copy installs it.
#[tauri::command]
pub async fn release_publish(tag: String) -> CmdResult<()> {
    publish(API, &token()?, &tag).await
}

async fn roll_back(base: &str, key: &str, to: &str) -> Result<String, String> {
    let current = github(base, reqwest::Method::GET, "/releases/latest", Some(key), None).await?;
    let from = current["tag_name"].as_str().unwrap_or_default().to_string();
    if from == to {
        return Err(format!("{to} is already the version everyone runs."));
    }
    let target = by_tag(base, to, Some(key)).await?;
    can_roll_back(schema_of(&from, current["body"].as_str().unwrap_or_default()), schema_of(to, target["body"].as_str().unwrap_or_default()))?;
    let target_id = target["id"].as_u64().ok_or("That release has no id on GitHub.")?;
    let current_id = current["id"].as_u64().ok_or("The current release has no id on GitHub.")?;
    // The earlier release first, so that there is never a moment with no latest release.
    let target_name = restored_name(target["name"].as_str().unwrap_or(to));
    github(base, reqwest::Method::PATCH, &format!("/releases/{target_id}"), Some(key), Some(json!({ "prerelease": false, "make_latest": "true", "name": target_name }))).await?;
    let note = format!("**Withdrawn: every copy of NEXUS went back to {to}.**\n\n{}", current["body"].as_str().unwrap_or_default());
    let name = withdrawn_name(current["name"].as_str().unwrap_or(&from));
    github(base, reqwest::Method::PATCH, &format!("/releases/{current_id}"), Some(key), Some(json!({ "prerelease": true, "name": name, "body": note }))).await?;
    Ok(from)
}

/// Roll every copy back: the latest release is withdrawn and `to` becomes the latest again.
/// Returns the version that was withdrawn.
#[tauri::command]
pub async fn release_roll_back(to: String) -> CmdResult<String> {
    roll_back(API, &token()?, &to).await
}

async fn withdraw(base: &str, key: &str, tag: &str) -> Result<(), String> {
    let rel = by_tag(base, tag, Some(key)).await?;
    if rel["prerelease"].as_bool() != Some(true) {
        return Err("Only a test build can be withdrawn this way. To take back a full release, roll back to an earlier version.".into());
    }
    let id = rel["id"].as_u64().ok_or("That release has no id on GitHub.")?;
    let name = withdrawn_name(rel["name"].as_str().unwrap_or(tag));
    github(base, reqwest::Method::PATCH, &format!("/releases/{id}"), Some(key), Some(json!({ "name": name }))).await?;
    Ok(())
}

/// Withdraw a test build that is not good enough: nobody is offered it any more.
#[tauri::command]
pub async fn release_withdraw(tag: String) -> CmdResult<()> {
    withdraw(API, &token()?, &tag).await
}

/// Report a problem found while testing: an issue on GitHub, for the next round of fixes. Returns its page.
#[tauri::command]
pub async fn release_report(tag: String, title: String, body: String) -> CmdResult<String> {
    let title = title.trim();
    if title.is_empty() || title.len() > 200 || body.len() > 20_000 {
        return Err("Give the problem a short title (and keep the notes under 20,000 characters).".into());
    }
    let issue = github(
        API,
        reqwest::Method::POST,
        "/issues",
        Some(&token()?),
        Some(json!({ "title": format!("{tag}: {title}"), "body": format!("Found while testing {tag} in NEXUS Preview.\n\n{body}"), "labels": ["test build"] })),
    )
    .await;
    // the label may not exist yet: try again without it
    let issue = match issue {
        Ok(v) => v,
        Err(_) => github(API, reqwest::Method::POST, "/issues", Some(&token()?), Some(json!({ "title": format!("{tag}: {title}"), "body": format!("Found while testing {tag} in NEXUS Preview.\n\n{body}") }))).await?,
    };
    Ok(issue["html_url"].as_str().unwrap_or_default().to_string())
}

// ---------------------------------------------------------------- every copy

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct VersionStatus {
    /// The release exists on GitHub.
    pub found: bool,
    pub withdrawn: bool,
    pub prerelease: bool,
    pub schema: Option<i64>,
}

async fn status_of(base: &str, tag: &str) -> Result<VersionStatus, String> {
    match by_tag(base, tag, None).await {
        Ok(v) => Ok(VersionStatus {
            found: true,
            withdrawn: is_withdrawn(v["name"].as_str().unwrap_or_default()),
            prerelease: v["prerelease"].as_bool().unwrap_or(false),
            schema: schema_of(tag, v["body"].as_str().unwrap_or_default()),
        }),
        Err(e) if e == "Not found on GitHub." => Ok(VersionStatus { found: false, withdrawn: false, prerelease: false, schema: None }),
        Err(e) => Err(e),
    }
}

/// What GitHub says about one version: every copy asks this about its own, to learn whether it was withdrawn.
#[tauri::command]
pub async fn release_status(tag: String) -> CmdResult<VersionStatus> {
    status_of(API, &tag).await
}

/// Facts about this copy: whether it is NEXUS Preview, and its data format.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Flavor {
    pub preview: bool,
    pub schema: i64,
}

#[tauri::command]
pub fn app_flavor(app: AppHandle) -> Flavor {
    Flavor { preview: is_preview(&app), schema: nexus_core::migrations::LATEST }
}

// ---------------------------------------------------------------- NEXUS Preview

/// The preview copy's data folder, next to this one's.
fn preview_dir(data_dir: &Path, identifier: &str) -> Option<PathBuf> {
    Some(data_dir.parent()?.join(format!("{identifier}{PREVIEW_SUFFIX}")))
}

/// Try a test build for real: copy this copy's data to NEXUS Preview (it takes it when it next
/// starts), download the preview installer, check it against its checksum, install it and open it.
/// The normal NEXUS keeps running.
#[tauri::command]
pub async fn preview_open(app: AppHandle, state: State<'_, AppState>, url: String, sha256: String) -> CmdResult<()> {
    if is_preview(&app) {
        return Err("This is already NEXUS Preview.".into());
    }
    let file = url.rsplit('/').next().unwrap_or_default().to_string();
    let plain = url.chars().all(|c| c.is_ascii_alphanumeric() || "/:._-".contains(c));
    if !url.starts_with(DOWNLOADS) || !file.starts_with("NEXUS-Preview_") || !(file.ends_with("_x64-preview.exe") || file.ends_with("_x64-setup.exe")) || url.contains("..") || !plain {
        return Err("That is not a NEXUS Preview installer.".into());
    }
    let want = sha256.trim().to_ascii_lowercase();
    if want.len() != 64 || !want.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("This test build has no published checksum for its preview, so it cannot be installed.".into());
    }
    // 1. a copy of the data, taken safely while NEXUS is running
    let data_dir = state.data_dir().map(Path::to_path_buf).ok_or("The data folder is not known yet.")?;
    let target = preview_dir(&data_dir, &app.config().identifier).ok_or("The preview's data folder could not be worked out.")?;
    std::fs::create_dir_all(&target).map_err(|e| format!("The preview's data folder could not be made ({e})."))?;
    let incoming = target.join(INCOMING);
    let _ = std::fs::remove_file(&incoming);
    state.store()?.backup_to(&incoming).map_err(|e| format!("Your data could not be copied for the preview ({e})."))?;
    // 2. the installer, checked
    let client = reqwest::Client::builder().timeout(std::time::Duration::from_secs(600)).build().map_err(|e| e.to_string())?;
    let resp = client.get(&url).header("user-agent", AGENT).send().await.map_err(|e| format!("Could not download the preview ({e})."))?;
    if !resp.status().is_success() {
        return Err(format!("The download failed ({}).", resp.status().as_u16()));
    }
    let bytes = resp.bytes().await.map_err(|e| format!("The download was interrupted ({e})."))?;
    if format!("{:x}", Sha256::digest(&bytes)) != want {
        return Err("The downloaded preview does not match its published checksum. Nothing was installed.".into());
    }
    let dir = std::env::temp_dir().join("nexus-preview");
    std::fs::create_dir_all(&dir).map_err(|e| format!("Could not save the preview ({e})."))?;
    let path = dir.join(&file);
    std::fs::write(&path, &bytes).map_err(|e| format!("Could not save the preview ({e})."))?;
    // 3. install it next to NEXUS and open it (/R); this copy stays open
    run_preview_installer(&path).map_err(|e| format!("Could not start the preview's installer ({e})."))
}

#[cfg(windows)]
fn run_preview_installer(path: &Path) -> std::io::Result<()> {
    std::process::Command::new(path).args(["/P", "/R"]).spawn().map(|_| ())
}

#[cfg(not(windows))]
fn run_preview_installer(_path: &Path) -> std::io::Result<()> {
    Err(std::io::Error::new(std::io::ErrorKind::Unsupported, "NEXUS Preview installs on Windows only"))
}

/// In NEXUS Preview, every time it starts: a new copy of the normal NEXUS's data, so that what was
/// tried last time is gone (1.1.75). The normal NEXUS's database is only read. Returns false when
/// there is no normal NEXUS on this PC, or it cannot be read: then the Preview keeps what it has.
pub fn copy_real_data(data_dir: &Path) -> bool {
    let Some(real) = normal_dir(data_dir).map(|d| d.join("nexus.db")).filter(|p| p.is_file()) else {
        return false;
    };
    let part = data_dir.join("incoming.part");
    match nexus_core::Store::copy_read_only(&real, &part).map_err(|e| e.to_string()).and_then(|()| std::fs::rename(&part, data_dir.join(INCOMING)).map_err(|e| e.to_string())) {
        Ok(()) => true,
        Err(e) => {
            log::warn!("the data of the normal NEXUS could not be copied: {e}");
            let _ = std::fs::remove_file(&part);
            false
        }
    }
}

/// The normal NEXUS's data folder, seen from the Preview's.
fn normal_dir(data_dir: &Path) -> Option<PathBuf> {
    let name = data_dir.file_name()?.to_str()?.strip_suffix(PREVIEW_SUFFIX)?;
    Some(data_dir.parent()?.join(name))
}

/// In NEXUS Preview, before the database opens: take the copied data in place of what was tried before.
pub fn take_incoming(data_dir: &Path, db_path: &Path) -> std::io::Result<bool> {
    let incoming = data_dir.join(INCOMING);
    if !incoming.exists() {
        return Ok(false);
    }
    if db_path.exists() {
        std::fs::remove_file(db_path)?;
    }
    for side in ["-wal", "-shm"] {
        let mut p = db_path.as_os_str().to_owned();
        p.push(side);
        let _ = std::fs::remove_file(PathBuf::from(p));
    }
    std::fs::rename(&incoming, db_path)?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;
    use nexus_core::update::schema_marker;
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::sync::{Arc, Mutex};

    type Seen = Arc<Mutex<Vec<(String, String, String)>>>;

    /// A stand-in for GitHub's API that records every request (method, path, body) and answers from `route`.
    fn serve(route: impl Fn(&str, &str) -> (u16, String) + Send + 'static) -> (String, Seen) {
        let listener = TcpListener::bind("127.0.0.1:0").expect("a free port");
        let base = format!("http://{}", listener.local_addr().expect("an address"));
        let seen: Seen = Arc::default();
        let log = seen.clone();
        std::thread::spawn(move || {
            for stream in listener.incoming() {
                let Ok(mut stream) = stream else { continue };
                let mut buf = vec![0u8; 65536];
                let mut n = 0;
                loop {
                    let got = stream.read(&mut buf[n..]).unwrap_or(0);
                    n += got;
                    let text = String::from_utf8_lossy(&buf[..n]).to_string();
                    if let Some(split) = text.find("\r\n\r\n") {
                        let len = text.lines().find_map(|l| l.to_ascii_lowercase().strip_prefix("content-length:").map(|v| v.trim().parse::<usize>().unwrap_or(0))).unwrap_or(0);
                        if n >= split + 4 + len || got == 0 {
                            break;
                        }
                    }
                    if got == 0 {
                        break;
                    }
                }
                let text = String::from_utf8_lossy(&buf[..n]).to_string();
                let mut first = text.split_whitespace();
                let method = first.next().unwrap_or_default().to_string();
                let path = first.next().unwrap_or("/").to_string();
                let body = text.split("\r\n\r\n").nth(1).unwrap_or_default().to_string();
                log.lock().expect("log").push((method.clone(), path.clone(), body));
                let (status, out) = route(&method, &path);
                let _ = stream.write_all(format!("HTTP/1.1 {status} Answer\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{out}", out.len()).as_bytes());
            }
        });
        (base, seen)
    }

    fn release(id: u64, tag: &str, name: &str, prerelease: bool, body: &str) -> String {
        json!({ "id": id, "tag_name": tag, "name": name, "prerelease": prerelease, "draft": false, "body": body, "html_url": format!("https://example.invalid/{tag}"), "published_at": "", "assets": [
            { "name": format!("NEXUS-Preview_{}_x64-preview.exe", &tag[1..]), "browser_download_url": format!("{DOWNLOADS}{tag}/NEXUS-Preview_{}_x64-preview.exe", &tag[1..]), "digest": format!("sha256:{}", "AB".repeat(32)) }
        ] })
        .to_string()
    }

    fn run<T>(f: impl std::future::Future<Output = T>) -> T {
        tauri::async_runtime::block_on(f)
    }

    #[test]
    fn the_list_marks_the_latest_test_builds_withdrawn_versions_and_previews() {
        let (base, _) = serve(|_, path| match path {
            "/releases/latest" => (200, release(1, "v1.1.47", "NEXUS v1.1.47", false, "")),
            "/releases?per_page=100" => (200, format!("[{},{},{}]", release(3, "v1.1.51", "NEXUS v1.1.51", true, &schema_marker(6)), release(2, "v1.1.49", "NEXUS v1.1.49 (withdrawn)", true, ""), release(1, "v1.1.47", "NEXUS v1.1.47", false, ""))),
            _ => (404, "{}".into()),
        });
        let rows = run(list(&base, Some("k"))).expect("a list");
        assert_eq!(rows.iter().map(|r| (r.tag.as_str(), r.latest, r.prerelease, r.withdrawn)).collect::<Vec<_>>(), vec![("v1.1.51", false, true, false), ("v1.1.49", false, true, true), ("v1.1.47", true, false, false)]);
        assert_eq!(rows[0].schema, Some(6));
        assert!(rows[0].preview_url.ends_with("/v1.1.51/NEXUS-Preview_1.1.51_x64-preview.exe"));
        assert_eq!(rows[0].preview_sha256, "ab".repeat(32));
    }

    #[test]
    fn approving_makes_a_test_build_the_latest_full_release() {
        let (base, seen) = serve(|method, path| match (method, path) {
            ("GET", "/releases/tags/v1.1.51") => (200, release(3, "v1.1.51", "NEXUS v1.1.51", true, "")),
            ("PATCH", "/releases/3") => (200, "{}".into()),
            _ => (404, "{}".into()),
        });
        run(publish(&base, "k", "v1.1.51")).expect("published");
        let seen = seen.lock().expect("log");
        let patch: Value = serde_json::from_str(&seen.iter().find(|(m, _, _)| m == "PATCH").expect("a PATCH").2).expect("json");
        assert_eq!((&patch["prerelease"], &patch["make_latest"], &patch["name"]), (&json!(false), &json!("true"), &json!("NEXUS v1.1.51")));
        assert!(patch["body"].as_str().is_some_and(|b| b.contains(RELEASED)));
        assert_eq!(released_notes(&released_notes("Hi\n<!-- nexus-schema: 6 -->", 5), 7), "Hi\n<!-- nexus-schema: 6 -->\n<!-- nexus-released: 7 -->");
    }

    #[test]
    fn publishing_the_newest_test_build_releases_the_whole_bundle() {
        let (base, seen) = serve(|method, path| match (method, path) {
            ("GET", "/releases/tags/v1.1.56") => (200, release(6, "v1.1.56", "NEXUS v1.1.56 (approved)", true, &format!("Fourth\n{}", schema_marker(6)))),
            ("GET", "/releases/latest") => (200, release(2, "v1.1.53", "NEXUS v1.1.53", false, "")),
            ("GET", "/releases?per_page=100") => (200, format!("[{},{},{},{},{}]",
                release(6, "v1.1.56", "NEXUS v1.1.56 (approved)", true, &format!("Fourth\n{}", schema_marker(6))),
                release(5, "v1.1.55", "NEXUS v1.1.55 (approved)", true, "Third"),
                release(4, "v1.1.54", "NEXUS v1.1.54 (withdrawn)", true, "Dropped"),
                release(2, "v1.1.53", "NEXUS v1.1.53", false, "Already out"),
                release(1, "v1.1.52", "NEXUS v1.1.52", true, "Older"))),
            ("PATCH", "/releases/6") => (200, "{}".into()),
            _ => (404, "{}".into()),
        });
        run(publish(&base, "k", "v1.1.56")).expect("published");
        let seen = seen.lock().expect("log");
        let patch: Value = serde_json::from_str(&seen.iter().find(|(m, _, _)| m == "PATCH").expect("a PATCH").2).expect("json");
        assert_eq!(patch["name"], "NEXUS v1.1.56");
        assert_eq!(patch["make_latest"], "true");
        let body = patch["body"].as_str().expect("combined notes");
        assert!(body.contains("### v1.1.56") && body.contains("### v1.1.55"));
        assert!(!body.contains("Dropped") && !body.contains("Already out") && !body.contains("Older"));
        assert_eq!(schema_of("v1.1.56", body), Some(6));
        assert!(body.contains(RELEASED));
    }

    #[test]
    fn approving_marks_the_name_and_only_test_builds() {
        let (base, seen) = serve(|method, path| match (method, path) {
            ("GET", "/releases/tags/v1.1.55") => (200, release(5, "v1.1.55", "NEXUS v1.1.55", true, "")),
            ("GET", "/releases/tags/v1.1.47") => (200, release(1, "v1.1.47", "NEXUS v1.1.47", false, "")),
            ("PATCH", _) => (200, "{}".into()),
            _ => (404, "{}".into()),
        });
        run(approve(&base, "k", "v1.1.55", true)).expect("approved");
        assert!(run(approve(&base, "k", "v1.1.47", true)).is_err());
        let seen = seen.lock().expect("log");
        let patches: Vec<_> = seen.iter().filter(|(m, _, _)| m == "PATCH").collect();
        assert_eq!(patches.len(), 1);
        assert_eq!(serde_json::from_str::<Value>(&patches[0].2).expect("json"), json!({ "name": "NEXUS v1.1.55 (approved)" }));
    }

    #[test]
    fn rolling_back_withdraws_the_latest_and_restores_the_earlier_one_first() {
        let (base, seen) = serve(|method, path| match (method, path) {
            ("GET", "/releases/latest") => (200, release(5, "v1.1.52", "NEXUS v1.1.52", false, &schema_marker(6))),
            ("GET", "/releases/tags/v1.1.47") => (200, release(1, "v1.1.47", "NEXUS v1.1.47", false, "")),
            ("PATCH", _) => (200, "{}".into()),
            _ => (404, "{}".into()),
        });
        assert_eq!(run(roll_back(&base, "k", "v1.1.47")).expect("rolled back"), "v1.1.52");
        let seen = seen.lock().expect("log");
        let patches: Vec<_> = seen.iter().filter(|(m, _, _)| m == "PATCH").collect();
        assert_eq!(patches.len(), 2);
        assert_eq!(patches[0].1, "/releases/1"); // the earlier release becomes the latest first
        let first: Value = serde_json::from_str(&patches[0].2).expect("json");
        assert_eq!(first["make_latest"], "true");
        let second: Value = serde_json::from_str(&patches[1].2).expect("json");
        assert_eq!(second["name"], "NEXUS v1.1.52 (withdrawn)");
        assert_eq!(second["prerelease"], true);
        assert!(second["body"].as_str().expect("body").starts_with("**Withdrawn: every copy of NEXUS went back to v1.1.47.**"));
    }

    #[test]
    fn a_roll_back_across_a_data_format_change_is_refused_before_anything_changes() {
        let (base, seen) = serve(|method, path| match (method, path) {
            ("GET", "/releases/latest") => (200, release(5, "v1.2.0", "NEXUS v1.2.0", false, &schema_marker(7))),
            ("GET", "/releases/tags/v1.1.47") => (200, release(1, "v1.1.47", "NEXUS v1.1.47", false, "")),
            _ => (200, "{}".into()),
        });
        let err = run(roll_back(&base, "k", "v1.1.47")).expect_err("refused");
        assert!(err.contains("older data format"), "{err}");
        assert!(!seen.lock().expect("log").iter().any(|(m, _, _)| m == "PATCH"));
    }

    #[test]
    fn only_test_builds_are_withdrawn_directly() {
        let (base, seen) = serve(|method, path| match (method, path) {
            ("GET", "/releases/tags/v1.1.51") => (200, release(3, "v1.1.51", "NEXUS v1.1.51", true, "")),
            ("GET", "/releases/tags/v1.1.47") => (200, release(1, "v1.1.47", "NEXUS v1.1.47", false, "")),
            _ => (200, "{}".into()),
        });
        run(withdraw(&base, "k", "v1.1.51")).expect("withdrawn");
        assert!(run(withdraw(&base, "k", "v1.1.47")).is_err());
        let seen = seen.lock().expect("log");
        let patches: Vec<_> = seen.iter().filter(|(m, _, _)| m == "PATCH").collect();
        assert_eq!(patches.len(), 1);
        assert!(patches[0].2.contains("NEXUS v1.1.51 (withdrawn)"));
    }

    #[test]
    fn every_copy_can_tell_whether_its_version_was_withdrawn() {
        let (base, _) = serve(|_, path| match path {
            "/releases/tags/v1.1.52" => (200, release(5, "v1.1.52", "NEXUS v1.1.52 (withdrawn)", true, &schema_marker(6))),
            "/releases/tags/v1.1.47" => (200, release(1, "v1.1.47", "NEXUS v1.1.47", false, "")),
            _ => (404, r#"{"message":"Not Found"}"#.into()),
        });
        assert_eq!(run(status_of(&base, "v1.1.52")).expect("status"), VersionStatus { found: true, withdrawn: true, prerelease: true, schema: Some(6) });
        assert_eq!(run(status_of(&base, "v1.1.47")).expect("status"), VersionStatus { found: true, withdrawn: false, prerelease: false, schema: Some(6) });
        assert!(!run(status_of(&base, "v9.9.9")).expect("status").found);
    }

    #[test]
    fn the_preview_takes_the_copied_data_in_place_of_its_own() {
        let dir = std::env::temp_dir().join(format!("nexus-preview-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("dir");
        let db = dir.join("nexus.db");
        assert!(!take_incoming(&dir, &db).expect("nothing to take"));
        std::fs::write(&db, b"old").expect("old db");
        std::fs::write(dir.join("nexus.db-wal"), b"wal").expect("wal");
        std::fs::write(dir.join(INCOMING), b"new").expect("incoming");
        assert!(take_incoming(&dir, &db).expect("taken"));
        assert_eq!(std::fs::read(&db).expect("db"), b"new");
        assert!(!dir.join(INCOMING).exists());
        assert!(!dir.join("nexus.db-wal").exists());
        let _ = std::fs::remove_dir_all(&dir);
        assert_eq!(preview_dir(Path::new("/x/Roaming/com.nexus.productivity"), "com.nexus.productivity"), Some(PathBuf::from("/x/Roaming/com.nexus.productivity.preview")));
    }

    #[test]
    fn the_preview_starts_from_the_real_data_each_time_and_never_changes_it() {
        let root = std::env::temp_dir().join(format!("nexus-preview-real-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let (normal, preview) = (root.join("com.nexus.productivity"), root.join("com.nexus.productivity.preview"));
        std::fs::create_dir_all(&preview).expect("dir");
        assert!(!copy_real_data(&preview), "no normal NEXUS here");
        assert!(!copy_real_data(&normal), "and never from the normal one");
        let (real_db, db) = (normal.join("nexus.db"), preview.join("nexus.db"));
        let value = |p: &Path| nexus_core::Store::open(p).expect("opens").get_setting("mark").expect("reads");
        // the normal NEXUS is running: its database stays open all along
        let real = nexus_core::Store::open(&real_db).expect("real");
        real.set_setting("mark", &serde_json::json!("real")).expect("write");
        for _ in 0..2 {
            assert!(copy_real_data(&preview));
            assert!(take_incoming(&preview, &db).expect("taken"));
            let trial = nexus_core::Store::open(&db).expect("preview");
            assert_eq!(trial.get_setting("mark").expect("reads"), Some(serde_json::json!("real")));
            trial.set_setting("mark", &serde_json::json!("tried")).expect("write");
        }
        assert_eq!(real.get_setting("mark").expect("reads"), Some(serde_json::json!("real")));
        drop(real);
        // and when it is closed
        assert!(copy_real_data(&preview) && take_incoming(&preview, &db).expect("taken"));
        assert_eq!(value(&db), Some(serde_json::json!("real")));
        let _ = std::fs::remove_dir_all(&root);
    }
}
