-- The candidate's profile is data, not code: it is uploaded from a local file with scripts/set-candidate.mjs,
-- so the repository never contains the candidate's personal data. One row (id = 1).
CREATE TABLE IF NOT EXISTS candidate (
  id         INTEGER PRIMARY KEY CHECK (id = 1),
  data       TEXT NOT NULL,   -- JSON: name, nameGenitive, role, links, profile
  updated_at TEXT NOT NULL
);
