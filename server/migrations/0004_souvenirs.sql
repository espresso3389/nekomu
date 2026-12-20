-- Keep the toy after the short-lived trip log is pruned. One physical
-- toy can change homes again, but never belong to two at once.
CREATE TABLE souvenirs (
  id TEXT PRIMARY KEY,
  home TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('bear','bunny','fish')),
  outfit INTEGER NOT NULL CHECK(outfit >= 0),
  side INTEGER NOT NULL CHECK(side BETWEEN -1 AND 1),
  trip TEXT NOT NULL UNIQUE,
  cat INTEGER NOT NULL,
  seed INTEGER,
  home_at INTEGER NOT NULL,
  seen INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX souvenirs_home ON souvenirs(home,home_at DESC,id);
CREATE INDEX souvenirs_new ON souvenirs(home,home_at) WHERE seen=0;
