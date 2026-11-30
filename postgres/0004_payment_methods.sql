ALTER TABLE banmeaw.transactions ADD COLUMN payment_method TEXT;
ALTER TABLE banmeaw.debts ADD COLUMN purchased_on TEXT;
ALTER TABLE banmeaw.debt_schedules ADD COLUMN purchased_on TEXT;
