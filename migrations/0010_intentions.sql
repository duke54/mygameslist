-- Areas for what a person intends to do with a game, such as "Get first". They stand outside all groups.
CREATE TABLE areas (
  id         TEXT PRIMARY KEY,
  steam_id   TEXT NOT NULL REFERENCES users(steam_id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  -- How the intention is carried out: now, friends, price or open.
  kind       TEXT NOT NULL,
  -- For "price": the discount that is waited for. Null waits for any price below the one on the day of placing.
  percent    INTEGER,
  position   INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX areas_by_user ON areas(steam_id);

-- A game has one intention at a time. Its group and tags are kept elsewhere and stay as they are.
CREATE TABLE area_games (
  steam_id   TEXT NOT NULL REFERENCES users(steam_id) ON DELETE CASCADE,
  appid      INTEGER NOT NULL,
  area_id    TEXT NOT NULL REFERENCES areas(id) ON DELETE CASCADE,
  added_at   INTEGER NOT NULL,
  -- Prices are checked for this country. Both amounts below are in its smallest currency unit.
  country    TEXT NOT NULL,
  -- The price on the day of placing, or null when it was not known.
  price      INTEGER,
  -- A price for this game alone, which stands above the discount of its area.
  target     INTEGER,
  -- The price at the last report, so that only an even lower one is reported again.
  reported   INTEGER,
  checked_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (steam_id, appid)
) WITHOUT ROWID;
CREATE INDEX area_games_by_area ON area_games(area_id);
CREATE INDEX area_games_by_check ON area_games(checked_at);

-- Questions to friends whether they would get a game too, with their answers: yes, later, no or owned.
CREATE TABLE asks (
  from_id     TEXT NOT NULL REFERENCES users(steam_id) ON DELETE CASCADE,
  to_id       TEXT NOT NULL REFERENCES users(steam_id) ON DELETE CASCADE,
  appid       INTEGER NOT NULL,
  note        TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  answer      TEXT,
  answered_at INTEGER,
  PRIMARY KEY (from_id, to_id, appid)
) WITHOUT ROWID;
CREATE INDEX asks_by_friend ON asks(to_id);

-- The first areas are made once. Deleted ones do not come back.
ALTER TABLE users ADD COLUMN areas_made INTEGER NOT NULL DEFAULT 0;
-- The page that a report leads to, when it is not about a group.
ALTER TABLE notices ADD COLUMN link TEXT;
