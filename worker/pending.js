function plannedMonth(value) {
  return typeof value === 'string' && /^20\d{2}-(0[1-9]|1[0-2])$/.test(value);
}
function cleanPlan(body) {
  if (!body || !plannedMonth(body.month) || (body.date !== null && (!validDate(body.date) || body.date.slice(0, 7) !== body.month))) return null;
  const entry = cleanEntry({ ...body, date: body.date || body.month + '-01' });
  return entry ? { ...entry, month: body.month, date: body.date, day: body.date ? Number(body.date.slice(8)) : null } : null;
}
function plannedInsert(db, owner, schedule, version, month) {
  return db.prepare(`INSERT OR IGNORE INTO planned_payments
    (id, owner_id, schedule_id, planned_month, due_on, title, amount, category, note)
    SELECT ?, ?, ?, ?, ?, title, amount, category, note FROM planned_versions
    WHERE id = ? AND owner_id = ? AND id = (SELECT id FROM planned_versions WHERE schedule_id = ? AND owner_id = ? AND from_month <= ? ORDER BY from_month DESC LIMIT 1)
    AND EXISTS (SELECT 1 FROM planned_schedules WHERE id = ? AND owner_id = ? AND start_month <= ? AND (end_month IS NULL OR end_month >= ?))`)
    .bind(crypto.randomUUID(), owner, schedule.id, month, version.due_day ? paymentDate(month, Number(version.due_day)) : null,
      version.id, owner, schedule.id, owner, month, schedule.id, owner, month, month);
}
async function materializePlanned(db, owner, selected) {
  const [schedules, versions, existing] = await db.batch([
    db.prepare('SELECT id, start_month, end_month FROM planned_schedules WHERE owner_id = ?').bind(owner),
    db.prepare('SELECT id, schedule_id, from_month, due_day FROM planned_versions WHERE owner_id = ? ORDER BY from_month DESC').bind(owner),
    db.prepare('SELECT schedule_id, planned_month FROM planned_payments WHERE owner_id = ? AND schedule_id IS NOT NULL').bind(owner)
  ]);
  const known = new Set(existing.results.map(row => row.schedule_id + ':' + row.planned_month));
  const statements = [];
  for (const schedule of schedules.results) {
    const months = new Set([selected]);
    for (let m = schedule.start_month; m <= today().slice(0, 7) && (!schedule.end_month || m <= schedule.end_month); m = nextMonth(m)) months.add(m);
    for (const month of months) {
      if (month < schedule.start_month || (schedule.end_month && month > schedule.end_month) || known.has(schedule.id + ':' + month)) continue;
      const version = versions.results.find(v => v.schedule_id === schedule.id && v.from_month <= month);
      if (version) statements.push(plannedInsert(db, owner, schedule, version, month));
    }
  }
  for (let i = 0; i < statements.length; i += 50) await db.batch(statements.slice(i, i + 50));
}
async function handlePending(request, url, db, owner) {
  const match = url.pathname.match(/^\/api\/pending(?:\/([0-9a-f-]{36})(?:\/(payment|stop))?)?$/);
  if (!match) return json({ error: 'ไม่พบรายการที่ระบุ' }, 404);
  const [, id, action] = match;
  if (request.method === 'GET' && !id) {
    const month = url.searchParams.get('month');
    if (!plannedMonth(month)) return json({ error: 'กรุณาเลือกเดือนให้ถูกต้อง' }, 400);
    await materializePlanned(db, owner, month);
    const [entries, overdue, schedules, dueToday] = await db.batch([
      db.prepare('SELECT id, schedule_id AS scheduleId, planned_month AS month, due_on AS date, title, amount, category, note, paid_on AS paidOn, actual_amount AS actualAmount, payment_method AS paymentMethod FROM planned_payments WHERE owner_id = ? AND planned_month = ? AND cancelled = 0 ORDER BY due_on, title').bind(owner, month),
      db.prepare('SELECT id, schedule_id AS scheduleId, planned_month AS month, due_on AS date, title, amount, category, note, paid_on AS paidOn, actual_amount AS actualAmount, payment_method AS paymentMethod FROM planned_payments WHERE owner_id = ? AND paid_on IS NULL AND cancelled = 0 AND planned_month <> ? AND ((due_on IS NOT NULL AND due_on < ?) OR (due_on IS NULL AND planned_month < ?)) ORDER BY planned_month, due_on, title').bind(owner, month, today(), today().slice(0, 7)),
      db.prepare('SELECT id, end_month AS endMonth FROM planned_schedules WHERE owner_id = ?').bind(owner),
      db.prepare('SELECT id, schedule_id AS scheduleId, planned_month AS month, due_on AS date, title, amount, category, note, paid_on AS paidOn, actual_amount AS actualAmount, payment_method AS paymentMethod FROM planned_payments WHERE owner_id = ? AND due_on = ? AND paid_on IS NULL AND cancelled = 0 ORDER BY title').bind(owner, today())
    ]);
    return json({ entries: entries.results, overdue: overdue.results, schedules: schedules.results, dueToday: dueToday.results, activeBudgetMonth: await activeBudgetMonth(db, owner) });
  }
  const rejected = rejectWrite(request, url);
  if (rejected) return rejected;
  if (action === 'payment') {
    if (request.method === 'DELETE') {
      const result = await db.prepare('UPDATE planned_payments SET paid_on = NULL, actual_amount = NULL, payment_method = NULL, paid_budget_month = NULL WHERE id = ? AND owner_id = ? AND paid_on IS NOT NULL AND cancelled = 0').bind(id, owner).run();
      return result.meta.changes ? json({ updated: true }) : json({ error: 'ไม่พบรายการที่ชำระแล้ว' }, 409);
    }
    if (request.method !== 'PUT') return json({ error: 'ระบบไม่รองรับการดำเนินการนี้' }, 405);
    const body = await request.json();
    if (!validDate(body.date) || body.date > today() || !Number.isSafeInteger(body.amount) || body.amount < 1 || body.amount > maxAmount || !['cash', 'qr', 'transfer'].includes(body.paymentMethod)) return json({ error: 'กรุณาระบุยอดจริง วันที่ชำระไม่เกินวันนี้ และวิธีชำระให้ครบ' }, 400);
    if (body.budgetMonth != null && !validBudgetMonth(body.budgetMonth)) return json({ error: 'กรุณาระบุเดือนที่ใช้เงินให้ถูกต้อง' }, 400);
    const result = await db.prepare('UPDATE planned_payments SET paid_on = ?, actual_amount = ?, payment_method = ?, paid_budget_month = ? WHERE id = ? AND owner_id = ? AND paid_on IS NULL AND cancelled = 0').bind(body.date, body.amount, body.paymentMethod, body.budgetMonth ?? null, id, owner).run();
    return result.meta.changes ? json({ updated: true }) : json({ error: 'ชำระรายการนี้แล้ว หรือไม่พบรายการ' }, 409);
  }
  if (action === 'stop' && request.method === 'POST') {
    const body = await request.json();
    if (!plannedMonth(body.month)) return json({ error: 'กรุณาระบุเดือนสุดท้ายที่ต้องชำระ' }, 400);
    const { results } = await db.prepare('SELECT id, start_month, end_month FROM planned_schedules WHERE id = ? AND owner_id = ?').bind(id, owner).all();
    if (!results[0] || body.month < results[0].start_month || results[0].end_month) return json({ error: 'ไม่พบแผนรายเดือนที่สามารถยุติได้' }, 409);
    await db.batch([
      db.prepare('UPDATE planned_schedules SET end_month = ? WHERE id = ? AND owner_id = ? AND end_month IS NULL').bind(body.month, id, owner),
      db.prepare('UPDATE planned_payments SET cancelled = 1 WHERE schedule_id = ? AND owner_id = ? AND planned_month > ? AND paid_on IS NULL').bind(id, owner, body.month)
    ]);
    return json({ updated: true });
  }
  if (action) return json({ error: 'ระบบไม่รองรับการดำเนินการนี้' }, 405);
  if (id && request.method === 'DELETE') {
    const result = await db.prepare('UPDATE planned_payments SET cancelled = 1 WHERE id = ? AND owner_id = ? AND paid_on IS NULL AND cancelled = 0').bind(id, owner).run();
    return result.meta.changes ? json({ deleted: true }) : json({ error: 'ไม่พบรายการที่สามารถลบได้' }, 409);
  }
  const creating = request.method === 'POST' && !id;
  if (!creating && !(request.method === 'PUT' && id)) return json({ error: 'ระบบไม่รองรับการดำเนินการนี้' }, 405);
  const body = await request.json();
  const entry = cleanPlan(body);
  if (!entry || (creating && !['once', 'monthly'].includes(body.repeat)) || (!creating && !['single', 'future'].includes(body.scope))) return json({ error: 'กรุณาระบุชื่อรายการ ยอดประมาณการ หมวดหมู่ เดือน และกำหนดชำระให้ถูกต้อง' }, 400);
  if (creating && body.repeat === 'monthly') {
    const schedule = { id: crypto.randomUUID() };
    const version = { id: crypto.randomUUID(), due_day: entry.day };
    await db.batch([
      db.prepare('INSERT INTO planned_schedules(id, owner_id, start_month) VALUES (?, ?, ?)').bind(schedule.id, owner, entry.month),
      db.prepare('INSERT INTO planned_versions(id, schedule_id, owner_id, from_month, title, amount, category, note, due_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(version.id, schedule.id, owner, entry.month, entry.title, entry.amount, entry.category, entry.note, entry.day),
      plannedInsert(db, owner, schedule, version, entry.month)
    ]);
    return json({ id: schedule.id }, 201);
  }
  if (creating) {
    const entryId = crypto.randomUUID();
    await db.prepare('INSERT INTO planned_payments(id, owner_id, planned_month, due_on, title, amount, category, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(entryId, owner, entry.month, entry.date, entry.title, entry.amount, entry.category, entry.note).run();
    return json({ id: entryId }, 201);
  }
  const { results } = await db.prepare('SELECT schedule_id, planned_month FROM planned_payments WHERE id = ? AND owner_id = ? AND paid_on IS NULL AND cancelled = 0').bind(id, owner).all();
  const original = results[0];
  if (!original) return json({ error: 'ไม่พบรายการที่สามารถแก้ไขได้' }, 409);
  if (original.schedule_id && original.planned_month !== entry.month) return json({ error: 'รายการรายเดือนต้องคงเดือนเดิมไว้' }, 400);
  if (body.scope === 'future') {
    if (!original.schedule_id) return json({ error: 'รายการนี้ไม่ใช่แผนรายเดือน' }, 400);
    const { results: future } = await db.prepare('SELECT id, planned_month FROM planned_payments WHERE owner_id = ? AND schedule_id = ? AND planned_month >= ? AND paid_on IS NULL AND cancelled = 0').bind(owner, original.schedule_id, entry.month).all();
    await db.batch([
      db.prepare('DELETE FROM planned_versions WHERE owner_id = ? AND schedule_id = ? AND from_month >= ?').bind(owner, original.schedule_id, entry.month),
      db.prepare('INSERT INTO planned_versions(id, schedule_id, owner_id, from_month, title, amount, category, note, due_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), original.schedule_id, owner, entry.month, entry.title, entry.amount, entry.category, entry.note, entry.day),
      ...future.map(row => db.prepare('UPDATE planned_payments SET title = ?, amount = ?, category = ?, note = ?, due_on = ? WHERE id = ? AND owner_id = ? AND paid_on IS NULL AND cancelled = 0').bind(entry.title, entry.amount, entry.category, entry.note, entry.day ? paymentDate(row.planned_month, entry.day) : null, row.id, owner))
    ]);
    return json({ updated: true });
  }
  const result = await db.prepare('UPDATE planned_payments SET title = ?, amount = ?, category = ?, note = ?, planned_month = ?, due_on = ? WHERE id = ? AND owner_id = ? AND paid_on IS NULL AND cancelled = 0').bind(entry.title, entry.amount, entry.category, entry.note, entry.month, entry.date, id, owner).run();
  return result.meta.changes ? json({ updated: true }) : json({ error: 'ไม่พบรายการที่สามารถแก้ไขได้' }, 409);
}
