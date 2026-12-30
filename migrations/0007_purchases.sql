-- Purchases led by the buying guide, with the prices at that moment. They stay when a group is changed or deleted.
CREATE TABLE purchases (
  id         TEXT PRIMARY KEY,
  steam_id   TEXT NOT NULL REFERENCES users(steam_id) ON DELETE CASCADE,
  -- The name of the group at that time.
  name       TEXT NOT NULL,
  -- The prices are in the currency of this country.
  country    TEXT NOT NULL,
  started_at INTEGER NOT NULL
);
CREATE INDEX purchases_by_user ON purchases(steam_id, started_at);

CREATE TABLE purchase_games (
  purchase_id TEXT NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  appid       INTEGER NOT NULL,
  name        TEXT NOT NULL,
  price       INTEGER NOT NULL,
  regular     INTEGER NOT NULL,
  -- The price as Steam writes it, which shows the currency.
  price_text  TEXT NOT NULL,
  is_dlc      INTEGER NOT NULL,
  -- 1 when the game was on the Steam wishlist at that time.
  wished      INTEGER NOT NULL,
  -- waiting, skipped, bought or missed
  state       TEXT NOT NULL DEFAULT 'waiting',
  -- What decided the state: wishlist, library or person.
  decided_by  TEXT,
  decided_at  INTEGER,
  PRIMARY KEY (purchase_id, appid)
) WITHOUT ROWID;
