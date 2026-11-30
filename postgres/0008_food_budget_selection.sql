ALTER TABLE banmeaw.transactions ADD COLUMN food_budget BIGINT CHECK(food_budget IN (0, 1));

ALTER TABLE banmeaw.monthly_budgets ADD COLUMN food_month TEXT;

ALTER TABLE banmeaw.monthly_budgets ADD COLUMN bill_month TEXT;
