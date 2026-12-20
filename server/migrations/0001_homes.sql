-- A device credential can rotate independently of the owner's permanent ID.
-- Future passkeys belong to the owner, not to a browser credential.
CREATE TABLE owners (
  id TEXT PRIMARY KEY,
  created INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  snapshot TEXT,
  updated INTEGER,
  CHECK (snapshot IS NULL OR json_valid(snapshot))
);
CREATE TABLE devices (
  token_hash TEXT PRIMARY KEY,
  owner TEXT NOT NULL REFERENCES owners(id),
  site TEXT NOT NULL CHECK (site IN ('legacy','primary')),
  revoked INTEGER,
  ticket_hash TEXT UNIQUE,
  ticket_until INTEGER,
  ticket_revision INTEGER
);
CREATE INDEX devices_owner ON devices(owner);

-- Preserve four previous versions for recovery from accidental edits.
CREATE TABLE previous_saves (
  owner TEXT NOT NULL REFERENCES owners(id),
  revision INTEGER NOT NULL,
  snapshot TEXT NOT NULL,
  updated INTEGER NOT NULL,
  PRIMARY KEY(owner, revision)
);
CREATE TRIGGER save_previous BEFORE UPDATE OF snapshot ON owners
WHEN OLD.snapshot IS NOT NULL
BEGIN
  INSERT INTO previous_saves VALUES (OLD.id, OLD.revision, OLD.snapshot, OLD.updated);
  DELETE FROM previous_saves WHERE owner = OLD.id AND revision <= OLD.revision - 4;
END;
