-- The open session uses the existing per-home presence heartbeat.
-- A NULL start marks a pre-migration heartbeat included in the estimate below.
ALTER TABLE presence ADD COLUMN started INTEGER;

-- Each closed session carries forward the total preceding it. Keep enough
-- intervals to clip a rolling day, plus the latest result for inactive homes.
CREATE TABLE play_sessions (
  home TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  started INTEGER NOT NULL,
  ended INTEGER NOT NULL CHECK (ended >= started),
  prior_seconds INTEGER NOT NULL,
  PRIMARY KEY (home, ended)
);
CREATE TRIGGER trim_play_sessions AFTER INSERT ON play_sessions
BEGIN
  DELETE FROM play_sessions WHERE home = NEW.home AND ended <= NEW.ended - 86400;
END;

-- Older homes have only a handful of server timestamps. Count spans between
-- nearby observations, never a whole absence or the duration of a cat's trip.
WITH events(home, at) AS (
  SELECT id, created FROM owners
  UNION SELECT id, updated FROM owners WHERE updated IS NOT NULL
  UNION SELECT owner, updated FROM previous_saves
  UNION SELECT origin, started FROM trips
  UNION SELECT home, seen FROM presence
), gaps AS (
  SELECT home, at, at - lag(at) OVER (PARTITION BY home ORDER BY at) AS gap FROM events
), numbered AS (
  SELECT home, at, sum(CASE WHEN gap > 300 THEN 1 ELSE 0 END)
    OVER (PARTITION BY home ORDER BY at) AS session FROM gaps
), spans AS (
  SELECT home, min(at) AS started, max(at) AS ended FROM numbered
  GROUP BY home, session HAVING max(at) > min(at)
)
INSERT INTO play_sessions(home, started, ended, prior_seconds)
SELECT home, started, ended,
  sum(ended - started) OVER (PARTITION BY home ORDER BY ended) - (ended - started)
FROM spans ORDER BY home, ended;
