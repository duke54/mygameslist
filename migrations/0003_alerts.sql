-- One alert per group. A condition that is not used is null, or 0 for "ending".
CREATE TABLE alerts (
  group_id   TEXT PRIMARY KEY REFERENCES groups(id) ON DELETE CASCADE,
  -- Prices are checked for this country. The amount below is in its smallest currency unit.
  country    TEXT NOT NULL,
  max_total  INTEGER,
  -- How many games must be on sale. 0 means every game.
  on_sale    INTEGER,
  low_since  INTEGER,
  ending     INTEGER NOT NULL DEFAULT 0,
  -- What was true at the last report, as a JSON list, so that nothing is reported twice.
  reported   TEXT NOT NULL DEFAULT '[]',
  sent_at    INTEGER NOT NULL DEFAULT 0,
  checked_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX alerts_by_check ON alerts(checked_at);

-- What the site has reported, for the list on the Alerts page.
CREATE TABLE notices (
  id         TEXT PRIMARY KEY,
  steam_id   TEXT NOT NULL REFERENCES users(steam_id) ON DELETE CASCADE,
  group_id   TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  seen       INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX notices_by_user ON notices(steam_id, created_at);

-- Phones and computers that receive notifications.
CREATE TABLE devices (
  endpoint   TEXT PRIMARY KEY,
  steam_id   TEXT NOT NULL REFERENCES users(steam_id) ON DELETE CASCADE,
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  -- Address of the site when the device was added. Push services ask who is sending.
  site       TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX devices_by_user ON devices(steam_id);

-- Hours, in the user's own time zone, in which nothing is sent. Equal hours mean no quiet time.
ALTER TABLE users ADD COLUMN quiet_from INTEGER NOT NULL DEFAULT 22;
ALTER TABLE users ADD COLUMN quiet_to INTEGER NOT NULL DEFAULT 8;
ALTER TABLE users ADD COLUMN time_zone TEXT;
