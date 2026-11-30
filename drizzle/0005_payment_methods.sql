ALTER TABLE transactions ADD COLUMN payment_method TEXT;
--> statement-breakpoint
ALTER TABLE debts ADD COLUMN purchased_on TEXT;
--> statement-breakpoint
ALTER TABLE debt_schedules ADD COLUMN purchased_on TEXT;
