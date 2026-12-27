-- Stars that visitors reported, waiting for the host to remove or keep them. No details about the reporter are stored.
CREATE TABLE reports (
  star_id TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  reason TEXT NOT NULL,       -- the latest one
  updated_at INTEGER NOT NULL
);
