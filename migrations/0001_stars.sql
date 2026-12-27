CREATE TABLE stars (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  ship TEXT NOT NULL, alias TEXT NOT NULL, quote TEXT NOT NULL, need TEXT NOT NULL, offer TEXT NOT NULL,
  photo INTEGER NOT NULL DEFAULT 0,
  shuffle REAL NOT NULL,      -- random position, so a random handful never scans the whole table
  key_hash TEXT NOT NULL,     -- lets the person who added a star remove it
  pair TEXT,                  -- random code from a computer's QR, so that screen can fly to the new star
  created_at INTEGER NOT NULL
);
CREATE INDEX stars_shuffle ON stars (shuffle);
CREATE INDEX stars_pair ON stars (pair) WHERE pair IS NOT NULL;
CREATE TABLE photos (id TEXT PRIMARY KEY, data BLOB NOT NULL);
CREATE TABLE totals (name TEXT PRIMARY KEY, value INTEGER NOT NULL);
INSERT INTO totals VALUES ('stars', 0);
