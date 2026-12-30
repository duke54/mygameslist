-- Groups can lie inside other groups, as folders do. Null stands for the top level.
ALTER TABLE groups ADD COLUMN parent_id TEXT REFERENCES groups(id) ON DELETE SET NULL;
CREATE INDEX groups_by_parent ON groups(parent_id);
