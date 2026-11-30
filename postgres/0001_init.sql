CREATE SCHEMA IF NOT EXISTS banmeaw;
CREATE TABLE banmeaw.transactions (
  id TEXT NOT NULL PRIMARY KEY,
  owner_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('income', 'expense')),
  title TEXT NOT NULL,
  amount BIGINT NOT NULL CHECK (amount > 0),
  category TEXT NOT NULL,
  occurred_on TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text)
);

CREATE INDEX transactions_owner_date ON banmeaw.transactions (owner_id, occurred_on);

CREATE TABLE banmeaw.debts (
  id TEXT NOT NULL PRIMARY KEY,
  owner_id TEXT NOT NULL,
  title TEXT NOT NULL,
  amount BIGINT NOT NULL CHECK (amount > 0),
  category TEXT NOT NULL,
  due_on TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  paid_on TEXT,
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text)
);

CREATE INDEX debts_owner_due ON banmeaw.debts (owner_id, due_on);

CREATE INDEX debts_owner_paid ON banmeaw.debts (owner_id, paid_on);

CREATE TABLE banmeaw.households (
  id TEXT NOT NULL PRIMARY KEY,
  name TEXT NOT NULL,
  owner_id TEXT NOT NULL UNIQUE,
  owner_name TEXT NOT NULL,
  partner_id TEXT UNIQUE,
  partner_name TEXT,
  invite_hash TEXT UNIQUE,
  invite_expires BIGINT
);

CREATE TABLE banmeaw.household_splits (
  id TEXT NOT NULL PRIMARY KEY,
  home_id TEXT NOT NULL REFERENCES banmeaw.households(id),
  title TEXT NOT NULL,
  amount BIGINT NOT NULL CHECK (amount >= 2),
  payer_id TEXT NOT NULL,
  occurred_on TEXT NOT NULL,
  settled_on TEXT,
  revision BIGINT NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text)
);

CREATE INDEX household_splits_date ON banmeaw.household_splits (home_id, occurred_on DESC);

CREATE TABLE banmeaw.household_stock (
  id TEXT NOT NULL PRIMARY KEY,
  home_id TEXT NOT NULL REFERENCES banmeaw.households(id),
  title TEXT NOT NULL,
  quantity BIGINT NOT NULL CHECK (quantity >= 0 AND quantity <= 999999000),
  unit TEXT NOT NULL,
  low_at BIGINT CHECK (low_at >= 0 AND low_at <= 999999000),
  barcode TEXT,
  revision BIGINT NOT NULL DEFAULT 0,
  UNIQUE (home_id, barcode)
);

CREATE INDEX household_stock_title ON banmeaw.household_stock (home_id, title);

CREATE TABLE banmeaw.household_members (
  user_id TEXT PRIMARY KEY NOT NULL,
  home_id TEXT NOT NULL REFERENCES banmeaw.households(id),
  name TEXT NOT NULL
);

CREATE INDEX household_members_home ON banmeaw.household_members(home_id);

CREATE TABLE banmeaw.shared_debts (
  id TEXT PRIMARY KEY NOT NULL,
  home_id TEXT NOT NULL REFERENCES banmeaw.households(id),
  creator_id TEXT NOT NULL,
  title TEXT NOT NULL,
  amount BIGINT NOT NULL CHECK(amount > 0),
  due_on TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE banmeaw.shared_debt_shares (
  debt_id TEXT NOT NULL REFERENCES banmeaw.shared_debts(id),
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  amount BIGINT NOT NULL CHECK(amount >= 0),
  paid_on TEXT,
  PRIMARY KEY(debt_id, user_id)
);

CREATE TABLE banmeaw.receivables (
  id TEXT PRIMARY KEY NOT NULL,
  owner_id TEXT NOT NULL,
  person TEXT NOT NULL,
  title TEXT NOT NULL,
  amount BIGINT NOT NULL CHECK(amount > 0),
  due_on TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  paid_on TEXT
);

CREATE INDEX receivables_owner ON banmeaw.receivables(owner_id, due_on);
