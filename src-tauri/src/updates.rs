//! Update check and opening links in the browser.
//!
//! The check asks GitHub for the latest published release of NEXUS and hands
//! its version and download page to the UI, which compares it with the running
//! version. The user can open the release page and run the installer by hand,
//! or let NEXUS do it: `update_install` downloads the published installer,
//! checks it against the checksum published for it, and runs it in passive
//! mode (a progress bar and nothing to click), after which NEXUS starts again.
//! Either way all data is kept: it lives in the user's profile, not in the
//! program folder.
//!
//! The check has two routes. GitHub's API answers everything in one request,
//! but it allows only a few anonymous requests an hour from one internet
//! address, so on a shared connection it can refuse, and some networks cannot
//! reach it. When it fails, the same answer is read from the public release
//! pages: the "latest" address forwards to the newest release, and the
//! installer's checksum is published next to the installer.
//!
//! With "Get test builds" on (Settings → About), the check also reads the list of releases,
//! which includes pre-releases: test versions published for trying out before everyone gets
//! them. The newest of the two is offered. Without the setting, pre-releases are never offered,
//! because GitHub's "latest" release is always a full release.

use std::path::PathBuf;
use std::sync::Mutex;

use nexus_core::update::{installer_name, is_rate_limit, newest_release, parse_sha256, refusal, tag_from_release_url, version_key};
use serde::Serialize;
use serde_json::Value;
use sha2::{Digest, Sha256};

use crate::state::CmdResult;

/// Installers are only ever taken from this project's own releases.
const DOWNLOADS: &str = "https://github.com/KinyanjuiJonathan/NEXUS/releases/download/";
const INSTALLER_SUFFIX: &str = "-setup.exe";
const AGENT: &str = "NEXUS-desktop";

/// Where releases are looked up. Only the tests use other addresses.
struct Source<'a> {
    /// GitHub's API: the latest release as JSON.
    api: &'a str,
    /// GitHub's API: the most recent releases, pre-releases included, as JSON.
    list: &'a str,
    /// Forwards to the page of the newest release.
    latest_page: &'a str,
    /// A release's page is this followed by its tag.
    release_page: &'a str,
    /// A release's files are under this, in a folder named after its tag.
    downloads: &'a str,
}

const GITHUB: Source = Source {
    api: "https://api.github.com/repos/KinyanjuiJonathan/NEXUS/releases/latest",
    list: "https://api.github.com/repos/KinyanjuiJonathan/NEXUS/releases?per_page=20",
    latest_page: "https://github.com/KinyanjuiJonathan/NEXUS/releases/latest",
    release_page: "https://github.com/KinyanjuiJonathan/NEXUS/releases/tag/",
    downloads: DOWNLOADS,
};

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Release {
    /// The release tag, e.g. "v1.2.0".
    pub version: String,
    pub name: String,
    pub notes: String,
    pub url: String,
    pub published_at: String,
    /// The Windows installer of this release and its published SHA-256 (empty when the release has none).
    pub installer_url: String,
    pub installer_sha256: String,
    pub installer_size: u64,
    /// A test build (a pre-release on GitHub), offered only with "Get test builds" on.
    pub prerelease: bool,
}

fn client(follow_forwards: bool) -> Result<reqwest::Client, String> {
    let builder = reqwest::Client::builder().connect_timeout(std::time::Duration::from_secs(8)).timeout(std::time::Duration::from_secs(15));
    let builder = if follow_forwards { builder } else { builder.redirect(reqwest::redirect::Policy::none()) };
    builder.build().map_err(|e| e.to_string())
}

/// What went wrong with a request, down to its cause. The outer message only names the address;
/// the cause says whether it was the name lookup, the connection, the certificate or the wait.
fn why(e: &reqwest::Error) -> String {
    if e.is_timeout() {
        return "no answer within 15 seconds".into();
    }
    let mut causes: Vec<String> = Vec::new();
    let mut next = std::error::Error::source(e);
    while let Some(cause) = next {
        let text = cause.to_string();
        if !text.is_empty() && causes.last() != Some(&text) {
            causes.push(text);
        }
        next = cause.source();
    }
    if causes.is_empty() {
        // no cause was recorded: say what kind of failure it was, without repeating the address
        if e.is_connect() { "the connection could not be made".into() } else { "the request failed".into() }
    } else {
        causes.join(": ")
    }
}

/// The latest published release, or None when nothing has been published yet. With `test_builds`,
/// the newest test build (pre-release) when it is newer than the latest full release.
#[tauri::command]
pub async fn update_check(test_builds: Option<bool>) -> CmdResult<Option<Release>> {
    with_test_builds(&GITHUB, test_builds.unwrap_or(false)).await
}

async fn with_test_builds(source: &Source<'_>, test_builds: bool) -> CmdResult<Option<Release>> {
    let stable = check(source).await;
    if !test_builds {
        return stable;
    }
    // Test builds are an extra: when the list cannot be read, the full release is still offered.
    let Ok(Some(test)) = from_list(source.list).await else { return stable };
    match &stable {
        Ok(Some(full)) if version_key(&full.version) >= version_key(&test.version) => stable,
        _ => Ok(Some(test)),
    }
}

/// The newest release in GitHub's list of releases, pre-releases included.
async fn from_list(url: &str) -> Result<Option<Release>, String> {
    let resp = client(true)?
        .get(url)
        .header("user-agent", AGENT)
        .header("accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| why(&e))?;
    if !resp.status().is_success() {
        return Err(format!("{}", resp.status().as_u16()));
    }
    let v: Value = resp.json().await.map_err(|e| e.to_string())?;
    let list = v.as_array().cloned().unwrap_or_default();
    let tags: Vec<(&str, bool)> = list.iter().map(|r| (r["tag_name"].as_str().unwrap_or_default(), r["draft"].as_bool().unwrap_or(true))).collect();
    Ok(newest_release(&tags).map(|i| release_from(&list[i])))
}

/// A release as GitHub's API describes it.
fn release_from(v: &Value) -> Release {
    let text = |k: &str| v[k].as_str().unwrap_or_default().to_string();
    // This release's own NEXUS installer, by its exact name; never NEXUS Preview's, which sits beside it.
    let own = installer_name(v["tag_name"].as_str().unwrap_or_default());
    let assets = v["assets"].as_array();
    let installer = assets
        .and_then(|a| a.iter().find(|x| own.is_some() && x["name"].as_str() == own.as_deref()))
        .or_else(|| assets.and_then(|a| a.iter().find(|x| x["name"].as_str().is_some_and(is_nexus_installer))));
    let asset = |k: &str| installer.and_then(|x| x[k].as_str()).unwrap_or_default().to_string();
    Release {
        version: text("tag_name"),
        name: text("name"),
        notes: text("body"),
        url: text("html_url"),
        published_at: text("published_at"),
        installer_url: asset("browser_download_url"),
        installer_sha256: asset("digest").trim_start_matches("sha256:").to_ascii_lowercase(),
        installer_size: installer.and_then(|x| x["size"].as_u64()).unwrap_or(0),
        prerelease: v["prerelease"].as_bool().unwrap_or(false),
    }
}

async fn check(source: &Source<'_>) -> CmdResult<Option<Release>> {
    let api_error = match from_api(source.api).await {
        Ok(found) => return Ok(found),
        Err(e) => e,
    };
    // The API said no, or could not be reached. The release pages are not limited to a few requests an hour,
    // so the answer is looked for there before giving up.
    match from_pages(source).await {
        Ok(Some(found)) => Ok(Some(found)),
        Ok(None) => Err(api_error),
        Err(_) => Err(format!("{api_error} The releases page could not be reached either.")),
    }
}

/// The latest release as GitHub's API describes it.
async fn from_api(url: &str) -> Result<Option<Release>, String> {
    let resp = client(true)?
        .get(url)
        .header("user-agent", AGENT)
        .header("accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("Could not reach the update server ({}).", why(&e)))?;
    let status = resp.status();
    if status.as_u16() == 404 {
        return Ok(None);
    }
    if !status.is_success() {
        let header = |k: &str| resp.headers().get(k).and_then(|v| v.to_str().ok());
        let limited = is_rate_limit(status.as_u16(), header("x-ratelimit-remaining"), header("retry-after"));
        return Err(refusal(status.as_u16(), limited));
    }
    let v: Value = resp.json().await.map_err(|e| format!("Unexpected answer from the update server: {e}"))?;
    let release = release_from(&v);
    Ok((!release.version.is_empty()).then_some(release))
}

/// The latest release as the public release pages show it, without the API. None when they do not say.
async fn from_pages(source: &Source<'_>) -> Result<Option<Release>, String> {
    // The "latest" address answers with a forward to the newest release's page. Its tag is in that address.
    let resp = client(false)?.get(source.latest_page).header("user-agent", AGENT).send().await.map_err(|e| why(&e))?;
    let forward = resp.headers().get(reqwest::header::LOCATION).and_then(|v| v.to_str().ok());
    let Some(tag) = forward.and_then(tag_from_release_url) else { return Ok(None) };
    let Some(file) = installer_name(&tag) else { return Ok(None) };
    let installer = format!("{}{tag}/{file}", source.downloads);
    // The checksum published next to the installer. Without one, the update is offered through the download page.
    let sha256 = match client(true)?.get(format!("{installer}.sha256")).header("user-agent", AGENT).send().await {
        Ok(r) if r.status().is_success() => r.bytes().await.ok().and_then(|b| parse_sha256(&String::from_utf8_lossy(&b[..b.len().min(512)]))),
        _ => None,
    };
    Ok(Some(Release {
        name: format!("NEXUS {tag}"),
        notes: String::new(),
        url: format!("{}{tag}", source.release_page),
        published_at: String::new(),
        installer_url: if sha256.is_some() { installer } else { String::new() },
        installer_sha256: sha256.unwrap_or_default(),
        installer_size: 0,
        prerelease: false,
        version: tag,
    }))
}

/// A NEXUS installer, not NEXUS Preview's (from before 1.1.56 its name also ended in "-setup.exe").
fn is_nexus_installer(name: &str) -> bool {
    name.ends_with(INSTALLER_SUFFIX) && !name.to_ascii_lowercase().contains("preview")
}

/// Download this project's installer, check it against its published checksum, run it without
/// its wizard pages and close NEXUS so it can be replaced. The installer starts NEXUS again.
#[tauri::command]
pub async fn update_install(app: tauri::AppHandle, url: String, sha256: String) -> CmdResult<()> {
    let path = download(&url, &sha256).await?;
    run_installer(&path, true).map_err(|e| format!("Could not start the installer ({e})."))?;
    app.exit(0);
    Ok(())
}

/// An update that is downloaded and checked, waiting for a good moment: its file and SHA-256.
static STAGED: Mutex<Option<(PathBuf, String)>> = Mutex::new(None);

/// Download an update in the background and keep it ready.
#[tauri::command]
pub async fn update_stage(url: String, sha256: String) -> CmdResult<()> {
    let path = download(&url, &sha256).await?;
    *STAGED.lock().unwrap_or_else(|e| e.into_inner()) = Some((path, sha256.trim().to_ascii_lowercase()));
    Ok(())
}

/// Forget the waiting update ("Later").
#[tauri::command]
pub fn update_unstage() {
    STAGED.lock().unwrap_or_else(|e| e.into_inner()).take();
}

/// The waiting update, if its file is still exactly what was checked.
fn take_staged() -> Option<PathBuf> {
    let (path, want) = STAGED.lock().unwrap_or_else(|e| e.into_inner()).take()?;
    let bytes = std::fs::read(&path).ok()?;
    (format!("{:x}", Sha256::digest(&bytes)) == want).then_some(path)
}

/// Install the waiting update now; NEXUS closes and comes back updated.
#[tauri::command]
pub async fn update_run_staged(app: tauri::AppHandle) -> CmdResult<()> {
    let path = take_staged().ok_or("The downloaded update is no longer there.")?;
    run_installer(&path, true).map_err(|e| format!("Could not start the installer ({e})."))?;
    app.exit(0);
    Ok(())
}

/// NEXUS is being closed: a waiting update is installed on the way out, without opening NEXUS again.
pub fn install_on_quit() {
    if let Some(path) = take_staged() {
        let _ = run_installer(&path, false);
    }
}

/// Download an installer of this project and check it against its published SHA-256.
async fn download(url: &str, sha256: &str) -> CmdResult<PathBuf> {
    let plain = url.chars().all(|c| c.is_ascii_alphanumeric() || "/:._-".contains(c));
    if !url.starts_with(DOWNLOADS) || !is_nexus_installer(url.rsplit('/').next().unwrap_or_default()) || url.contains("..") || !plain {
        return Err("That is not a NEXUS installer.".into());
    }
    let want = sha256.trim().to_ascii_lowercase();
    if want.len() != 64 || !want.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("This release has no published checksum, so it cannot be installed automatically. Use the download page instead.".into());
    }
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(600))
        .build()
        .map_err(|e| e.to_string())?;
    let resp = client
        .get(url)
        .header("user-agent", "NEXUS-desktop")
        .send()
        .await
        .map_err(|e| format!("Could not download the update ({e})."))?;
    if !resp.status().is_success() {
        return Err(format!("The download failed ({}).", resp.status().as_u16()));
    }
    let bytes = resp.bytes().await.map_err(|e| format!("The download was interrupted ({e})."))?;
    let got = format!("{:x}", Sha256::digest(&bytes));
    if got != want {
        return Err("The downloaded file does not match its published checksum. Nothing was installed.".into());
    }
    let dir = std::env::temp_dir().join("nexus-update");
    std::fs::create_dir_all(&dir).map_err(|e| format!("Could not save the update ({e})."))?;
    let path = dir.join(url.rsplit('/').next().unwrap_or("NEXUS-setup.exe"));
    std::fs::write(&path, &bytes).map_err(|e| format!("Could not save the update ({e})."))?;
    Ok(path)
}

/// /P: progress bar only, no pages. /R: start NEXUS again afterwards. /UPDATE: replace the installed version in place.
#[cfg(windows)]
fn run_installer(path: &std::path::Path, reopen: bool) -> std::io::Result<()> {
    std::process::Command::new(path).args(if reopen { &["/P", "/R", "/UPDATE"][..] } else { &["/P", "/UPDATE"][..] }).spawn().map(|_| ())
}

#[cfg(not(windows))]
fn run_installer(_path: &std::path::Path, _reopen: bool) -> std::io::Result<()> {
    Err(std::io::Error::new(std::io::ErrorKind::Unsupported, "updates install themselves on Windows only"))
}

/// Windows settings pages NEXUS may open: sound devices, and the microphone and speech privacy switches.
const SETTINGS_PAGES: [&str; 3] = ["ms-settings:sound", "ms-settings:privacy-microphone", "ms-settings:privacy-speech"];

/// Open a link in the default browser (or mail program). Only GitHub pages of this project, mailto links and a few Windows settings pages are allowed.
#[tauri::command]
pub fn open_external(url: String) -> CmdResult<()> {
    // GitHub's page for a new key, for connecting release control (Settings → About).
    let key_page = url == "https://github.com/settings/personal-access-tokens/new";
    let allowed = url.starts_with("https://github.com/KinyanjuiJonathan/") || key_page || url.starts_with("mailto:") || SETTINGS_PAGES.contains(&url.as_str());
    if !allowed || url.contains('"') || url.chars().any(|c| c.is_control()) {
        return Err("That link cannot be opened from here.".into());
    }
    open(&url).map_err(|e| format!("Could not open the link ({e})."))
}

#[cfg(windows)]
fn open(url: &str) -> std::io::Result<()> {
    // rundll32 hands the URL to the default handler without a shell in between
    std::process::Command::new("rundll32").args(["url.dll,FileProtocolHandler", url]).spawn().map(|_| ())
}

#[cfg(not(windows))]
fn open(url: &str) -> std::io::Result<()> {
    std::process::Command::new(if cfg!(target_os = "macos") { "open" } else { "xdg-open" }).arg(url).spawn().map(|_| ())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Read, Write};
    use std::net::TcpListener;

    type Answer = (u16, Vec<(&'static str, String)>, String);

    /// A stand-in for GitHub on this computer: every request is answered with what `route` says for its
    /// path. "{base}" in a header value is replaced with the stand-in's own address.
    fn serve(route: impl Fn(&str) -> Answer + Send + 'static) -> String {
        let listener = TcpListener::bind("127.0.0.1:0").expect("a free port");
        let base = format!("http://{}", listener.local_addr().expect("an address"));
        let own = base.clone();
        std::thread::spawn(move || {
            for stream in listener.incoming() {
                let Ok(mut stream) = stream else { continue };
                let mut buf = [0u8; 4096];
                let n = stream.read(&mut buf).unwrap_or(0);
                let head = String::from_utf8_lossy(&buf[..n]).to_string();
                let path = head.split_whitespace().nth(1).unwrap_or("/");
                let (status, headers, body) = route(path);
                let mut out = format!("HTTP/1.1 {status} Answer\r\ncontent-length: {}\r\nconnection: close\r\n", body.len());
                for (k, v) in headers {
                    out.push_str(&format!("{k}: {}\r\n", v.replace("{base}", &own)));
                }
                out.push_str("\r\n");
                out.push_str(&body);
                let _ = stream.write_all(out.as_bytes());
            }
        });
        base
    }

    fn run(base: &str) -> CmdResult<Option<Release>> {
        run_with(base, false)
    }

    fn run_with(base: &str, test_builds: bool) -> CmdResult<Option<Release>> {
        let api = format!("{base}/api/latest");
        let list = format!("{base}/api/list");
        let latest_page = format!("{base}/releases/latest");
        let release_page = format!("{base}/releases/tag/");
        let downloads = format!("{base}/releases/download/");
        tauri::async_runtime::block_on(with_test_builds(&Source { api: &api, list: &list, latest_page: &latest_page, release_page: &release_page, downloads: &downloads }, test_builds))
    }

    const SUM: &str = "2ac0f6145ae7a2b3f6fcefc032a8077963a6fb7947d9ce6dce831da33fb0d7c0";
    const LIMITED: fn() -> Answer = || (403, vec![("x-ratelimit-remaining", "0".into())], r#"{"message":"API rate limit exceeded"}"#.into());

    fn pages(path: &str, with_checksum: bool) -> Answer {
        match path {
            "/releases/latest" => (302, vec![("location", "{base}/releases/tag/v9.8.7".into())], String::new()),
            "/releases/download/v9.8.7/NEXUS_9.8.7_x64-setup.exe.sha256" if with_checksum => (200, vec![], format!("{SUM}  NEXUS_9.8.7_x64-setup.exe\n")),
            _ => (404, vec![], "Not Found".into()),
        }
    }

    #[test]
    fn a_waiting_update_runs_only_if_it_is_still_the_file_that_was_checked() {
        let file = std::env::temp_dir().join(format!("nexus-staged-{}.exe", std::process::id()));
        std::fs::write(&file, b"good").expect("write");
        let sum = format!("{:x}", Sha256::digest(b"good"));
        let stage = || *STAGED.lock().expect("lock") = Some((file.clone(), sum.clone()));
        stage();
        assert_eq!(take_staged(), Some(file.clone()));
        assert_eq!(take_staged(), None, "used once");
        stage();
        std::fs::write(&file, b"swapped").expect("write");
        assert_eq!(take_staged(), None);
        stage();
        update_unstage();
        assert_eq!(take_staged(), None);
        let _ = std::fs::remove_file(&file);
    }

    #[test]
    fn the_update_is_never_the_preview_installer() {
        // As GitHub lists them: "NEXUS-Preview_…" sorts before "NEXUS_…".
        let v: Value = serde_json::from_str(r#"{"tag_name":"v1.1.55","assets":[
            {"name":"NEXUS-Preview_1.1.55_x64-setup.exe","size":1,"digest":"sha256:aa","browser_download_url":"https://x/NEXUS-Preview_1.1.55_x64-setup.exe"},
            {"name":"NEXUS-Preview_1.1.55_x64-setup.exe.sha256","size":1},
            {"name":"NEXUS_1.1.55_x64-setup.exe","size":2,"digest":"sha256:bb","browser_download_url":"https://x/NEXUS_1.1.55_x64-setup.exe"}]}"#).unwrap();
        let r = release_from(&v);
        assert_eq!(r.installer_url, "https://x/NEXUS_1.1.55_x64-setup.exe");
        assert_eq!(r.installer_sha256, "bb");
        assert!(!is_nexus_installer("NEXUS-Preview_1.1.55_x64-setup.exe"));
        assert!(!is_nexus_installer("NEXUS-Preview_1.1.56_x64-preview.exe"));
        assert!(is_nexus_installer("NEXUS_1.1.56_x64-setup.exe"));
    }

    #[test]
    fn the_api_answer_is_used_when_it_comes() {
        let base = serve(|path| match path {
            "/api/latest" => (
                200,
                vec![("content-type", "application/json".into())],
                format!(
                    r#"{{"tag_name":"v9.8.7","name":"NEXUS v9.8.7","body":"notes","html_url":"https://example.invalid/r","published_at":"2026-11-29T10:04:31Z","assets":[{{"name":"NEXUS_9.8.7_x64_en-US.msi","size":7}},{{"name":"NEXUS_9.8.7_x64-setup.exe","size":5239478,"digest":"sha256:{}","browser_download_url":"https://example.invalid/NEXUS_9.8.7_x64-setup.exe"}}]}}"#,
                    SUM.to_ascii_uppercase()
                ),
            ),
            _ => (500, vec![], String::new()),
        });
        let r = run(&base).expect("an answer").expect("a release");
        assert_eq!(r.version, "v9.8.7");
        assert_eq!(r.installer_url, "https://example.invalid/NEXUS_9.8.7_x64-setup.exe");
        assert_eq!(r.installer_sha256, SUM);
        assert_eq!(r.installer_size, 5239478);
        assert_eq!(r.notes, "notes");
    }

    #[test]
    fn a_refusal_by_the_api_is_answered_from_the_release_pages() {
        let base = serve(|path| if path == "/api/latest" { LIMITED() } else { pages(path, true) });
        let r = run(&base).expect("an answer").expect("a release");
        assert_eq!(r.version, "v9.8.7");
        assert_eq!(r.url, format!("{base}/releases/tag/v9.8.7"));
        assert_eq!(r.installer_url, format!("{base}/releases/download/v9.8.7/NEXUS_9.8.7_x64-setup.exe"));
        // with its checksum, so it can still be installed in one click
        assert_eq!(r.installer_sha256, SUM);
    }

    #[test]
    fn without_a_published_checksum_the_update_is_offered_through_the_download_page() {
        let base = serve(|path| if path == "/api/latest" { (502, vec![], String::new()) } else { pages(path, false) });
        let r = run(&base).expect("an answer").expect("a release");
        assert_eq!(r.version, "v9.8.7");
        assert_eq!(r.installer_url, "");
        assert_eq!(r.installer_sha256, "");
        assert_eq!(r.url, format!("{base}/releases/tag/v9.8.7"));
    }

    fn release_json(tag: &str, prerelease: bool, draft: bool) -> String {
        format!(r#"{{"tag_name":"{tag}","name":"NEXUS {tag}","body":"","html_url":"https://example.invalid/{tag}","published_at":"","prerelease":{prerelease},"draft":{draft},"assets":[]}}"#)
    }

    #[test]
    fn test_builds_are_offered_only_when_asked_for_and_newer() {
        let base = serve(|path| match path {
            "/api/latest" => (200, vec![], release_json("v1.1.47", false, false)),
            "/api/list" => (200, vec![], format!("[{},{},{}]", release_json("v1.1.50", true, true), release_json("v1.1.49", true, false), release_json("v1.1.47", false, false))),
            _ => (404, vec![], String::new()),
        });
        // without the setting: the full release, never a pre-release
        let r = run_with(&base, false).expect("an answer").expect("a release");
        assert_eq!((r.version.as_str(), r.prerelease), ("v1.1.47", false));
        // with it: the newest test build that is not a draft
        let r = run_with(&base, true).expect("an answer").expect("a release");
        assert_eq!((r.version.as_str(), r.prerelease), ("v1.1.49", true));
    }

    #[test]
    fn a_full_release_wins_over_an_older_test_build_and_a_broken_list_is_ignored() {
        let base = serve(|path| match path {
            "/api/latest" => (200, vec![], release_json("v1.1.49", false, false)),
            "/api/list" => (200, vec![], format!("[{}]", release_json("v1.1.48", true, false))),
            _ => (404, vec![], String::new()),
        });
        assert_eq!(run_with(&base, true).expect("an answer").expect("a release").version, "v1.1.49");
        let broken = serve(|path| if path == "/api/latest" { (200, vec![], release_json("v1.1.47", false, false)) } else { (500, vec![], String::new()) });
        assert_eq!(run_with(&broken, true).expect("an answer").expect("a release").version, "v1.1.47");
    }

    #[test]
    fn nothing_published_is_not_an_error() {
        let base = serve(|_| (404, vec![], r#"{"message":"Not Found"}"#.into()));
        assert!(run(&base).expect("an answer").is_none());
    }

    #[test]
    fn when_neither_route_answers_the_reason_is_given() {
        // the API refuses for too many requests, and the "latest" address does not forward anywhere
        let base = serve(|path| if path == "/api/latest" { LIMITED() } else { (200, vec![], "<html>".into()) });
        let e = run(&base).expect_err("an error");
        assert!(e.contains("limiting"), "{e}");

        // nothing is listening at all
        let port = TcpListener::bind("127.0.0.1:0").expect("a free port").local_addr().expect("an address").port();
        let e = run(&format!("http://127.0.0.1:{port}")).expect_err("an error");
        assert!(e.starts_with("Could not reach the update server ("), "{e}");
        assert!(e.ends_with("The releases page could not be reached either."), "{e}");
        // the cause is named, not just the address
        assert!(!e.contains("/api/latest"), "{e}");
    }
}
