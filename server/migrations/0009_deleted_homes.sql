-- Only the random ID of a deleted home stays, for as long as a browser may
-- still hold a cookie for it. Such a browser drops its own copy when it opens,
-- so the home cannot come back from there.
CREATE TABLE deleted_homes (
  id TEXT PRIMARY KEY,
  at INTEGER NOT NULL
);
