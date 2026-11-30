ALTER TABLE transactions ADD COLUMN budget_month TEXT;
--> statement-breakpoint
CREATE INDEX transactions_owner_budget ON transactions(owner_id, budget_month);
--> statement-breakpoint
CREATE TABLE monthly_budgets (
  owner_id TEXT NOT NULL,
  month TEXT NOT NULL,
  opening_amount INTEGER NOT NULL DEFAULT 0 CHECK(opening_amount >= 0),
  PRIMARY KEY(owner_id, month)
);
