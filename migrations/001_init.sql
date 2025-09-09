-- events beacons from the client (analytics / UX)
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  payload TEXT,
  ua TEXT,
  ip TEXT,
  ts DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- email signups
CREATE TABLE IF NOT EXISTS signups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  zip TEXT,
  utm TEXT,
  ip TEXT,
  ts DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- contact form submissions
CREATE TABLE IF NOT EXISTS contacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT,
  email TEXT NOT NULL,
  subject TEXT,
  message TEXT NOT NULL,
  ip TEXT,
  ts DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- tracking numbers users share
CREATE TABLE IF NOT EXISTS tracking_numbers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tracking TEXT NOT NULL,
  role TEXT,
  tone TEXT,
  issue TEXT,
  location TEXT,  -- JSON: {region, state}
  ip TEXT,
  ts DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- generated comments (for QA / stats)
CREATE TABLE IF NOT EXISTS generated_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role TEXT,
  tone TEXT,
  issue TEXT,
  location TEXT, -- JSON
  text TEXT NOT NULL,
  ip TEXT,
  ts DATETIME DEFAULT CURRENT_TIMESTAMP
);
