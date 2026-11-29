//! Linked chats: the Auto Typer sends text to a GPT conversation through
//! OpenAI's Responses API and shows the answer as it is written.
//!
//! * The API key lives in the Windows Credential Manager (`keyring`), never
//!   in the web UI or NEXUS's own files, like the key of the AI assistant.
//! * Requests go out from here, not from the web page; only the text the
//!   user sends, and the chat's own instructions, leave the PC.
//! * The answer streams back as `nexus://linkchat` events and can be cancelled.

use std::collections::HashSet;
use std::sync::Mutex;

use nexus_core::openai::{chat_models, http_error, interpret, lost_previous, request_body, suggested_model, Event, Stream, Turn};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter};

use crate::state::CmdResult;

const SERVICE: &str = "NEXUS";
const ACCOUNT: &str = "openai-api-key";
const RESPONSES: &str = "https://api.openai.com/v1/responses";
const MODELS: &str = "https://api.openai.com/v1/models";
pub const EVENT: &str = "nexus://linkchat";

/// Requests the user cancelled, by id.
static CANCELLED: Mutex<Option<HashSet<String>>> = Mutex::new(None);

fn cancelled(id: &str) -> bool {
    CANCELLED.lock().ok().and_then(|g| g.as_ref().map(|s| s.contains(id))).unwrap_or(false)
}

fn forget(id: &str) {
    if let Ok(mut g) = CANCELLED.lock() {
        if let Some(s) = g.as_mut() {
            s.remove(id);
        }
    }
}

fn entry() -> Result<keyring::Entry, String> {
    keyring::Entry::new(SERVICE, ACCOUNT).map_err(|e| format!("The Windows credential store is not available ({e})."))
}

fn read_key() -> Option<String> {
    entry().ok()?.get_password().ok().filter(|k| !k.trim().is_empty())
}

fn key() -> CmdResult<String> {
    read_key().ok_or_else(|| "Add your OpenAI API key first.".to_string())
}

fn client(timeout_secs: u64) -> CmdResult<reqwest::Client> {
    reqwest::Client::builder().timeout(std::time::Duration::from_secs(timeout_secs)).build().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn openai_set_key(key: String) -> CmdResult<()> {
    let key = key.trim();
    if !key.starts_with("sk-") || key.len() < 20 || key.chars().any(char::is_whitespace) {
        return Err("That doesn't look like an OpenAI API key (it starts with sk-).".into());
    }
    entry()?.set_password(key).map_err(|e| format!("Could not save the key ({e})."))
}

#[tauri::command]
pub fn openai_clear_key() -> CmdResult<()> {
    match entry()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(format!("Could not remove the key ({e}).")),
    }
}

#[tauri::command]
pub fn openai_has_key() -> bool {
    read_key().is_some()
}

#[derive(Serialize)]
pub struct Models {
    pub models: Vec<String>,
    pub suggested: Option<String>,
}

/// The chat models this key can use, and the one to suggest for a new chat.
#[tauri::command]
pub async fn openai_models() -> CmdResult<Models> {
    let key = key()?;
    let resp = client(20)?
        .get(MODELS)
        .bearer_auth(&key)
        .send()
        .await
        .map_err(|e| format!("Could not reach OpenAI ({e}). Check the internet connection."))?;
    let status = resp.status().as_u16();
    let body = resp.text().await.unwrap_or_default();
    if !(200..300).contains(&status) {
        return Err(http_error(status, &body));
    }
    let v: Value = serde_json::from_str(&body).map_err(|e| format!("Unexpected answer from OpenAI ({e})."))?;
    let ids: Vec<String> = v["data"].as_array().into_iter().flatten().filter_map(|m| m["id"].as_str().map(str::to_string)).collect();
    let models = chat_models(&ids);
    let suggested = suggested_model(&models);
    Ok(Models { models, suggested })
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SendRequest {
    /// Chosen by the caller; deltas are tagged with it and it is what `linkchat_cancel` takes.
    pub id: String,
    pub model: String,
    #[serde(default)]
    pub instructions: String,
    pub input: String,
    /// The last answer in this chat, to continue from.
    pub previous: Option<String>,
    /// The chat so far as kept in NEXUS, used when there is nothing to continue from.
    #[serde(default)]
    pub history: Vec<Turn>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SendResult {
    pub response_id: String,
    pub text: String,
    /// The conversation at OpenAI had expired and was rebuilt from the history in NEXUS.
    pub rebuilt: bool,
}

#[derive(Clone, Serialize)]
struct Delta<'a> {
    id: &'a str,
    delta: &'a str,
}

/// Send one message and stream the answer. Resolves with the whole answer when it is complete.
#[tauri::command]
pub async fn linkchat_send(app: AppHandle, req: SendRequest) -> CmdResult<SendResult> {
    if req.input.trim().is_empty() {
        return Err("There is no text to send.".into());
    }
    if req.model.trim().is_empty() {
        return Err("Choose a model for this chat first.".into());
    }
    let key = key()?;
    forget(&req.id);
    let first = stream(&app, &key, &req, req.previous.as_deref()).await;
    let result = match first {
        // the stored conversation has expired at OpenAI: rebuild it from the history kept in NEXUS
        Err(Failure::LostPrevious) => stream(&app, &key, &req, None).await.map(|r| SendResult { rebuilt: true, ..r }),
        other => other,
    };
    forget(&req.id);
    result.map_err(|f| match f {
        Failure::LostPrevious => "The conversation could not be continued. Try again.".to_string(),
        Failure::Message(m) => m,
    })
}

/// Stop the answer to request `id`. What was written so far stays.
#[tauri::command]
pub fn linkchat_cancel(id: String) {
    if let Ok(mut g) = CANCELLED.lock() {
        g.get_or_insert_with(HashSet::new).insert(id);
    }
}

enum Failure {
    LostPrevious,
    Message(String),
}

async fn stream(app: &AppHandle, key: &str, req: &SendRequest, previous: Option<&str>) -> Result<SendResult, Failure> {
    let body = request_body(&req.model, &req.instructions, &req.input, previous, &req.history);
    // a long answer from a thinking model can take minutes
    let resp = client(900)
        .map_err(Failure::Message)?
        .post(RESPONSES)
        .bearer_auth(key)
        .header("accept", "text/event-stream")
        .json(&body)
        .send()
        .await
        .map_err(|e| Failure::Message(format!("Could not reach OpenAI ({e}). Check the internet connection.")))?;
    let status = resp.status().as_u16();
    if !(200..300).contains(&status) {
        let text = resp.text().await.unwrap_or_default();
        return Err(if previous.is_some() && lost_previous(status, &text) { Failure::LostPrevious } else { Failure::Message(http_error(status, &text)) });
    }
    let mut resp = resp;
    let mut sse = Stream::default();
    let mut pending: Vec<u8> = Vec::new();
    let mut text = String::new();
    let mut id = String::new();
    loop {
        if cancelled(&req.id) {
            return Err(Failure::Message(cancel_note(&text)));
        }
        let chunk = match resp.chunk().await {
            Ok(Some(c)) => c,
            Ok(None) => break,
            Err(e) => return Err(Failure::Message(format!("The connection to OpenAI broke off ({e}).{}", kept(&text)))),
        };
        // keep a character that is split between two pieces until it is whole
        pending.extend_from_slice(&chunk);
        let upto = match std::str::from_utf8(&pending) {
            Ok(_) => pending.len(),
            Err(e) => e.valid_up_to(),
        };
        let piece = String::from_utf8_lossy(&pending[..upto]).into_owned();
        pending.drain(..upto);
        for data in sse.feed(&piece) {
            match interpret(&data) {
                Event::Started(rid) => id = rid,
                Event::Delta(d) => {
                    if !d.is_empty() {
                        text.push_str(&d);
                        let _ = app.emit(EVENT, Delta { id: &req.id, delta: &d });
                    }
                }
                Event::Done { id: rid, text: whole } => {
                    if !rid.is_empty() {
                        id = rid;
                    }
                    // the finished answer is the reference, in case a piece of the stream was missed
                    if let Some(w) = whole.filter(|w| !w.is_empty()) {
                        text = w;
                    }
                    return Ok(SendResult { response_id: id, text, rebuilt: false });
                }
                Event::Failed(why) => return Err(Failure::Message(format!("{why}{}", kept(&text)))),
                Event::Other => {}
            }
        }
    }
    if text.is_empty() {
        Err(Failure::Message("OpenAI ended the answer without any text.".into()))
    } else {
        Ok(SendResult { response_id: id, text, rebuilt: false })
    }
}

fn kept(text: &str) -> &'static str {
    if text.is_empty() {
        ""
    } else {
        " What was written so far is kept."
    }
}

fn cancel_note(text: &str) -> String {
    format!("Stopped.{}", kept(text))
}

/// Put text on the clipboard from the native side: works from any NEXUS window, focused or not.
#[tauri::command]
pub fn clipboard_set(text: String) -> CmdResult<()> {
    set_clipboard(&text)
}

#[cfg(windows)]
fn set_clipboard(text: &str) -> CmdResult<()> {
    crate::win_clip::set_text(text)
}

#[cfg(not(windows))]
fn set_clipboard(_text: &str) -> CmdResult<()> {
    Err("Copying from here runs in the Windows desktop app.".into())
}

/// For the settings screen: is a key stored, and which chat models it can use (empty when none or offline).
#[tauri::command]
pub async fn openai_status() -> Value {
    if read_key().is_none() {
        return json!({ "hasKey": false });
    }
    match openai_models().await {
        Ok(m) => json!({ "hasKey": true, "models": m.models, "suggested": m.suggested }),
        Err(e) => json!({ "hasKey": true, "error": e }),
    }
}
