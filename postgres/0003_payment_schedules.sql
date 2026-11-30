CREATE TABLE banmeaw.payment_cards (
 id TEXT PRIMARY KEY NOT NULL,
 owner_id TEXT NOT NULL,
 name TEXT NOT NULL,
 due_day BIGINT NOT NULL CHECK(due_day BETWEEN 1 AND 31)
);

CREATE INDEX payment_cards_owner ON banmeaw.payment_cards(owner_id);

CREATE TABLE banmeaw.debt_schedules (
 id TEXT PRIMARY KEY NOT NULL,
 owner_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('installment', 'monthly')),
 title TEXT NOT NULL,
 amount BIGINT NOT NULL CHECK(amount > 0),
 category TEXT NOT NULL,
 note TEXT NOT NULL DEFAULT '',
 card_label TEXT NOT NULL DEFAULT '',
 card_id TEXT,
 due_day BIGINT NOT NULL CHECK(due_day BETWEEN 1 AND 31),
 starts_on TEXT NOT NULL,
 installment_count BIGINT,
 active BIGINT NOT NULL DEFAULT 1
);

CREATE INDEX debt_schedules_owner ON banmeaw.debt_schedules(owner_id, active);

ALTER TABLE banmeaw.debts ADD COLUMN schedule_id TEXT;

ALTER TABLE banmeaw.debts ADD COLUMN installment_no BIGINT;

ALTER TABLE banmeaw.debts ADD COLUMN installment_total BIGINT;

ALTER TABLE banmeaw.debts ADD COLUMN schedule_kind TEXT;

ALTER TABLE banmeaw.debts ADD COLUMN cancelled BIGINT NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX debts_schedule_month ON banmeaw.debts(schedule_id, installment_no);
