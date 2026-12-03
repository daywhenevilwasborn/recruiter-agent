-- Answers to identical stand-alone questions (key = hash of model + prompt + language + question).
CREATE TABLE IF NOT EXISTS answer_cache (
  key        TEXT PRIMARY KEY,
  answer     TEXT NOT NULL,
  model      TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- One-time access links. The bundle of tokens is encrypted with a key that exists only in the link's
-- #fragment (never sent to the server); the server stores the ciphertext and a hash of the link id.
CREATE TABLE IF NOT EXISTS claims (
  id_hash     TEXT PRIMARY KEY,
  ciphertext  TEXT NOT NULL,
  iv          TEXT NOT NULL,
  views_left  INTEGER NOT NULL,
  expires_at  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
