ALTER TABLE banmeaw.monthly_budgets ADD COLUMN food_allowance BIGINT NOT NULL DEFAULT 0 CHECK(food_allowance >= 0);

ALTER TABLE banmeaw.debts ADD COLUMN paid_budget_month TEXT;

ALTER TABLE banmeaw.planned_payments ADD COLUMN paid_budget_month TEXT;
