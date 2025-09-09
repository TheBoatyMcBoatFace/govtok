-- migrations/006_copied_comments.sql

CREATE TABLE IF NOT EXISTS copied_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role TEXT,                  -- e.g. "hiker"
  tone TEXT,                  -- e.g. "serious"
  issue TEXT,                 -- e.g. "water"
  location_json TEXT,         -- JSON: {"region":"", "state":""}
  user_line TEXT,             -- user's one-sentence input
  text TEXT NOT NULL,         -- full generated comment actually copied
  generator_url TEXT,         -- page URL when copied
  referrer TEXT,              -- document.referrer
  utm_json TEXT,              -- session UTM (serialized)
  ua TEXT,                    -- user agent
  ip TEXT,                    -- CF-Connecting-IP
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- indexes and stuff
CREATE INDEX IF NOT EXISTS idx_copied_comments_created_at ON copied_comments(created_at);
CREATE INDEX IF NOT EXISTS idx_copied_comments_issue       ON copied_comments(issue);
CREATE INDEX IF NOT EXISTS idx_copied_comments_role_tone   ON copied_comments(role, tone);

-- kill dat bad idea
DROP TABLE IF EXISTS generated_comments;
