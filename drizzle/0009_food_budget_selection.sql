ALTER TABLE transactions ADD COLUMN food_budget INTEGER CHECK(food_budget IN (0, 1));
--> statement-breakpoint
ALTER TABLE monthly_budgets ADD COLUMN food_month TEXT;
--> statement-breakpoint
ALTER TABLE monthly_budgets ADD COLUMN bill_month TEXT;
