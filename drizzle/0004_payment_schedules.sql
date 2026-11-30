CREATE TABLE payment_cards (
 id TEXT PRIMARY KEY NOT NULL,
 owner_id TEXT NOT NULL,
 name TEXT NOT NULL,
 due_day INTEGER NOT NULL CHECK(due_day BETWEEN 1 AND 31)
);
--> statement-breakpoint
CREATE INDEX payment_cards_owner ON payment_cards(owner_id);
--> statement-breakpoint
CREATE TABLE debt_schedules (
 id TEXT PRIMARY KEY NOT NULL,
 owner_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('installment', 'monthly')),
 title TEXT NOT NULL,
 amount INTEGER NOT NULL CHECK(amount > 0),
 category TEXT NOT NULL,
 note TEXT NOT NULL DEFAULT '',
 card_label TEXT NOT NULL DEFAULT '',
 card_id TEXT,
 due_day INTEGER NOT NULL CHECK(due_day BETWEEN 1 AND 31),
 starts_on TEXT NOT NULL,
 installment_count INTEGER,
 active INTEGER NOT NULL DEFAULT 1
);
--> statement-breakpoint
CREATE INDEX debt_schedules_owner ON debt_schedules(owner_id, active);
--> statement-breakpoint
ALTER TABLE debts ADD COLUMN schedule_id TEXT;
--> statement-breakpoint
ALTER TABLE debts ADD COLUMN installment_no INTEGER;
--> statement-breakpoint
ALTER TABLE debts ADD COLUMN installment_total INTEGER;
--> statement-breakpoint
ALTER TABLE debts ADD COLUMN schedule_kind TEXT;
--> statement-breakpoint
ALTER TABLE debts ADD COLUMN cancelled INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE UNIQUE INDEX debts_schedule_month ON debts(schedule_id, installment_no);
