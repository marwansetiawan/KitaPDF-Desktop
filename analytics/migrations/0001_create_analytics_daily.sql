CREATE TABLE IF NOT EXISTS analytics_daily (
  day TEXT NOT NULL,
  country TEXT NOT NULL CHECK (length(country) = 2),
  event TEXT NOT NULL,
  tool TEXT NOT NULL,
  os TEXT NOT NULL,
  version TEXT NOT NULL,
  event_count INTEGER NOT NULL DEFAULT 0 CHECK (event_count >= 0),
  PRIMARY KEY (day, country, event, tool, os, version)
);

CREATE INDEX IF NOT EXISTS analytics_daily_day_idx
  ON analytics_daily (day);

CREATE INDEX IF NOT EXISTS analytics_daily_country_day_idx
  ON analytics_daily (country, day);
