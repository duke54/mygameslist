-- Saved filters and sorting. The games that meet them are worked out in the browser, so none are stored here.
CREATE TABLE dynamic_groups (
  id         TEXT PRIMARY KEY,
  steam_id   TEXT NOT NULL REFERENCES users(steam_id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  -- The criteria, written as in the address of a list.
  query      TEXT NOT NULL,
  position   INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX dynamic_groups_by_user ON dynamic_groups(steam_id, position);
