CREATE TABLE users (
  steam_id   TEXT PRIMARY KEY,
  country    TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE groups (
  id         TEXT PRIMARY KEY,
  steam_id   TEXT NOT NULL REFERENCES users(steam_id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  share_slug TEXT UNIQUE,
  created_at INTEGER NOT NULL
);
CREATE INDEX groups_by_user ON groups(steam_id, created_at);

CREATE TABLE group_games (
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  appid    INTEGER NOT NULL,
  added_at INTEGER NOT NULL,
  PRIMARY KEY (group_id, appid)
) WITHOUT ROWID;

CREATE TABLE labels (
  steam_id TEXT NOT NULL REFERENCES users(steam_id) ON DELETE CASCADE,
  label    TEXT NOT NULL COLLATE NOCASE,
  appid    INTEGER NOT NULL,
  PRIMARY KEY (steam_id, label, appid)
) WITHOUT ROWID;

-- One row per price change, not per check. Prices are in the smallest currency unit.
CREATE TABLE price_points (
  appid    INTEGER NOT NULL,
  country  TEXT NOT NULL,
  ts       INTEGER NOT NULL,
  price    INTEGER NOT NULL,
  regular  INTEGER NOT NULL,
  discount INTEGER NOT NULL,
  PRIMARY KEY (appid, country, ts)
) WITHOUT ROWID;

-- Games whose prices are refreshed on a schedule. Holds no link to a user.
CREATE TABLE tracked_games (
  appid       INTEGER NOT NULL,
  country     TEXT NOT NULL,
  checked_at  INTEGER NOT NULL,
  imported_at INTEGER,
  PRIMARY KEY (appid, country)
) WITHOUT ROWID;
CREATE INDEX tracked_by_check ON tracked_games(checked_at);
