-- The order of groups in the folder list, which the owner of the groups can change.
ALTER TABLE groups ADD COLUMN position INTEGER NOT NULL DEFAULT 0;

UPDATE groups SET position = (
  SELECT COUNT(*) FROM groups earlier
  WHERE earlier.steam_id = groups.steam_id AND (earlier.created_at, earlier.id) < (groups.created_at, groups.id)
);
