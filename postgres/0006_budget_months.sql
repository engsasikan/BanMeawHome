ALTER TABLE banmeaw.transactions ADD COLUMN budget_month TEXT;

CREATE INDEX transactions_owner_budget ON banmeaw.transactions(owner_id, budget_month);

CREATE TABLE banmeaw.monthly_budgets (
  owner_id TEXT NOT NULL,
  month TEXT NOT NULL,
  opening_amount BIGINT NOT NULL DEFAULT 0 CHECK(opening_amount >= 0),
  PRIMARY KEY(owner_id, month)
);
