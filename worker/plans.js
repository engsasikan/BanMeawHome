async function householdMembers(db, home) {
  const { results } = await db.prepare('SELECT user_id AS id, name FROM household_members WHERE home_id = ? ORDER BY name, user_id').bind(home.id).all();
  return [{ id: home.owner_id, name: home.owner_name },
    ...(home.partner_id ? [{ id: home.partner_id, name: home.partner_name }] : []), ...results];
}

async function handlePlans(request, url, db, user) {
  const path = url.pathname;
  const method = request.method;
  if (method !== 'GET') {
    const rejected = rejectWrite(request, url);
    if (rejected) return rejected;
  }
  if (path === '/api/plans' && method === 'GET') {
    const home = await currentHousehold(db, user);
    const members = home ? await householdMembers(db, home) : [];
    const { results: receivables } = await db.prepare('SELECT id, person, title, amount, due_on AS date, note, paid_on AS paidOn FROM receivables WHERE owner_id = ? ORDER BY due_on, id').bind(user).all();
    let debts = [], shares = [];
    if (home) {
      const rows = await db.batch([
        db.prepare('SELECT id, title, amount, due_on AS date, note, creator_id AS creatorId, card_label AS card FROM shared_debts WHERE home_id = ? ORDER BY due_on, id').bind(home.id),
        db.prepare('SELECT s.debt_id AS debtId, s.user_id AS userId, s.name, s.amount, s.paid_on AS paidOn FROM shared_debt_shares s JOIN shared_debts d ON d.id = s.debt_id WHERE d.home_id = ? ORDER BY s.user_id').bind(home.id)
      ]);
      debts = rows[0].results; shares = rows[1].results;
    }
    return json({ userId: user, home: home ? { name: home.name, isOwner: home.owner_id === user, members } : null,
      receivables, debts: debts.map(d => ({ ...d, shares: shares.filter(s => s.debtId === d.id).map(s => ({ ...s, isGuest: s.userId.startsWith('guest:') })) })) });
  }
  const match = path.match(/^\/api\/plans\/(receivables|shared)(?:\/([0-9a-f-]{36})(?:\/(payment|shares\/([0-9a-zA-Z_:%-]{1,600})))?)?$/);
  if (!match) return homeError('ไม่พบรายการ', 404);
  const [, kind, id, action, encodedTarget] = match;
  let target;
  try { target = encodedTarget ? decodeURIComponent(encodedTarget) : undefined; } catch { return homeError('ข้อมูลผู้ร่วมจ่ายไม่ถูกต้อง'); }
  if (target && !/^[0-9a-zA-Z_:-]{1,200}$/.test(target)) return homeError('ข้อมูลผู้ร่วมจ่ายไม่ถูกต้อง');
  const body = method === 'GET' ? {} : await request.json();
  if (kind === 'receivables') {
    if (action === 'payment' && ['PUT', 'DELETE'].includes(method)) {
      if (method === 'PUT' && (!validDate(body.date) || body.date > today())) return homeError('วันที่รับคืนต้องไม่เกินวันนี้');
      return homeChange(db.prepare('UPDATE receivables SET paid_on = ? WHERE id = ? AND owner_id = ? AND paid_on IS ' + (method === 'PUT' ? 'NULL' : 'NOT NULL')).bind(method === 'PUT' ? body.date : null, id, user), 'สถานะมีการเปลี่ยนแปลง กรุณาโหลดข้อมูลใหม่');
    }
    if (!id && method === 'POST') {
      const entry = cleanEntry({ ...body, category: 'ลูกหนี้' });
      const person = homeText(body.person, 80);
      if (!entry || !person) return homeError('กรุณาระบุชื่อลูกหนี้ รายการ ยอดเงิน และวันครบกำหนดชำระคืนให้ครบ');
      return homeChange(db.prepare('INSERT INTO receivables(id, owner_id, person, title, amount, due_on, note) VALUES(?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), user, person, entry.title, entry.amount, entry.date, entry.note), 'ไม่สามารถบันทึกรายการได้', 201);
    }
    return homeError('ระบบไม่รองรับการดำเนินการนี้', 405);
  }
  const home = await currentHousehold(db, user);
  if (!home) return homeError('กรุณาสร้างหรือเข้าร่วมครัวเรือนก่อนดำเนินการ', 403);
  if (action?.startsWith('shares/') && ['PUT', 'DELETE'].includes(method)) {
    if (method === 'PUT' && (!validDate(body.date) || body.date > today())) return homeError('วันที่ชำระต้องไม่เกินวันนี้');
    // A member can mark their own payment; the owner or creator can record it for them.
    return homeChange(db.prepare(`UPDATE shared_debt_shares SET paid_on = ? WHERE debt_id = ? AND user_id = ?
      AND paid_on IS ${method === 'PUT' ? 'NULL' : 'NOT NULL'} AND EXISTS
      (SELECT 1 FROM shared_debts WHERE id = ? AND home_id = ? AND (? = ? OR creator_id = ? OR ? = ?))`)
      .bind(method === 'PUT' ? body.date : null, id, target, id, home.id, user, target, user, home.owner_id, user), 'ไม่พบรายการที่ท่านมีสิทธิ์เปลี่ยนสถานะ');
  }
  if (!id && method === 'POST') {
    const entry = cleanEntry({ ...body, category: 'หนี้ร่วม' });
    const card = body.card ?? '';
    if (typeof card !== 'string' || card.length > 80) return homeError('ชื่อบัตรต้องไม่เกิน 80 ตัวอักษร');
    const members = await householdMembers(db, home);
    const shares = body.shares;
    if (!entry || !Array.isArray(shares) || !shares.length || shares.length > members.length + 1 ||
      shares.some(s => !s || typeof s !== 'object') ||
      new Set(shares.map(s => s.userId)).size !== shares.length ||
      !shares.some(s => members.some(m => m.id === s.userId)) ||
      shares.filter(s => s.userId === 'guest').length > 1 ||
      shares.some(s => (s.userId === 'guest' ? !homeText(s.name, 40) : !members.some(m => m.id === s.userId)) || !numberInRange(s.amount, 0, maxAmount)) ||
      shares.reduce((sum, s) => sum + s.amount, 0) !== entry.amount) return homeError('ยอดจัดสรรรวมต้องเท่ากับยอดหนี้ และเลือกสมาชิกในบ้านให้ถูกต้อง');
    const participants = shares.map(s => s.userId === 'guest'
      ? { userId: 'guest:' + crypto.randomUUID(), name: homeText(s.name, 40), amount: s.amount }
      : { userId: s.userId, name: members.find(m => m.id === s.userId).name, amount: s.amount });
    const debtId = crypto.randomUUID();
    await db.batch([
      db.prepare('INSERT INTO shared_debts(id, home_id, creator_id, title, amount, due_on, note, card_label) VALUES(?, ?, ?, ?, ?, ?, ?, ?)').bind(debtId, home.id, user, entry.title, entry.amount, entry.date, entry.note, card.trim()),
      ...participants.map(s => db.prepare('INSERT INTO shared_debt_shares(debt_id, user_id, name, amount) VALUES(?, ?, ?, ?)').bind(debtId, s.userId, s.name, s.amount))
    ]);
    return json({ id: debtId }, 201);
  }
  return homeError('ระบบไม่รองรับการดำเนินการนี้', 405);
}
