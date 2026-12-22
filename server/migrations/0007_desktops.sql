-- A desktop cat may look at one home and nothing else. The app makes its own
-- key and only the hash is ever sent here, through the owner's browser.
CREATE TABLE desktops (
  token_hash TEXT PRIMARY KEY,
  home TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  created INTEGER NOT NULL,
  seen INTEGER
);
CREATE INDEX desktops_home ON desktops(home);
