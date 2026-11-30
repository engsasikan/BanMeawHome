ALTER TABLE monthly_budgets ADD COLUMN food_allowance INTEGER NOT NULL DEFAULT 0 CHECK(food_allowance >= 0);
--> statement-breakpoint
ALTER TABLE debts ADD COLUMN paid_budget_month TEXT;
--> statement-breakpoint
ALTER TABLE planned_payments ADD COLUMN paid_budget_month TEXT;
