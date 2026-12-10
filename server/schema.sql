CREATE TABLE IF NOT EXISTS analyses (
  id TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  job_title TEXT,
  match_score INTEGER NOT NULL,
  matched_keywords TEXT NOT NULL,
  missing_keywords TEXT NOT NULL,
  suggestions TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);