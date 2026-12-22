-- The last day a home was in use, in the room or by the desktop app. Older
-- records do not show visits that saved nothing, so the two years before a
-- home is deleted count from this migration at the earliest.
ALTER TABLE owners ADD COLUMN opened INTEGER NOT NULL DEFAULT 0;
UPDATE owners SET opened=unixepoch();
CREATE INDEX owners_opened ON owners(opened);
