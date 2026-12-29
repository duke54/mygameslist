-- Profiles. public_id stands in for the Steam ID wherever another person could see it.
ALTER TABLE users ADD COLUMN public_id TEXT;
ALTER TABLE users ADD COLUMN invite_code TEXT;
ALTER TABLE users ADD COLUMN name TEXT;
ALTER TABLE users ADD COLUMN about TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN picture TEXT NOT NULL DEFAULT 'steam';
ALTER TABLE users ADD COLUMN steam_image TEXT;
ALTER TABLE users ADD COLUMN color TEXT NOT NULL DEFAULT 'violet';
-- A JSON list of game IDs, in the order they are shown.
ALTER TABLE users ADD COLUMN favorites TEXT NOT NULL DEFAULT '[]';
CREATE UNIQUE INDEX users_by_public_id ON users(public_id);
CREATE UNIQUE INDEX users_by_invite ON users(invite_code);

-- Two rows for each pair of friends, one in each direction.
CREATE TABLE friendships (
  steam_id   TEXT NOT NULL REFERENCES users(steam_id) ON DELETE CASCADE,
  friend_id  TEXT NOT NULL REFERENCES users(steam_id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (steam_id, friend_id)
) WITHOUT ROWID;

CREATE TABLE recommendations (
  to_id      TEXT NOT NULL REFERENCES users(steam_id) ON DELETE CASCADE,
  from_id    TEXT NOT NULL REFERENCES users(steam_id) ON DELETE CASCADE,
  appid      INTEGER NOT NULL,
  note       TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  seen       INTEGER NOT NULL DEFAULT 0,
  -- 'interested', 'owned' or 'declined'. Null until the friend answers.
  reply      TEXT,
  PRIMARY KEY (to_id, from_id, appid)
) WITHOUT ROWID;
CREATE INDEX recommendations_by_sender ON recommendations(from_id);
