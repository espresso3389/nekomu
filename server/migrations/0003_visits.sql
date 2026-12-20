-- Times are absolute UTC seconds. An elapsed deadline is authoritative
-- even if neither browser ever sends a close or return event.
CREATE TABLE presence (
  home TEXT PRIMARY KEY REFERENCES owners(id) ON DELETE CASCADE,
  device TEXT NOT NULL REFERENCES devices(token_hash) ON DELETE CASCADE,
  seen INTEGER NOT NULL
);
CREATE INDEX presence_recent ON presence(seen);

CREATE TABLE trips (
  id TEXT PRIMARY KEY,
  origin TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  cat INTEGER NOT NULL CHECK(cat BETWEEN 0 AND 99),
  day INTEGER NOT NULL,
  host TEXT REFERENCES owners(id) ON DELETE SET NULL,
  profile TEXT NOT NULL CHECK(json_valid(profile)),
  started INTEGER NOT NULL,
  arrive_at INTEGER NOT NULL,
  home_at INTEGER NOT NULL CHECK(home_at <= started + 3600),
  UNIQUE(origin,cat,day),
  CHECK(host IS NULL OR host <> origin)
);
CREATE INDEX trips_home ON trips(origin,home_at);
CREATE INDEX trips_host ON trips(host,home_at);
CREATE INDEX trips_waiting ON trips(home_at) WHERE host IS NULL;
