PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS polls (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  question TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'closed')),
  starts_at TEXT,
  ends_at TEXT,
  allow_multiple INTEGER NOT NULL DEFAULT 0,
  results_visibility TEXT NOT NULL DEFAULT 'after_vote' CHECK (results_visibility IN ('always', 'after_vote', 'after_close')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS poll_options (
  id TEXT PRIMARY KEY,
  poll_id TEXT NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS poll_votes (
  id TEXT PRIMARY KEY,
  poll_id TEXT NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  sleeper_user_id TEXT NOT NULL,
  sleeper_username TEXT NOT NULL,
  sleeper_display_name TEXT NOT NULL DEFAULT '',
  sleeper_avatar TEXT NOT NULL DEFAULT '',
  device_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (poll_id, sleeper_user_id),
  UNIQUE (poll_id, device_hash)
);

CREATE TABLE IF NOT EXISTS poll_vote_choices (
  vote_id TEXT NOT NULL REFERENCES poll_votes(id) ON DELETE CASCADE,
  option_id TEXT NOT NULL REFERENCES poll_options(id) ON DELETE CASCADE,
  PRIMARY KEY (vote_id, option_id)
);

CREATE TABLE IF NOT EXISTS poll_vote_removals (
  id TEXT PRIMARY KEY,
  poll_id TEXT NOT NULL,
  vote_id TEXT NOT NULL,
  sleeper_user_id TEXT NOT NULL,
  sleeper_username TEXT NOT NULL,
  choices_json TEXT NOT NULL DEFAULT '[]',
  reason TEXT NOT NULL DEFAULT '',
  removed_by TEXT NOT NULL DEFAULT '',
  removed_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS poll_options_poll_position ON poll_options(poll_id, position);
CREATE INDEX IF NOT EXISTS poll_votes_poll_created ON poll_votes(poll_id, created_at DESC);
CREATE INDEX IF NOT EXISTS poll_votes_username ON poll_votes(poll_id, sleeper_username COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS poll_removals_poll_time ON poll_vote_removals(poll_id, removed_at DESC);
