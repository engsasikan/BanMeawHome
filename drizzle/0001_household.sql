CREATE TABLE households (
  id TEXT NOT NULL PRIMARY KEY,
  name TEXT NOT NULL,
  owner_id TEXT NOT NULL UNIQUE,
  owner_name TEXT NOT NULL,
  partner_id TEXT UNIQUE,
  partner_name TEXT,
  invite_hash TEXT UNIQUE,
  invite_expires INTEGER
);
--> statement-breakpoint
CREATE TABLE household_splits (
  id TEXT NOT NULL PRIMARY KEY,
  home_id TEXT NOT NULL REFERENCES households(id),
  title TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount >= 2),
  payer_id TEXT NOT NULL,
  occurred_on TEXT NOT NULL,
  settled_on TEXT,
  revision INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE INDEX household_splits_date ON household_splits (home_id, occurred_on DESC);
--> statement-breakpoint
CREATE TABLE household_stock (
  id TEXT NOT NULL PRIMARY KEY,
  home_id TEXT NOT NULL REFERENCES households(id),
  title TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity >= 0 AND quantity <= 999999000),
  unit TEXT NOT NULL,
  low_at INTEGER CHECK (low_at >= 0 AND low_at <= 999999000),
  barcode TEXT,
  revision INTEGER NOT NULL DEFAULT 0,
  UNIQUE (home_id, barcode)
);
--> statement-breakpoint
CREATE INDEX household_stock_title ON household_stock (home_id, title);
