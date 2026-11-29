//! The parts of the linked-chat connection that do not need the network:
//! the request sent to OpenAI's Responses API, reading its streamed answer,
//! and choosing a model. Kept here, away from the app shell, so they are tested.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

/// One earlier message of a linked chat, sent again when the conversation has to be rebuilt.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
pub struct Turn {
    /// "user" or "assistant".
    pub role: String,
    pub text: String,
}

/// The body of one request.
///
/// With `previous` (the id of the last answer in this chat), OpenAI continues
/// that conversation itself and only the new message is sent. Without it, the
/// conversation is rebuilt from `history` (kept in NEXUS) followed by the new
/// message. Instructions are sent every time: OpenAI does not carry them over.
pub fn request_body(model: &str, instructions: &str, input: &str, previous: Option<&str>, history: &[Turn]) -> Value {
    let mut items: Vec<Value> = Vec::new();
    if previous.is_none() {
        for t in history {
            let role = if t.role == "assistant" { "assistant" } else { "user" };
            if !t.text.trim().is_empty() {
                items.push(json!({ "role": role, "content": t.text }));
            }
        }
    }
    items.push(json!({ "role": "user", "content": input }));
    let mut body = json!({
        "model": model,
        "input": items,
        "stream": true,
        // kept by OpenAI so the next message can continue this conversation
        "store": true,
    });
    if !instructions.trim().is_empty() {
        body["instructions"] = json!(instructions.trim());
    }
    if let Some(id) = previous {
        body["previous_response_id"] = json!(id);
    }
    body
}

/// What one streamed event means for NEXUS.
#[derive(Clone, Debug, PartialEq)]
pub enum Event {
    /// The answer was started; its id.
    Started(String),
    /// More text of the answer.
    Delta(String),
    /// The answer is complete: its id, and its whole text when OpenAI gives it.
    Done { id: String, text: Option<String> },
    /// The answer failed: why.
    Failed(String),
    /// Anything else (progress notices).
    Other,
}

/// The whole text of a finished response object.
fn response_text(r: &Value) -> Option<String> {
    let mut out = String::new();
    for item in r.get("output")?.as_array()? {
        if item.get("type").and_then(Value::as_str) != Some("message") {
            continue;
        }
        for part in item.get("content").and_then(Value::as_array).into_iter().flatten() {
            if part.get("type").and_then(Value::as_str) == Some("output_text") {
                out.push_str(part.get("text").and_then(Value::as_str).unwrap_or_default());
            }
        }
    }
    Some(out)
}

fn error_message(v: &Value) -> Option<String> {
    let e = v.get("error").filter(|e| !e.is_null())?;
    Some(e.get("message").and_then(Value::as_str).map(str::to_string).unwrap_or_else(|| e.to_string()))
}

/// The meaning of one event's data.
pub fn interpret(v: &Value) -> Event {
    let kind = v.get("type").and_then(Value::as_str).unwrap_or_default();
    let id = || v.pointer("/response/id").and_then(Value::as_str).unwrap_or_default().to_string();
    match kind {
        "response.created" => Event::Started(id()),
        "response.output_text.delta" => Event::Delta(v.get("delta").and_then(Value::as_str).unwrap_or_default().to_string()),
        "response.completed" => Event::Done { id: id(), text: v.get("response").and_then(response_text) },
        // stopped early (for example at the length limit): what was written is still the answer
        "response.incomplete" => Event::Done { id: id(), text: v.get("response").and_then(response_text) },
        "response.failed" => Event::Failed(v.get("response").and_then(error_message).unwrap_or_else(|| "The answer could not be completed.".into())),
        "error" => Event::Failed(v.get("message").and_then(Value::as_str).map(str::to_string).or_else(|| error_message(v)).unwrap_or_else(|| "OpenAI reported an error.".into())),
        _ => Event::Other,
    }
}

/// Reads a server-sent event stream that arrives in pieces of any size.
#[derive(Default)]
pub struct Stream {
    buf: String,
}

impl Stream {
    /// Add the next piece; returns the data of every event that is now complete.
    pub fn feed(&mut self, piece: &str) -> Vec<Value> {
        self.buf.push_str(piece);
        // a line break can be split between two pieces ("\r" at the end of one, "\n" at the start of the next)
        if self.buf.contains('\r') {
            self.buf = self.buf.replace("\r\n", "\n");
        }
        let mut out = Vec::new();
        while let Some(end) = self.buf.find("\n\n") {
            let block: String = self.buf.drain(..end + 2).collect();
            let data: Vec<&str> = block.lines().filter_map(|l| l.strip_prefix("data:")).map(str::trim_start).collect();
            if data.is_empty() {
                continue;
            }
            let data = data.join("\n");
            if data.trim() == "[DONE]" {
                continue;
            }
            if let Ok(v) = serde_json::from_str::<Value>(&data) {
                out.push(v);
            }
        }
        out
    }
}

/// A readable message for an error answer from the API (status code and body).
pub fn http_error(status: u16, body: &str) -> String {
    let detail = serde_json::from_str::<Value>(body).ok().and_then(|v| error_message(&v));
    let what = match status {
        401 => "OpenAI did not accept the API key. Check it in the linked chat settings.".to_string(),
        403 => "This API key is not allowed to use that model or this feature.".to_string(),
        404 => "OpenAI could not find that model, or the conversation it was continuing.".to_string(),
        429 => "OpenAI is limiting requests from this key: too many at once, or the account is out of credit.".to_string(),
        500..=599 => "OpenAI had a problem on its side. Try again in a moment.".to_string(),
        _ => format!("OpenAI answered with an error ({status})."),
    };
    match detail {
        Some(d) if !d.is_empty() => format!("{what} ({d})"),
        _ => what,
    }
}

/// The earlier answer this request continued no longer exists at OpenAI (stored answers expire).
pub fn lost_previous(status: u16, body: &str) -> bool {
    (status == 400 || status == 404) && body.to_ascii_lowercase().contains("previous_response")
}

/// The models worth offering for a chat, newest-looking first, from the list the API returns.
pub fn chat_models(ids: &[String]) -> Vec<String> {
    const NOT_CHAT: [&str; 12] = ["audio", "realtime", "tts", "transcribe", "image", "embedding", "search", "dall-e", "whisper", "moderation", "instruct", "babbage"];
    let mut out: Vec<String> = ids
        .iter()
        .filter(|id| id.starts_with("gpt-") || id.starts_with("chatgpt-") || (id.starts_with('o') && id.chars().nth(1).is_some_and(|c| c.is_ascii_digit())))
        .filter(|id| !NOT_CHAT.iter().any(|n| id.contains(n)))
        .cloned()
        .collect();
    out.sort();
    out.dedup();
    out.reverse();
    out
}

/// The model to suggest for a new chat: the plain name of the newest GPT model offered
/// (not a dated snapshot or a mini/nano variant), or else the first one in the list.
pub fn suggested_model(models: &[String]) -> Option<String> {
    let plain = |m: &&String| m.starts_with("gpt-") && !m.contains("mini") && !m.contains("nano") && !m.chars().rev().take(4).all(|c| c.is_ascii_digit()) && !m.contains("-20");
    models.iter().find(plain).or_else(|| models.first()).cloned()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_continued_chat_sends_only_the_new_message() {
        let history = vec![Turn { role: "user".into(), text: "Hi".into() }, Turn { role: "assistant".into(), text: "Hello".into() }];
        let b = request_body("gpt-x", "Be brief.", "Summarise this", Some("resp_1"), &history);
        assert_eq!(b["previous_response_id"], "resp_1");
        assert_eq!(b["input"], json!([{ "role": "user", "content": "Summarise this" }]));
        assert_eq!(b["instructions"], "Be brief.");
        assert_eq!(b["stream"], true);
        assert_eq!(b["store"], true);
        // rebuilt from the history kept in NEXUS
        let r = request_body("gpt-x", "", "Next", None, &history);
        assert!(r.get("previous_response_id").is_none());
        assert!(r.get("instructions").is_none());
        assert_eq!(r["input"], json!([{ "role": "user", "content": "Hi" }, { "role": "assistant", "content": "Hello" }, { "role": "user", "content": "Next" }]));
    }

    #[test]
    fn the_stream_is_read_whatever_size_the_pieces_are() {
        let raw = "event: response.created\ndata: {\"type\":\"response.created\",\"response\":{\"id\":\"resp_9\"}}\n\n\
                   event: response.output_text.delta\ndata: {\"type\":\"response.output_text.delta\",\"delta\":\"Hel\"}\n\n\
                   event: response.output_text.delta\r\ndata: {\"type\":\"response.output_text.delta\",\"delta\":\"lo\"}\r\n\r\n\
                   event: response.completed\ndata: {\"type\":\"response.completed\",\"response\":{\"id\":\"resp_9\",\"output\":[{\"type\":\"reasoning\"},{\"type\":\"message\",\"content\":[{\"type\":\"output_text\",\"text\":\"Hello\"}]}]}}\n\n";
        for size in [1usize, 3, 7, 50, raw.len()] {
            let mut s = Stream::default();
            let mut events = Vec::new();
            let bytes = raw.as_bytes();
            let mut i = 0;
            while i < bytes.len() {
                let j = (i + size).min(bytes.len());
                events.extend(s.feed(std::str::from_utf8(&bytes[i..j]).unwrap()).iter().map(interpret));
                i = j;
            }
            assert_eq!(
                events,
                vec![Event::Started("resp_9".into()), Event::Delta("Hel".into()), Event::Delta("lo".into()), Event::Done { id: "resp_9".into(), text: Some("Hello".into()) }],
                "pieces of {size}"
            );
        }
    }

    #[test]
    fn failures_are_told_in_plain_words() {
        assert_eq!(interpret(&json!({"type":"error","message":"Rate limit reached"})), Event::Failed("Rate limit reached".into()));
        assert_eq!(interpret(&json!({"type":"response.failed","response":{"error":{"message":"Server overloaded"}}})), Event::Failed("Server overloaded".into()));
        assert!(http_error(401, r#"{"error":{"message":"Incorrect API key provided"}}"#).starts_with("OpenAI did not accept the API key"));
        assert!(http_error(429, "").contains("out of credit"));
        assert!(lost_previous(400, r#"{"error":{"message":"Previous response with id 'resp_1' not found.","param":"previous_response_id"}}"#));
        assert!(!lost_previous(400, r#"{"error":{"message":"Invalid model"}}"#));
    }

    #[test]
    fn only_chat_models_are_offered_and_a_sensible_one_is_suggested() {
        let ids: Vec<String> = ["gpt-4o", "gpt-4o-mini", "gpt-4o-audio-preview", "text-embedding-3-small", "dall-e-3", "gpt-5", "gpt-5-mini", "gpt-5-2025-08-07", "o3", "whisper-1", "gpt-image-1", "omni-moderation-latest"]
            .iter()
            .map(|s| s.to_string())
            .collect();
        let m = chat_models(&ids);
        assert_eq!(m, ["o3", "gpt-5-mini", "gpt-5-2025-08-07", "gpt-5", "gpt-4o-mini", "gpt-4o"]);
        assert_eq!(suggested_model(&m).as_deref(), Some("gpt-5"));
        assert_eq!(suggested_model(&[]), None);
    }
}
