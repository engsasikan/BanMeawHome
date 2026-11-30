const stockLimit = 999999000;
const inviteDuration = 72 * 60 * 60 * 1000;

function homeError(error, status = 400) {
  return json({ error }, status);
}

function homeText(value, max) {
  return typeof value === 'string' && value.length <= max ? value.trim() : '';
}

function numberInRange(value, min, max) {
  return Number.isSafeInteger(value) && value >= min && value <= max;
}

async function hashHouseholdInvite(code) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
  return householdHex(new Uint8Array(bytes));
}

function householdHex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

async function homeChange(statement, message, status = 200) {
  const result = await statement.run();
  return result.meta.changes ? json({ updated: true }, status) : homeError(message, 409);
}

async function currentHousehold(db, user) {
  const { results } = await db.prepare(`SELECT id, name, owner_id, owner_name, partner_id, partner_name
    FROM households WHERE owner_id = ? OR partner_id = ? OR id IN
      (SELECT home_id FROM household_members WHERE user_id = ?)`).bind(user, user, user).all();
  return results[0];
}

async function readHousehold(db, home, user) {
  if (!home) return json({ home: null });
  const isOwner = user === home.owner_id;
  const members = await householdMembers(db, home);
  const me = members.find(m => m.id === user);
  const other = members.find(m => m.id !== user);
  const [splits, stock] = await db.batch([
    db.prepare(`SELECT id, title, amount, occurred_on AS date, settled_on AS settledOn, revision,
        (payer_id = ?) AS mine
      FROM household_splits WHERE home_id = ? ORDER BY occurred_on DESC, created_at DESC`).bind(user, home.id),
    db.prepare(`SELECT id, title, quantity, unit, low_at AS lowAt, barcode, revision
      FROM household_stock WHERE home_id = ? ORDER BY title COLLATE NOCASE, id`).bind(home.id)
  ]);
  return json({
    home: {
      name: home.name, isOwner, members: members.map(member => ({ ...member, isOwner: member.id === home.owner_id })), userId: user,
      myName: me?.name,
      otherName: other?.name
    },
    splits: splits.results,
    stock: stock.results
  });
}

async function createHousehold(request, db, user) {
  const body = await request.json();
  const name = homeText(body?.name, 60);
  const alias = homeText(body?.alias, 40);
  if (!name || !alias) return homeError('กรุณาระบุชื่อครัวเรือนและชื่อผู้ใช้งาน');
  const statement = db.prepare(`INSERT INTO households (id, name, owner_id, owner_name)
    SELECT ?, ?, ?, ? WHERE NOT EXISTS (
      SELECT 1 FROM households WHERE owner_id = ? OR partner_id = ?
    ) AND NOT EXISTS (SELECT 1 FROM household_members WHERE user_id = ?)`)
    .bind(crypto.randomUUID(), name, user, alias, user, user, user);
  return homeChange(statement, 'บัญชีนี้เป็นสมาชิกครัวเรือนอยู่แล้ว', 201);
}

async function joinHousehold(request, db, user) {
  const body = await request.json();
  const alias = homeText(body?.alias, 40);
  const code = homeText(body?.code, 40).toLowerCase().replace(/[\s-]+/g, '');
  if (!alias || !/^[a-f0-9]{20}$/.test(code)) return homeError('กรุณาระบุชื่อผู้ใช้งานและรหัสเชิญเข้าร่วมให้ครบ');
  const hash = await hashHouseholdInvite(code);
  const statement = db.prepare(`INSERT OR IGNORE INTO household_members(user_id, home_id, name)
    SELECT ?, id, ? FROM households WHERE invite_hash = ? AND invite_expires > ? AND owner_id <> ?
      AND NOT EXISTS (SELECT 1 FROM households WHERE owner_id = ? OR partner_id = ?)
      AND NOT EXISTS (SELECT 1 FROM household_members WHERE user_id = ?)`
  ).bind(user, alias, hash, Date.now(), user, user, user, user);
  return homeChange(statement, 'รหัสเชิญหมดอายุหรือไม่ถูกต้อง หรือบัญชีนี้เป็นสมาชิกครัวเรือนอยู่แล้ว', 201);
}

async function makeHouseholdInvite(db, home, user) {
  if (home.owner_id !== user) return homeError('เฉพาะผู้ดูแลครัวเรือนเท่านั้นที่สามารถสร้างรหัสเชิญได้', 403);
  const code = householdHex(crypto.getRandomValues(new Uint8Array(10)));
  const expires = Date.now() + inviteDuration;
  const statement = db.prepare(`UPDATE households SET invite_hash = ?, invite_expires = ?
    WHERE id = ? AND owner_id = ?`
  ).bind(await hashHouseholdInvite(code), expires, home.id, user);
  const result = await statement.run();
  return result.meta.changes ? json({ code, expires }, 201) : homeError('ไม่พบครัวเรือนที่ระบุ', 409);
}

async function changeSplit(request, db, home, user, id, isSettlement) {
  const method = request.method;
  if (isSettlement) {
    const body = await request.json();
    if (!numberInRange(body?.revision, 0, Number.MAX_SAFE_INTEGER)) return homeError('กรุณาเปิดรายการใหม่และดำเนินการอีกครั้ง');
    const settle = method === 'PUT';
    const condition = settle ? 'settled_on IS NULL' : 'settled_on IS NOT NULL';
    const statement = db.prepare(`UPDATE household_splits SET settled_on = ?, revision = revision + 1
      WHERE id = ? AND home_id = ? AND revision = ? AND ${condition}`
    ).bind(settle ? today() : null, id, home.id, body.revision);
    return homeChange(statement, 'สถานะรายการมีการเปลี่ยนแปลง กรุณาโหลดข้อมูลใหม่');
  }

  if (method === 'DELETE') {
    const body = await request.json();
    if (!numberInRange(body?.revision, 0, Number.MAX_SAFE_INTEGER)) return homeError('กรุณาเปิดรายการใหม่และดำเนินการอีกครั้ง');
    return homeChange(db.prepare(`DELETE FROM household_splits
      WHERE id = ? AND home_id = ? AND revision = ? AND settled_on IS NULL`).bind(id, home.id, body.revision),
    'ไม่พบรายการที่สามารถลบได้ กรุณาโหลดข้อมูลใหม่');
  }

  const members = await householdMembers(db, home);
  if (members.length !== 2) return homeError('การแบ่งค่าใช้จ่ายเท่ากันรองรับสมาชิกสองคน สำหรับสมาชิกหลายคน กรุณาใช้เมนูหนี้สินร่วม', 409);
  const body = await request.json();
  const title = homeText(body?.title, 100);
  const payer = body?.payer === 'me' ? user : body?.payer === 'other'
    ? members.find(m => m.id !== user)?.id : null;
  if (!title || !payer || !numberInRange(body?.amount, 2, maxAmount) ||
      !validDate(body?.date) || body.date > today()) {
    return homeError('กรุณาระบุชื่อรายการ ผู้ชำระเงิน วันที่ และยอดตั้งแต่ 0.02 บาท');
  }
  const fields = [title, body.amount, payer, body.date];
  if (method === 'POST') {
    return homeChange(db.prepare(`INSERT INTO household_splits
      (title, amount, payer_id, occurred_on, id, home_id) VALUES (?, ?, ?, ?, ?, ?)`
    ).bind(...fields, crypto.randomUUID(), home.id), 'ไม่สามารถเพิ่มรายการได้', 201);
  }
  if (!numberInRange(body.revision, 0, Number.MAX_SAFE_INTEGER)) return homeError('กรุณาเปิดรายการใหม่และดำเนินการอีกครั้ง');
  return homeChange(db.prepare(`UPDATE household_splits
    SET title = ?, amount = ?, payer_id = ?, occurred_on = ?, revision = revision + 1
    WHERE id = ? AND home_id = ? AND revision = ? AND settled_on IS NULL`
  ).bind(...fields, id, home.id, body.revision), 'รายการมีการเปลี่ยนแปลง กรุณาโหลดข้อมูลใหม่');
}

async function changeStock(request, db, home, id, adjust) {
  const method = request.method;
  if (method === 'DELETE') {
    const body = await request.json();
    if (!numberInRange(body?.revision, 0, Number.MAX_SAFE_INTEGER)) return homeError('กรุณาเปิดรายการใหม่และดำเนินการอีกครั้ง');
    return homeChange(db.prepare('DELETE FROM household_stock WHERE id = ? AND home_id = ? AND revision = ?')
      .bind(id, home.id, body.revision), 'รายการมีการเปลี่ยนแปลง กรุณาโหลดข้อมูลใหม่');
  }

  const body = await request.json();
  if (adjust) {
    if (!numberInRange(body?.delta, -stockLimit, stockLimit) || body.delta === 0) return homeError('จำนวนที่ปรับไม่ถูกต้อง');
    const statement = db.prepare(`UPDATE household_stock SET quantity = quantity + ?, revision = revision + 1
      WHERE id = ? AND home_id = ? AND quantity + ? BETWEEN 0 AND ?`
    ).bind(body.delta, id, home.id, body.delta, stockLimit);
    return homeChange(statement, 'ไม่สามารถปรับจำนวนวัสดุคงเหลือได้ กรุณาโหลดข้อมูลล่าสุด');
  }

  const title = homeText(body?.title, 100);
  const unit = homeText(body?.unit, 30);
  const barcode = body?.barcode === '' ? null : homeText(body?.barcode, 40);
  if (!title || !unit || !numberInRange(body?.quantity, 0, stockLimit) ||
      (body.lowAt !== null && !numberInRange(body.lowAt, 0, stockLimit)) ||
      (barcode !== null && !/^[0-9A-Za-z-]{1,40}$/.test(barcode))) {
    return homeError('กรุณาตรวจสอบชื่อวัสดุ จำนวน หน่วย และบาร์โค้ด');
  }
  const fields = [title, body.quantity, unit, body.lowAt, barcode];
  if (method === 'POST') {
    const insert = db.prepare(`INSERT OR IGNORE INTO household_stock
      (title, quantity, unit, low_at, barcode, id, home_id) VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(...fields, crypto.randomUUID(), home.id);
    return homeChange(insert, 'มีรายการวัสดุที่ใช้บาร์โค้ดนี้อยู่แล้ว', 201);
  }
  if (!numberInRange(body.revision, 0, Number.MAX_SAFE_INTEGER)) return homeError('กรุณาเปิดรายการใหม่และดำเนินการอีกครั้ง');
  const update = db.prepare(`UPDATE OR IGNORE household_stock
    SET title = ?, quantity = ?, unit = ?, low_at = ?, barcode = ?, revision = revision + 1
    WHERE id = ? AND home_id = ? AND revision = ?`
  ).bind(...fields, id, home.id, body.revision);
  return homeChange(update, 'รายการถูกแก้ไขหรือมีบาร์โค้ดนี้อยู่แล้ว กรุณาโหลดข้อมูลใหม่');
}

async function handleHousehold(request, url, db, user) {
  const path = url.pathname.slice('/api/home'.length);
  const method = request.method;
  if (path === '' && method === 'POST') return createHousehold(request, db, user);
  if (path === '/join' && method === 'POST') return joinHousehold(request, db, user);

  const home = await currentHousehold(db, user);
  if (path === '' && method === 'GET') return readHousehold(db, home, user);
  if (!home) return homeError('กรุณาสร้างหรือเข้าร่วมครัวเรือนก่อนดำเนินการ', 403);
  if (path === '/invite' && method === 'POST') return makeHouseholdInvite(db, home, user);

  if (path === '' && method === 'PUT') {
    if (home.owner_id !== user) return homeError('เฉพาะผู้ดูแลครัวเรือนเท่านั้นที่แก้ไขชื่อครัวเรือนได้', 403);
    const body = await request.json();
    const name = homeText(body?.name, 60);
    if (!name) return homeError('กรุณาระบุชื่อครัวเรือน ไม่เกิน 60 ตัวอักษร');
    return homeChange(db.prepare('UPDATE households SET name = ? WHERE id = ? AND owner_id = ?').bind(name, home.id, user), 'ไม่พบครัวเรือนที่สามารถแก้ไขได้');
  }
  const memberMatch = path.match(/^\/members\/([^/]+)$/);
  if (memberMatch && method === 'PUT') {
    let memberId;
    try { memberId = decodeURIComponent(memberMatch[1]); } catch { return homeError('ข้อมูลสมาชิกไม่ถูกต้อง'); }
    const members = await householdMembers(db, home);
    if (!members.some(member => member.id === memberId)) return homeError('ไม่พบสมาชิกในครัวเรือนนี้', 404);
    if (home.owner_id !== user && memberId !== user) return homeError('แก้ไขได้เฉพาะชื่อของตนเอง หรือให้ผู้ดูแลครัวเรือนดำเนินการ', 403);
    const body = await request.json();
    const name = homeText(body?.name, 40);
    if (!name) return homeError('กรุณาระบุชื่อสมาชิก ไม่เกิน 40 ตัวอักษร');
    const statement = memberId === home.owner_id
      ? db.prepare('UPDATE households SET owner_name = ? WHERE id = ? AND owner_id = ?').bind(name, home.id, memberId)
      : memberId === home.partner_id
        ? db.prepare('UPDATE households SET partner_name = ? WHERE id = ? AND partner_id = ?').bind(name, home.id, memberId)
        : db.prepare('UPDATE household_members SET name = ? WHERE home_id = ? AND user_id = ?').bind(name, home.id, memberId);
    return homeChange(statement, 'ไม่พบสมาชิกที่สามารถแก้ไขได้');
  }

  const match = path.match(/^\/(splits|stock)(?:\/([0-9a-f-]{36})(?:\/(settle|reopen|adjust))?)?$/);
  if (!match) return homeError('ไม่พบหน้าที่ระบุ', 404);
  const [, collection, id, action] = match;
  const standard = action === undefined && (id ? method === 'PUT' || method === 'DELETE' : method === 'POST');
  if (collection === 'splits') {
    const settle = (action === 'settle' && method === 'PUT') || (action === 'reopen' && method === 'POST');
    if (standard || settle) return changeSplit(request, db, home, user, id, settle);
  } else {
    const adjust = action === 'adjust' && method === 'POST';
    if (standard || adjust) return changeStock(request, db, home, id, adjust);
  }
  return homeError('ระบบไม่รองรับการดำเนินการนี้', 405);
}
