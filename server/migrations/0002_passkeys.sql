-- The original device owner remains the default for pre-migration clients.
-- Other homes require a verified passkey, a handoff or a new local copy.
CREATE TABLE device_homes (
  device TEXT NOT NULL REFERENCES devices(token_hash) ON DELETE CASCADE,
  home TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  PRIMARY KEY(device, home)
);
CREATE INDEX device_homes_home ON device_homes(home);

CREATE TABLE passkeys (
  credential TEXT PRIMARY KEY,
  owner TEXT NOT NULL UNIQUE REFERENCES owners(id) ON DELETE CASCADE,
  writer TEXT REFERENCES devices(token_hash) ON DELETE SET NULL,
  public_key TEXT NOT NULL,
  counter INTEGER NOT NULL
);

CREATE TABLE ceremonies (
  device TEXT NOT NULL REFERENCES devices(token_hash) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('enroll', 'open')),
  home TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  challenge TEXT NOT NULL,
  expires INTEGER NOT NULL,
  PRIMARY KEY(device, purpose)
);
