-- Access tokens: only the SHA-256 hash is stored, never the token itself.
CREATE TABLE IF NOT EXISTS tokens (
  hash        TEXT PRIMARY KEY,
  label       TEXT NOT NULL,
  expires_at  TEXT NOT NULL,          -- ISO 8601, UTC
  daily_limit INTEGER NOT NULL DEFAULT 150,
  revoked     INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Per-token daily usage (counts only, no question text is stored).
CREATE TABLE IF NOT EXISTS usage_token (
  day   TEXT NOT NULL,
  hash  TEXT NOT NULL,
  calls INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, hash)
);

-- Global daily budget in Workers AI neurons (the cost cap).
CREATE TABLE IF NOT EXISTS usage_global (
  day     TEXT PRIMARY KEY,
  calls   INTEGER NOT NULL DEFAULT 0,
  neurons REAL NOT NULL DEFAULT 0,
  blocked INTEGER NOT NULL DEFAULT 0  -- requests stopped by guards (no LLM call)
);
