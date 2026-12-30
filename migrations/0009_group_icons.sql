-- The name of an icon from the site's collection, with its colour after a dot. Null shows a folder.
ALTER TABLE groups ADD COLUMN icon TEXT;

-- Hours until a game that is still on the wishlist counts as not bought.
ALTER TABLE users ADD COLUMN purchase_wait INTEGER NOT NULL DEFAULT 1;
