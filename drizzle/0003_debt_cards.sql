ALTER TABLE debts ADD COLUMN card_label TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE shared_debts ADD COLUMN card_label TEXT NOT NULL DEFAULT '';
