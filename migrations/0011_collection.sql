-- The Collection, where games are gathered before anything is decided about them. It is a folder row of its own kind, one for
-- each person, so that it can have an alert and a shared link. It is never listed among the folders, and a game in it keeps its folder.
ALTER TABLE groups ADD COLUMN collection INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX groups_one_collection ON groups(steam_id) WHERE collection = 1;
