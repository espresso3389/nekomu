-- The outings of one cat to this desktop for about a day ahead, as a JSON list
-- of [from, until]. The app and the room both keep the list, so the cat leaves
-- and comes home on time even while either of them has no connection.
ALTER TABLE desktops ADD COLUMN cat INTEGER;
ALTER TABLE desktops ADD COLUMN plan TEXT CHECK(plan IS NULL OR json_valid(plan));
ALTER TABLE desktops ADD COLUMN plan_until INTEGER;
