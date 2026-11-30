function paymentDate(month, day) {
  const [year, index] = month.split('-').map(Number);
  const last = new Date(Date.UTC(year, index, 0)).getUTCDate();
  return month + '-' + String(Math.min(day, last)).padStart(2, '0');
}
function paymentMonth(start, offset) {
  const [year, month] = start.slice(0, 7).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 7);
}
function scheduledDebt(db, schedule, index) {
  const date = paymentDate(paymentMonth(schedule.starts_on, index), schedule.due_day);
  return db.prepare(`INSERT OR IGNORE INTO debts
    (id, owner_id, title, amount, category, due_on, note, card_label, schedule_id, installment_no, installment_total, schedule_kind, purchased_on)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS
    (SELECT 1 FROM debt_schedules WHERE id = ? AND owner_id = ? AND active = 1)`)
    .bind(crypto.randomUUID(), schedule.owner_id, schedule.title, Number(schedule.amount), schedule.category,
      date, schedule.note, schedule.card_label, schedule.id, index + 1,
      schedule.kind === 'installment' ? Number(schedule.installment_count) : null, schedule.kind, schedule.purchased_on || null, schedule.id, schedule.owner_id);
}
async function materializeMonthly(db, owner, months) {
  const [schedules, existing] = await db.batch([
    db.prepare("SELECT id, owner_id, kind, title, amount, category, note, card_label, card_id, due_day, starts_on, installment_count, purchased_on FROM debt_schedules WHERE owner_id = ? AND kind = 'monthly' AND active = 1").bind(owner),
    db.prepare('SELECT schedule_id, installment_no FROM debts WHERE owner_id = ? AND schedule_id IS NOT NULL').bind(owner)
  ]);
  const known = new Set(existing.results.map(row => row.schedule_id + ':' + row.installment_no));
  const pending = [];
  for (const schedule of schedules.results) {
    const current = today().slice(0, 7);
    const wanted = new Set(months);
    for (let month = schedule.starts_on.slice(0, 7); month <= current; month = nextMonth(month)) wanted.add(month);
    for (const month of wanted) {
      const [y, m] = month.split('-').map(Number);
      const [sy, sm] = schedule.starts_on.slice(0, 7).split('-').map(Number);
      const index = (y - sy) * 12 + m - sm;
      if (index >= 0 && month <= '2099-12' && !known.has(schedule.id + ':' + (index + 1))) pending.push(scheduledDebt(db, schedule, index));
    }
  }
  for (let offset = 0; offset < pending.length; offset += 50) await db.batch(pending.slice(offset, offset + 50));
}
async function createDebtSchedule(db, owner, body, entry) {
  if (body.purchasedOn && !validDate(body.purchasedOn)) return json({ error: 'วันที่ทำรายการไม่ถูกต้อง' }, 400);
  const kind = body.scheduleType;
  if (!['installment', 'monthly'].includes(kind)) return json({ error: 'ประเภทรายการไม่ถูกต้อง' }, 400);
  const count = kind === 'installment' ? body.installmentCount : null;
  if (kind === 'installment' && (!Number.isInteger(count) || count < 2 || count > 120)) return json({ error: 'กรุณาระบุจำนวนงวดตั้งแต่ 2 ถึง 120 งวด' }, 400);
  let cardName = body.card ?? '';
  if (typeof cardName !== 'string' || cardName.length > 80) return json({ error: 'ชื่อบัตรต้องไม่เกิน 80 ตัวอักษร' }, 400);
  let dueDay = Number(entry.date.slice(8));
  const cardId = body.cardId || null;
  if (cardId && (typeof cardId !== 'string' || !/^[0-9a-f-]{36}$/.test(cardId))) return json({ error: 'ข้อมูลบัตรไม่ถูกต้อง' }, 400);
  if (cardId) {
    const { results } = await db.prepare('SELECT name, due_day FROM payment_cards WHERE id = ? AND owner_id = ?').bind(cardId, owner).all();
    if (!results[0]) return json({ error: 'ไม่พบบัตรที่ท่านมีสิทธิ์ใช้งาน' }, 400);
    cardName = results[0].name; dueDay = Number(results[0].due_day);
  }
  const start = paymentDate(entry.date.slice(0, 7), dueDay);
  if (!validDate(start) || (kind === 'installment' && paymentMonth(start, count - 1) > '2099-12')) return json({ error: 'ตารางชำระต้องอยู่ระหว่างปี ค.ศ. 2000 ถึง 2099' }, 400);
  const schedule = { id: crypto.randomUUID(), owner_id: owner, kind, title: entry.title, amount: entry.amount,
    category: entry.category, note: entry.note, card_label: cardName.trim(), card_id: cardId, due_day: dueDay,
    starts_on: start, installment_count: count, purchased_on: body.purchasedOn || null };
  const insert = db.prepare(`INSERT INTO debt_schedules
    (id, owner_id, kind, title, amount, category, note, card_label, card_id, due_day, starts_on, installment_count, purchased_on)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(schedule.id, owner, kind, schedule.title, schedule.amount,
      schedule.category, schedule.note, schedule.card_label, cardId, dueDay, start, count, schedule.purchased_on);
  // Create the series and its first payment atomically; monthly payments are generated as months are viewed.
  await db.batch([insert, ...Array.from({ length: count || 1 }, (_, i) => scheduledDebt(db, schedule, i))]);
  return json({ id: schedule.id, date: start, scheduled: true }, 201);
}
async function createCardPurchase(db, owner, body, entry) {
  if (typeof body.cardId !== 'string' || !/^[0-9a-f-]{36}$/.test(body.cardId) || !/^(20\d{2})-(0[1-9]|1[0-2])$/.test(body.dueMonth || '')) return json({ error: 'กรุณาเลือกบัตรและเดือนที่ต้องชำระ' }, 400);
  const { results } = await db.prepare('SELECT name, due_day FROM payment_cards WHERE id = ? AND owner_id = ?').bind(body.cardId, owner).all();
  const card = results[0];
  if (!card) return json({ error: 'ไม่พบบัตรที่ท่านมีสิทธิ์ใช้งาน' }, 400);
  const dueDate = paymentDate(body.dueMonth, Number(card.due_day));
  if (dueDate < entry.date) return json({ error: 'วันครบกำหนดต้องไม่อยู่ก่อนวันที่ทำรายการ กรุณาตรวจสอบเดือนที่ต้องชำระ' }, 400);
  const type = body.scheduleType || 'once';
  if (!['once', 'installment'].includes(type)) return json({ error: 'รายการผ่านบัตรจากหน้ารายจ่ายรองรับชำระครั้งเดียวหรือผ่อนเป็นงวด' }, 400);
  if (type === 'installment') {
    const response = await createDebtSchedule(db, owner, { ...body, card: card.name, purchasedOn: entry.date }, { ...entry, date: dueDate });
    const result = await response.json();
    return json({ ...result, ...(response.ok ? { debt: true, dueDate } : {}) }, response.status);
  }
  const id = crypto.randomUUID();
  await db.prepare('INSERT INTO debts(id, owner_id, title, amount, category, due_on, note, card_label, purchased_on) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, owner, entry.title, entry.amount, entry.category, dueDate, entry.note, card.name, entry.date).run();
  return json({ id, debt: true, dueDate }, 201);
}
async function handlePaymentSettings(request, url, db, owner) {
  const rejected = rejectWrite(request, url);
  if (rejected) return rejected;
  const cardMatch = url.pathname.match(/^\/api\/cards(?:\/([0-9a-f-]{36}))?$/);
  if (cardMatch) {
    const id = cardMatch[1];
    if (!(id ? request.method === 'PUT' : request.method === 'POST')) return json({ error: 'ระบบไม่รองรับการดำเนินการนี้' }, 405);
    const body = await request.json();
    if (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 80 || !Number.isInteger(body.dueDay) || body.dueDay < 1 || body.dueDay > 31) return json({ error: 'กรุณาระบุชื่อบัตรและวันครบกำหนดตั้งแต่ 1 ถึง 31' }, 400);
    const statement = id ? db.prepare('UPDATE payment_cards SET name = ?, due_day = ? WHERE id = ? AND owner_id = ?').bind(body.name.trim(), body.dueDay, id, owner)
      : db.prepare('INSERT INTO payment_cards(id, owner_id, name, due_day) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), owner, body.name.trim(), body.dueDay);
    const result = await statement.run();
    return result.meta.changes ? json({ updated: true }, id ? 200 : 201) : json({ error: 'ไม่พบบัตรที่สามารถแก้ไขได้' }, 404);
  }
  const stop = url.pathname.match(/^\/api\/debt-schedules\/([0-9a-f-]{36})\/stop$/);
  if (stop && request.method === 'POST') {
    const next = nextMonth(today().slice(0, 7)) + '-01';
    const results = await db.batch([
      db.prepare("UPDATE debt_schedules SET active = 0 WHERE id = ? AND owner_id = ? AND kind = 'monthly' AND active = 1").bind(stop[1], owner),
      db.prepare("UPDATE debts SET cancelled = 1 WHERE schedule_id = ? AND owner_id = ? AND due_on >= ? AND paid_on IS NULL AND EXISTS (SELECT 1 FROM debt_schedules WHERE id = ? AND owner_id = ? AND kind = 'monthly' AND active = 0)").bind(stop[1], owner, next, stop[1], owner)
    ]);
    return results[0].meta.changes ? json({ updated: true }) : json({ error: 'ไม่พบรายการรายเดือนที่สามารถยุติได้' }, 409);
  }
  return json({ error: 'ไม่พบหน้าที่ระบุ' }, 404);
}
