-- Groups now work like folders: a game is in one group at a time.
-- A game that is in several stays in the group it was added to last and leaves the others.
DELETE FROM group_games WHERE EXISTS (
  SELECT 1 FROM group_games newer
  JOIN groups n ON n.id = newer.group_id
  JOIN groups g ON g.id = group_games.group_id
  WHERE newer.appid = group_games.appid AND n.steam_id = g.steam_id
    AND (newer.added_at, newer.group_id) > (group_games.added_at, group_games.group_id)
);
