-- Several cats may now visit one desktop, whichever feel like it. A JSON list
-- of [cat, from, until, seat] for about a day ahead. Apps up to 0.1.5 still use
-- `cat` and `plan`. A row has one or the other, and `plan_until` covers both.
ALTER TABLE desktops ADD COLUMN party TEXT CHECK(party IS NULL OR json_valid(party));
