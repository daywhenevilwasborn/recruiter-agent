-- Conversation log for the recruitment process (disclosed on the chat page and in the docs).
-- No IP addresses, no tokens: only the token label. Deleted after the evaluation period.
CREATE TABLE IF NOT EXISTS conversations (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  ts          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  token_label TEXT NOT NULL,
  channel     TEXT NOT NULL,          -- web | rest | mcp
  session_id  TEXT,                   -- client-provided conversation id, if any
  question    TEXT NOT NULL,
  answer      TEXT NOT NULL,
  outcome     TEXT NOT NULL,          -- answered | cached | blocked:<reason> | limited:<reason> | error
  model       TEXT,
  user_agent  TEXT
);
CREATE INDEX IF NOT EXISTS conversations_ts ON conversations (ts);
