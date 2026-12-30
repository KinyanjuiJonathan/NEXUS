//! The parts of the update check that need no network: reading a version out
//! of a release address, naming the installer of a version, reading a published
//! checksum, and putting a refusal by the server into words.
//!
//! The check itself lives in the app (`src-tauri/src/updates.rs`). It asks
//! GitHub's API first. That API allows few anonymous requests an hour from one
//! internet address, so on a shared connection it can refuse; the app then
//! reads the same answer from the public release pages, using what is here.

/// A release tag of this project: "v" and a dotted number, such as "v1.2.3".
/// Nothing else is ever used to build a download address.
pub fn is_version_tag(tag: &str) -> bool {
    let Some(version) = tag.strip_prefix('v') else { return false };
    let parts: Vec<&str> = version.split('.').collect();
    (2..=4).contains(&parts.len()) && parts.iter().all(|p| !p.is_empty() && p.len() <= 6 && p.bytes().all(|b| b.is_ascii_digit()))
}

/// The tag a release page address is for: ".../releases/tag/v1.2.3" gives "v1.2.3".
/// This is where the "latest release" address forwards to.
pub fn tag_from_release_url(url: &str) -> Option<String> {
    let rest = url.split("/releases/tag/").nth(1)?;
    let tag = rest.split(['?', '#', '/']).next()?.trim();
    is_version_tag(tag).then(|| tag.to_string())
}

/// The Windows installer of a release: "NEXUS_1.2.3_x64-setup.exe" for "v1.2.3".
pub fn installer_name(tag: &str) -> Option<String> {
    is_version_tag(tag).then(|| format!("NEXUS_{}_x64-setup.exe", &tag[1..]))
}

/// The installer of NEXUS Preview, the side-by-side copy built for test builds (own name, own data folder).
/// Since 1.1.56 it does not end in "-setup.exe": NEXUS up to 1.1.55 took the first release file ending
/// in "-setup.exe" as its update, which was this one, and installed the Preview instead of updating.
pub fn preview_installer_name(tag: &str) -> Option<String> {
    is_version_tag(tag).then(|| format!("NEXUS-Preview_{}_x64-preview.exe", &tag[1..]))
}

// ---------------------------------------------------------------- release control

/// A withdrawn release keeps its page, with this at the end of its name. Copies of NEXUS that have it
/// installed go back to the latest full release.
pub const WITHDRAWN: &str = " (withdrawn)";

pub fn is_withdrawn(name: &str) -> bool {
    name.trim_end().ends_with(WITHDRAWN.trim_start())
}

pub fn withdrawn_name(name: &str) -> String {
    format!("{}{WITHDRAWN}", restored_name(name))
}

/// Marks a test build approved for the next bundled release (1.1.57 on): kept in its name on GitHub,
/// so every PC with release control (and NEXUS Preview) sees the same approvals.
pub const APPROVED: &str = " (approved)";

pub fn is_approved(name: &str) -> bool {
    name.trim_end().ends_with(APPROVED.trim_start())
}

pub fn approved_name(name: &str) -> String {
    format!("{}{APPROVED}", restored_name(name))
}

/// A release's plain name, without "(withdrawn)" or "(approved)" (for publishing it).
pub fn restored_name(name: &str) -> String {
    let mut t = name.trim_end();
    for mark in [WITHDRAWN, APPROVED] {
        t = t.strip_suffix(mark.trim_start()).map(str::trim_end).unwrap_or(t);
    }
    t.to_string()
}

/// Release notes for a bundle: the notes of each version in it (newest first, each under its own
/// heading, hidden markers removed), then the data-format marker of the newest. `parts` is
/// (version tag, notes), oldest first, the last being the release that is published.
pub fn bundle_notes(parts: &[(String, String)]) -> String {
    let clean = |n: &str| {
        let mut out = String::new();
        let mut rest = n;
        while let Some(i) = rest.find("<!--") {
            out.push_str(&rest[..i]);
            rest = rest[i..].find("-->").map_or("", |j| &rest[i + j + 3..]);
        }
        out.push_str(rest);
        out.trim().to_string()
    };
    let Some((_, newest)) = parts.last() else { return String::new() };
    if parts.len() == 1 {
        return newest.clone();
    }
    let mut out = format!("This update brings together {} test builds.\n\n", parts.len());
    for (tag, notes) in parts.iter().rev() {
        out.push_str(&format!("### {tag}\n\n{}\n\n", clean(notes)));
    }
    // the data format and the build number stay readable for every copy
    let markers: Vec<&str> = ["<!-- nexus-schema:", "<!-- nexus-build:"].iter().filter_map(|m| newest.find(m).and_then(|i| newest[i..].find("-->").map(|j| &newest[i..i + j + 3]))).collect();
    if markers.is_empty() {
        out = out.trim_end().to_string();
    } else {
        out.push_str(&markers.join("\n"));
    }
    out
}

/// The marker each release's notes carry from 1.1.51 on: the data format (schema version) of its database.
pub fn schema_marker(version: i64) -> String {
    format!("<!-- nexus-schema: {version} -->")
}

/// The data format a release uses: its marker, or for releases published before markers, what is known
/// (v1.1.30 to v1.1.50 all use format 6). None when it cannot be told.
pub fn schema_of(tag: &str, notes: &str) -> Option<i64> {
    if let Some(i) = notes.find("<!-- nexus-schema:") {
        let rest = &notes[i + "<!-- nexus-schema:".len()..];
        let end = rest.find("-->")?;
        return rest[..end].trim().parse().ok();
    }
    let v = version_key(tag)?;
    ([1, 1, 30, 0]..=[1, 1, 50, 0]).contains(&v).then_some(6)
}

/// Whether copies on data format `current` can go back to a release on format `target`. An older NEXUS
/// refuses a database a newer one has changed, so a roll-back across a change in format would stop
/// every copy at the recovery screen: those are refused, and so are formats that cannot be told.
pub fn can_roll_back(current: Option<i64>, target: Option<i64>) -> Result<(), String> {
    match (current, target) {
        (Some(c), Some(t)) if c == t => Ok(()),
        (Some(c), Some(t)) if t < c => Err(format!(
            "That version uses an older data format ({t}) than the current one ({c}), so it could not open the data saved since. Publish a fixed version instead."
        )),
        (Some(c), Some(t)) => Err(format!("That version uses a newer data format ({t}) than the current one ({c}).")),
        _ => Err("The data format of one of these versions is not known, so going back could leave copies unable to open their data.".into()),
    }
}

/// The SHA-256 in a published checksum file ("<64 hex digits>  <file name>"), in lower case.
pub fn parse_sha256(text: &str) -> Option<String> {
    let first = text.trim_start_matches('\u{feff}').split_whitespace().next()?;
    (first.len() == 64 && first.bytes().all(|b| b.is_ascii_hexdigit())).then(|| first.to_ascii_lowercase())
}

/// Whether an answer is GitHub saying "too many requests from this address": 403 or 429 with
/// nothing left of the hourly allowance, or with a time to wait.
pub fn is_rate_limit(status: u16, remaining: Option<&str>, retry_after: Option<&str>) -> bool {
    (status == 403 || status == 429) && (remaining.map(str::trim) == Some("0") || retry_after.is_some())
}

/// Why the update server said no, in words.
pub fn refusal(status: u16, rate_limited: bool) -> String {
    if rate_limited {
        "GitHub is limiting how often this internet connection may ask for updates right now (this happens on shared connections).".to_string()
    } else {
        format!("The update server answered with an error ({status}).")
    }
}

/// The numbers of a version tag, for comparing: "v1.2.3" gives [1, 2, 3, 0].
pub fn version_key(tag: &str) -> Option<[u64; 4]> {
    if !is_version_tag(tag) {
        return None;
    }
    let mut key = [0u64; 4];
    for (slot, part) in key.iter_mut().zip(tag[1..].split('.')) {
        *slot = part.parse().ok()?;
    }
    Some(key)
}

/// Which of the listed releases is the newest version, leaving out drafts and anything that is
/// not a version tag. Each entry is (tag, draft). Used for the test-builds channel, where a
/// pre-release can be newer than the latest full release.
pub fn newest_release(releases: &[(&str, bool)]) -> Option<usize> {
    releases
        .iter()
        .enumerate()
        .filter(|(_, (tag, draft))| !draft && is_version_tag(tag))
        .max_by_key(|(_, (tag, _))| version_key(tag))
        .map(|(i, _)| i)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn withdrawn_releases_are_named_and_restored() {
        assert!(!is_withdrawn("NEXUS v1.1.51"));
        assert_eq!(withdrawn_name("NEXUS v1.1.51"), "NEXUS v1.1.51 (withdrawn)");
        assert!(is_withdrawn("NEXUS v1.1.51 (withdrawn)"));
        assert_eq!(withdrawn_name("NEXUS v1.1.51 (withdrawn)"), "NEXUS v1.1.51 (withdrawn)");
        assert_eq!(restored_name("NEXUS v1.1.51 (withdrawn)"), "NEXUS v1.1.51");
        assert_eq!(restored_name("NEXUS v1.1.51"), "NEXUS v1.1.51");
        assert_eq!(preview_installer_name("v1.1.51").as_deref(), Some("NEXUS-Preview_1.1.51_x64-preview.exe"));
        assert_eq!(preview_installer_name("latest"), None);
    }

    #[test]
    fn data_formats_come_from_the_marker_or_what_is_known() {
        let notes = format!("What changed…\n\n{}", schema_marker(7));
        assert_eq!(schema_of("v1.2.0", &notes), Some(7));
        assert_eq!(schema_of("v1.1.47", "no marker"), Some(6));
        assert_eq!(schema_of("v1.1.30", ""), Some(6));
        assert_eq!(schema_of("v1.1.29", ""), None);
        assert_eq!(schema_of("v1.1.51", ""), None);
        assert_eq!(schema_of("v1.1.51", "<!-- nexus-schema: x -->"), None);
    }

    #[test]
    fn roll_backs_only_within_one_data_format() {
        assert!(can_roll_back(Some(6), Some(6)).is_ok());
        assert!(can_roll_back(Some(7), Some(6)).unwrap_err().contains("older data format"));
        assert!(can_roll_back(Some(6), Some(7)).is_err());
        assert!(can_roll_back(None, Some(6)).is_err());
        assert!(can_roll_back(Some(6), None).is_err());
    }

    #[test]
    fn the_newest_version_is_picked_from_a_list_of_releases() {
        assert_eq!(version_key("v1.1.49"), Some([1, 1, 49, 0]));
        assert_eq!(version_key("v1.10.0"), Some([1, 10, 0, 0]));
        assert_eq!(version_key("nightly"), None);
        // v1.1.49 is a pre-release, v1.1.50 a draft: the newest that is not a draft wins
        let list = [("v1.1.47", false), ("v1.1.49", false), ("v1.1.50", true), ("v1.1.9", false), ("nightly", false)];
        assert_eq!(newest_release(&list), Some(1));
        // numbers, not letters: 1.10 is newer than 1.9
        assert_eq!(newest_release(&[("v1.9.0", false), ("v1.10.0", false)]), Some(1));
        assert_eq!(newest_release(&[("v1.0.0", true)]), None);
        assert_eq!(newest_release(&[]), None);
    }

    #[test]
    fn only_dotted_numbers_are_version_tags() {
        for ok in ["v1.2.3", "v1.1.30", "v2.0", "v10.20.30.4"] {
            assert!(is_version_tag(ok), "{ok}");
        }
        for bad in ["1.2.3", "v1", "v1.", "v1..2", "v1.2.x", "v1.2.3-beta", "v1.2.3/../x", "v", "", "latest", "v1.2.3.4.5", "v1234567.1"] {
            assert!(!is_version_tag(bad), "{bad}");
        }
    }

    #[test]
    fn the_tag_is_read_from_where_the_latest_link_leads() {
        assert_eq!(tag_from_release_url("https://github.com/KinyanjuiJonathan/NEXUS/releases/tag/v1.1.30").as_deref(), Some("v1.1.30"));
        assert_eq!(tag_from_release_url("/KinyanjuiJonathan/NEXUS/releases/tag/v2.0.1?x=1").as_deref(), Some("v2.0.1"));
        assert_eq!(tag_from_release_url("https://github.com/KinyanjuiJonathan/NEXUS/releases/tag/v1.2.3#notes").as_deref(), Some("v1.2.3"));
        // no release yet: the link leads to the list, not to a tag
        assert_eq!(tag_from_release_url("https://github.com/KinyanjuiJonathan/NEXUS/releases"), None);
        // a tag that is not a version is never turned into a download address
        assert_eq!(tag_from_release_url("https://github.com/x/y/releases/tag/nightly"), None);
        assert_eq!(tag_from_release_url("https://github.com/x/y/releases/tag/v1.2.3%2F..%2Fevil"), None);
    }

    #[test]
    fn the_installer_is_named_after_the_version() {
        assert_eq!(installer_name("v1.1.30").as_deref(), Some("NEXUS_1.1.30_x64-setup.exe"));
        assert_eq!(installer_name("1.1.30"), None);
        assert_eq!(installer_name("v1.1.30/../other"), None);
    }

    #[test]
    fn a_published_checksum_is_read_and_anything_else_refused() {
        let sum = "2AC0F6145AE7A2B3F6FCEFC032A8077963A6FB7947D9CE6DCE831DA33FB0D7C0";
        assert_eq!(parse_sha256(&format!("{sum}  NEXUS_1.1.30_x64-setup.exe\n")).as_deref(), Some(sum.to_ascii_lowercase().as_str()));
        assert_eq!(parse_sha256(&format!("\u{feff}{}\r\n", sum.to_ascii_lowercase())).as_deref(), Some(sum.to_ascii_lowercase().as_str()));
        assert_eq!(parse_sha256("Not Found"), None);
        assert_eq!(parse_sha256(""), None);
        assert_eq!(parse_sha256(&sum[..63]), None);
        assert_eq!(parse_sha256(&format!("{}z", &sum[..63])), None);
        assert_eq!(parse_sha256("<!DOCTYPE html><html>"), None);
    }

    #[test]
    fn a_refusal_for_too_many_requests_is_told_apart() {
        assert!(is_rate_limit(403, Some("0"), None));
        assert!(is_rate_limit(429, None, Some("60")));
        assert!(!is_rate_limit(403, Some("12"), None));
        assert!(!is_rate_limit(500, Some("0"), None));
        assert!(!is_rate_limit(404, None, None));
        assert!(refusal(403, true).contains("limiting"));
        assert_eq!(refusal(502, false), "The update server answered with an error (502).");
    }

    #[test]
    fn approvals_live_in_the_name() {
        assert_eq!(approved_name("NEXUS v1.1.54"), "NEXUS v1.1.54 (approved)");
        assert_eq!(approved_name("NEXUS v1.1.54 (approved)"), "NEXUS v1.1.54 (approved)");
        assert!(is_approved("NEXUS v1.1.54 (approved)") && !is_approved("NEXUS v1.1.54"));
        assert_eq!(withdrawn_name("NEXUS v1.1.54 (approved)"), "NEXUS v1.1.54 (withdrawn)");
        assert_eq!(restored_name("NEXUS v1.1.54 (approved)"), "NEXUS v1.1.54");
        assert_eq!(restored_name("NEXUS v1.1.54 (withdrawn)"), "NEXUS v1.1.54");
    }

    #[test]
    fn a_bundle_lists_every_version_newest_first_with_one_marker() {
        let parts = vec![("v1.1.53".to_string(), "Copy captures\n\n<!-- nexus-schema: 6 -->".to_string()), ("v1.1.54".to_string(), "Important stays\n<!-- nexus-schema: 6 -->".to_string())];
        let n = bundle_notes(&parts);
        assert!(n.starts_with("This update brings together 2 test builds."));
        assert!(n.find("### v1.1.54").unwrap() < n.find("### v1.1.53").unwrap());
        assert_eq!(n.matches("nexus-schema").count(), 1);
        assert!(n.ends_with("<!-- nexus-schema: 6 -->"));
        assert_eq!(bundle_notes(&parts[..1]), parts[0].1);
    }

}
