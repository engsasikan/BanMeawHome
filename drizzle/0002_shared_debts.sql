CREATE TABLE household_members (
  user_id TEXT PRIMARY KEY NOT NULL,
  home_id TEXT NOT NULL REFERENCES households(id),
  name TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX household_members_home ON household_members(home_id);
--> statement-breakpoint
CREATE TABLE shared_debts (
  id TEXT PRIMARY KEY NOT NULL,
  home_id TEXT NOT NULL REFERENCES households(id),
  creator_id TEXT NOT NULL,
  title TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK(amount > 0),
  due_on TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint
CREATE TABLE shared_debt_shares (
  debt_id TEXT NOT NULL REFERENCES shared_debts(id),
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK(amount >= 0),
  paid_on TEXT,
  PRIMARY KEY(debt_id, user_id)
);
--> statement-breakpoint
CREATE TABLE receivables (
  id TEXT PRIMARY KEY NOT NULL,
  owner_id TEXT NOT NULL,
  person TEXT NOT NULL,
  title TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK(amount > 0),
  due_on TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  paid_on TEXT
);
--> statement-breakpoint
CREATE INDEX receivables_owner ON receivables(owner_id, due_on);
