CREATE TABLE IF NOT EXISTS kv (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,            -- slot | urgent | manual
  slot_key TEXT,
  status TEXT NOT NULL,          -- published | pending | rejected | failed
  headline TEXT NOT NULL,
  summary TEXT NOT NULL,
  hashtag TEXT NOT NULL,
  sources TEXT NOT NULL,         -- JSON array of {title,url,publisher,date}
  draft TEXT NOT NULL,           -- JSON of the full draft
  message_id INTEGER,
  local_date TEXT NOT NULL,      -- YYYY-MM-DD, Bishkek
  created_at INTEGER NOT NULL,
  published_at INTEGER
);
CREATE INDEX IF NOT EXISTS posts_date ON posts(local_date, status);
CREATE INDEX IF NOT EXISTS posts_created ON posts(created_at);

CREATE TABLE IF NOT EXISTS slots (
  key TEXT PRIMARY KEY,          -- YYYY-MM-DD@HH:MM
  status TEXT NOT NULL,          -- done | failed
  attempts INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  note TEXT
);
