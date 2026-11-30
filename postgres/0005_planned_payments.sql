CREATE TABLE banmeaw.planned_schedules (
  id TEXT PRIMARY KEY NOT NULL,
  owner_id TEXT NOT NULL,
  start_month TEXT NOT NULL,
  end_month TEXT
);

CREATE INDEX planned_schedules_owner ON banmeaw.planned_schedules(owner_id);

CREATE TABLE banmeaw.planned_versions (
  id TEXT PRIMARY KEY NOT NULL,
  schedule_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  from_month TEXT NOT NULL,
  title TEXT NOT NULL,
  amount BIGINT NOT NULL CHECK(amount > 0),
  category TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  due_day BIGINT CHECK(due_day BETWEEN 1 AND 31),
  UNIQUE(schedule_id, from_month)
);

CREATE INDEX planned_versions_owner ON banmeaw.planned_versions(owner_id, schedule_id);

CREATE TABLE banmeaw.planned_payments (
  id TEXT PRIMARY KEY NOT NULL,
  owner_id TEXT NOT NULL,
  schedule_id TEXT,
  planned_month TEXT NOT NULL,
  due_on TEXT,
  title TEXT NOT NULL,
  amount BIGINT NOT NULL CHECK(amount > 0),
  category TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  paid_on TEXT,
  actual_amount BIGINT CHECK(actual_amount > 0),
  payment_method TEXT CHECK(payment_method IN ('cash', 'qr', 'transfer')),
  cancelled BIGINT NOT NULL DEFAULT 0,
  UNIQUE(schedule_id, planned_month)
);

CREATE INDEX planned_payments_owner_month ON banmeaw.planned_payments(owner_id, planned_month);

CREATE INDEX planned_payments_owner_paid ON banmeaw.planned_payments(owner_id, paid_on);
