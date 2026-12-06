ALTER TABLE poll_votes ADD COLUMN ip_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE poll_votes ADD COLUMN risk_level INTEGER NOT NULL DEFAULT 0;
ALTER TABLE poll_votes ADD COLUMN risk_flags_json TEXT NOT NULL DEFAULT '[]';

CREATE TABLE IF NOT EXISTS poll_security_events (
  id TEXT PRIMARY KEY,
  poll_id TEXT NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  sleeper_user_id TEXT NOT NULL DEFAULT '',
  sleeper_username TEXT NOT NULL DEFAULT '',
  ip_hash TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('accepted', 'flagged', 'throttled')),
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS poll_votes_poll_ip_time ON poll_votes(poll_id, ip_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS poll_security_poll_ip_time ON poll_security_events(poll_id, ip_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS poll_security_poll_action_time ON poll_security_events(poll_id, action, created_at DESC);
