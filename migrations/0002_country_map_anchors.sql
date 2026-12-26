-- Persistent map anchors for Battleworld countries.
-- Safe additive migration: existing countries remain on automatic placement until edited in Admin.
ALTER TABLE planets ADD COLUMN map_x REAL;
ALTER TABLE planets ADD COLUMN map_y REAL;
