const appZone = 'Asia/Bangkok';
const maxAmount = 99999999999;

const pageHeaders = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'self' https://chatgpt.com https://*.chatgpt.com https://chatgpt-team.site https://*.chatgpt-team.site",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin'
};

function json(body, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

function validDate(value) {
  if (typeof value !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function today() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: appZone }).format(new Date());
}

function validMonth(value) {
  return typeof value === 'string' && /^(?:20\d{2}-(0[1-9]|1[0-2])|2100-01)$/.test(value);
}

function nextMonth(value) {
  const [year, month] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7);
}

function cleanEntry(body) {
  if (!body || typeof body !== 'object') return null;
  const { title, amount, category, date, note } = body;
  if (typeof title !== 'string' || !title.trim() || title.length > 100 ||
      !Number.isSafeInteger(amount) || amount < 1 || amount > maxAmount ||
      typeof category !== 'string' || !category.trim() || category.length > 40 ||
      !validDate(date) || typeof note !== 'string' || note.length > 500) {
    return null;
  }

  return { title: title.trim(), amount, category: category.trim(), date, note: note.trim() };
}

async function listLedger(db, owner, selected, due, includeBudget = false) {
  const budget = includeBudget ? await readBudget(db, owner, selected) : undefined;
  if (budget) due = budget.billMonth;
  else await materializeMonthly(db, owner, [selected, due]);
  const start = selected + '-01';
  const end = nextMonth(selected) + '-01';
  const dueStart = due + '-01';
  const dueEnd = nextMonth(due) + '-01';
  const now = today();

  const [transactions, debts, overdue, cards, schedules] = await db.batch([
    db.prepare(`SELECT id, kind, title, amount, category, occurred_on AS date, note, 0 AS linked, NULL AS dueDate, NULL AS card, payment_method AS paymentMethod, NULL AS purchasedOn, COALESCE(budget_month, SUBSTR(occurred_on, 1, 7)) AS budgetMonth, food_budget AS foodBudget
        FROM transactions WHERE owner_id = ? AND occurred_on >= ? AND occurred_on < ?
      UNION ALL
      SELECT id, 'expense', title, amount, CASE WHEN purchased_on IS NOT NULL THEN category ELSE 'ชำระหนี้' END, paid_on, note, 1, due_on, card_label, CASE WHEN card_label <> '' THEN 'card' ELSE NULL END, purchased_on, COALESCE(paid_budget_month, SUBSTR(due_on, 1, 7)), NULL
        FROM debts WHERE owner_id = ? AND paid_on >= ? AND paid_on < ? AND cancelled = 0
      UNION ALL
      SELECT id, 'expense', title, actual_amount, category, paid_on, note, 2, COALESCE(due_on, planned_month || '-01'), NULL, payment_method, NULL, COALESCE(paid_budget_month, planned_month), NULL
        FROM planned_payments WHERE owner_id = ? AND paid_on >= ? AND paid_on < ? AND cancelled = 0
      ORDER BY date DESC, title ASC`).bind(owner, start, end, owner, start, end, owner, start, end),
    db.prepare(`SELECT id, title, amount, category, due_on AS date, note, paid_on AS paidOn, card_label AS card, schedule_kind AS scheduleType, installment_no AS installmentNo, installment_total AS installmentTotal, purchased_on AS purchasedOn
      FROM debts WHERE owner_id = ? AND due_on >= ? AND due_on < ? AND cancelled = 0
      ORDER BY due_on ASC, created_at ASC`).bind(owner, dueStart, dueEnd),
    db.prepare(`SELECT id, title, amount, category, due_on AS date, note, paid_on AS paidOn, card_label AS card, schedule_kind AS scheduleType, installment_no AS installmentNo, installment_total AS installmentTotal, purchased_on AS purchasedOn
      FROM debts WHERE owner_id = ? AND due_on < ? AND paid_on IS NULL AND cancelled = 0
      ORDER BY due_on ASC, created_at ASC`).bind(owner, now),
    db.prepare('SELECT id, name, due_day AS dueDay FROM payment_cards WHERE owner_id = ? ORDER BY name, id').bind(owner),
    db.prepare("SELECT id, title, amount, due_day AS dueDay, starts_on AS startsOn, card_label AS card, active FROM debt_schedules WHERE owner_id = ? AND kind = 'monthly' ORDER BY title, id").bind(owner)
  ]);
  return json({ budget, activeBudgetMonth: await activeBudgetMonth(db, owner), transactions: transactions.results, debts: debts.results, overdue: overdue.results, cards: cards.results, schedules: schedules.results });
}

async function mutateEntry(request, db, owner, collection, id, isPayment) {
  const isDebt = collection === 'debts';
  const method = request.method;

  if (isPayment) {
    if (method === 'DELETE') {
      const result = await db.prepare('UPDATE debts SET paid_on = NULL, paid_budget_month = NULL WHERE id = ? AND owner_id = ? AND paid_on IS NOT NULL').bind(id, owner).run();
      return result.meta.changes ? json({ updated: true }) : json({ error: 'รายการนี้ยังไม่มีการบันทึกการชำระ' }, 409);
    }
    if (method !== 'PUT') return json({ error: 'ระบบไม่รองรับการดำเนินการนี้' }, 405);
    const body = await request.json();
    if (!validDate(body?.date) || body.date > today()) {
      return json({ error: 'วันที่ชำระต้องเป็นวันนี้หรือวันที่ผ่านมาแล้ว' }, 400);
    }
    if (body.budgetMonth != null && !validBudgetMonth(body.budgetMonth)) return json({ error: 'กรุณาระบุเดือนที่ใช้เงินให้ถูกต้อง' }, 400);
    const result = await db.prepare('UPDATE debts SET paid_on = ?, paid_budget_month = ? WHERE id = ? AND owner_id = ? AND paid_on IS NULL AND cancelled = 0').bind(body.date, body.budgetMonth ?? null, id, owner).run();
    return result.meta.changes ? json({ updated: true }) : json({ error: 'ชำระรายการนี้ไปแล้ว หรือไม่พบรายการ' }, 409);
  }

  if (method === 'DELETE' && id) {
    const sql = isDebt
      ? 'UPDATE debts SET cancelled = 1 WHERE id = ? AND owner_id = ? AND paid_on IS NULL AND cancelled = 0'
      : 'DELETE FROM transactions WHERE id = ? AND owner_id = ?';
    const result = await db.prepare(sql).bind(id, owner).run();
    return result.meta.changes ? json({ deleted: true }) : json({ error: 'ไม่พบรายการที่สามารถลบได้' }, 409);
  }

  const creating = method === 'POST' && !id;
  if (!creating && !(method === 'PUT' && id)) return json({ error: 'ระบบไม่รองรับการดำเนินการนี้' }, 405);

  const body = await request.json();
  const entry = cleanEntry(body);
  if (!entry || (!isDebt && !['income', 'expense'].includes(body.kind))) {
    return json({ error: 'กรุณาระบุชื่อรายการ จำนวนเงิน หมวดหมู่ และวันที่ให้ครบ' }, 400);
  }

  if (isDebt && entry.category === 'บัตรเครดิต') {
    if (typeof body.cardId !== 'string') return json({ error: 'กรุณาเลือกบัตรที่ตั้งค่าไว้' }, 400);
    const { results: selectedCards } = await db.prepare('SELECT name, due_day FROM payment_cards WHERE id = ? AND owner_id = ?').bind(body.cardId, owner).all();
    const selectedCard = selectedCards[0];
    if (!selectedCard) return json({ error: 'ไม่พบบัตรที่เลือก กรุณาเลือกบัตรของคุณ' }, 400);
    if (!validMonth(body.dueMonth)) return json({ error: 'กรุณาเลือกเดือนที่ต้องชำระ' }, 400);
    entry.date = paymentDate(body.dueMonth, selectedCard.due_day);
    body.card = selectedCard.name;
  }

  const { title, amount, category, date, note } = entry;
  if (!isDebt && body.budgetMonth != null && !validBudgetMonth(body.budgetMonth)) return json({ error: 'กรุณาระบุเดือนงบประมาณให้ถูกต้อง' }, 400);
  const budgetMonth = body.budgetMonth ?? null;
  if (!isDebt && body.foodBudget != null && typeof body.foodBudget !== 'boolean') return json({ error: 'ตัวเลือกหักงบอาหารไม่ถูกต้อง' }, 400);
  const foodBudget = body.foodBudget == null ? null : body.foodBudget ? 1 : 0;
  const paymentMethod = !isDebt && body.kind === 'expense' ? body.paymentMethod ?? null : null;
  if (paymentMethod !== null && !['cash', 'qr', 'card'].includes(paymentMethod)) return json({ error: 'วิธีชำระเงินไม่ถูกต้อง' }, 400);
  if (paymentMethod === 'card') {
    if (!creating) return json({ error: 'ไม่สามารถเปลี่ยนรายการเงินสดหรือสแกนชำระเป็นหนี้บัตรผ่านการแก้ไขได้ กรุณาสร้างรายการบัตรใหม่' }, 400);
    return createCardPurchase(db, owner, body, entry);
  }
  if (isDebt && creating && body.scheduleType && body.scheduleType !== 'once') return createDebtSchedule(db, owner, body, entry);
  const entryId = id || crypto.randomUUID();
  const fields = [title, amount, category, date, note];
  const card = body.card ?? '';
  if (isDebt && (typeof card !== 'string' || card.length > 80)) return json({ error: 'ชื่อบัตรต้องไม่เกิน 80 ตัวอักษร' }, 400);
  let statement;
  if (isDebt) {
    statement = creating
      ? db.prepare('INSERT INTO debts (title, amount, category, due_on, note, card_label, id, owner_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(...fields, card.trim(), entryId, owner)
      : db.prepare('UPDATE debts SET title = ?, amount = ?, category = ?, due_on = ?, note = ?, card_label = ? WHERE id = ? AND owner_id = ? AND paid_on IS NULL AND cancelled = 0').bind(...fields, card.trim(), entryId, owner);
  } else {
    statement = creating
      ? db.prepare('INSERT INTO transactions (title, amount, category, occurred_on, note, kind, payment_method, budget_month, food_budget, id, owner_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(...fields, body.kind, paymentMethod, budgetMonth, foodBudget, entryId, owner)
      : db.prepare('UPDATE transactions SET title = ?, amount = ?, category = ?, occurred_on = ?, note = ?, kind = ?, payment_method = ?, budget_month = CASE WHEN ? = 1 THEN ? ELSE budget_month END, food_budget = CASE WHEN ? = 1 THEN ? ELSE food_budget END WHERE id = ? AND owner_id = ?').bind(...fields, body.kind, paymentMethod, Object.hasOwn(body, 'budgetMonth') ? 1 : 0, budgetMonth, Object.hasOwn(body, 'foodBudget') ? 1 : 0, foodBudget, entryId, owner);
  }

  if (isDebt && !creating && body.editScope === 'future') {
    const { results: originals } = await db.prepare("SELECT schedule_id, due_on FROM debts WHERE id = ? AND owner_id = ? AND schedule_kind = 'monthly' AND paid_on IS NULL AND cancelled = 0").bind(id, owner).all();
    const original = originals[0];
    if (!original) return json({ error: 'ไม่พบรายการรายเดือนที่สามารถแก้ไขได้' }, 409);
    if (entry.date.slice(0, 7) !== original.due_on.slice(0, 7)) return json({ error: 'การแก้ยอดหลายเดือนต้องใช้เดือนเดิม หากต้องการย้ายเดือนให้เลือกแก้เฉพาะเดือนนี้' }, 400);
    const results = await db.batch([
      statement,
      db.prepare("UPDATE debt_schedules SET amount = ? WHERE id = ? AND owner_id = ? AND kind = 'monthly'").bind(amount, original.schedule_id, owner),
      db.prepare('UPDATE debts SET amount = ? WHERE schedule_id = ? AND owner_id = ? AND due_on >= ? AND paid_on IS NULL AND cancelled = 0').bind(amount, original.schedule_id, owner, original.due_on)
    ]);
    return results[0].meta.changes ? json({ id: entryId, updatedFuture: true }) : json({ error: 'ไม่พบรายการที่สามารถแก้ไขได้' }, 409);
  }

  const result = await statement.run();
  return result.meta.changes ? json({ id: entryId }, creating ? 201 : 200)
    : json({ error: 'ไม่พบรายการที่สามารถแก้ไขได้' }, 409);
}

async function handleApi(request, url, env) {
  const owner = await authenticatedUser(request, env);
  if (!owner) return json({ error: 'เข้าสู่ระบบเพื่อเปิดสมุดการเงิน' }, 401);
  if (url.pathname === '/api/cards' || url.pathname.startsWith('/api/cards/') || url.pathname.startsWith('/api/debt-schedules/')) return handlePaymentSettings(request, url, env.DB, owner);

  if (url.pathname === '/api/budget') return handleBudget(request, url, env.DB, owner);

  if (url.pathname === '/api/pending' || url.pathname.startsWith('/api/pending/')) return handlePending(request, url, env.DB, owner);

  if (url.pathname === '/api/plans' || url.pathname.startsWith('/api/plans/')) return handlePlans(request, url, env.DB, owner);

  if (request.method === 'GET' && url.pathname === '/api/ledger') {
    const selected = url.searchParams.get('month');
    const due = url.searchParams.get('due');
    if (!validMonth(selected) || !validMonth(due)) return json({ error: 'เลือกเดือนให้ถูกต้อง' }, 400);
    return listLedger(env.DB, owner, selected, due, url.searchParams.get('budget') === '1');
  }

  if (url.pathname === '/api/home' || url.pathname.startsWith('/api/home/')) {
    if (request.method !== 'GET') {
      const rejected = rejectWrite(request, url);
      if (rejected) return rejected;
    }
    return handleHousehold(request, url, env.DB, owner);
  }

  const match = url.pathname.match(/^\/api\/(transactions|debts)(?:\/([0-9a-f-]{36})(\/payment)?)?$/);
  if (!match || (match[3] && match[1] !== 'debts')) return json({ error: 'ไม่พบหน้าที่ระบุ' }, 404);

  const rejected = rejectWrite(request, url);
  if (rejected) return rejected;
  return mutateEntry(request, env.DB, owner, match[1], match[2], Boolean(match[3]));
}

function rejectWrite(request, url) {
  if (request.headers.get('Origin') !== url.origin) {
    return json({ error: 'ไม่สามารถส่งคำขอจากหน้านี้ได้' }, 403);
  }
  if (request.method !== 'DELETE' && !request.headers.get('Content-Type')?.startsWith('application/json')) {
    return json({ error: 'รูปแบบข้อมูลไม่ถูกต้อง' }, 415);
  }
  return null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/app-version' && request.method === 'GET') {
      return json({ version: assets.release });
    }
    if (url.pathname === '/api/auth-config' && request.method === 'GET') {
      return json({ provider: env.AUTH_PROVIDER === 'sites' ? 'sites' : 'neon', baseUrl: env.NEON_AUTH_BASE_URL || null });
    }
    if (url.pathname.startsWith('/api/')) {
      try {
        if (env.DATABASE_URL) env = { ...env, DB: createPostgresDb(env.DATABASE_URL) };
        return await handleApi(request, url, env);
      } catch (error) {
        if (error instanceof SyntaxError) return json({ error: 'รูปแบบข้อมูลไม่ถูกต้อง' }, 400);
        if (error?.code === '23505') return json({ error: 'มีรายการนี้อยู่แล้ว กรุณาโหลดข้อมูลล่าสุด' }, 409);
        console.error('Ledger operation failed', error?.code || 'database_error');
        return json({ error: 'ไม่สามารถเชื่อมต่อข้อมูลการเงินได้ กรุณาดำเนินการอีกครั้ง' }, 500);
      }
    }

    const routes = {
      '/': ['index.html', 'text/html; charset=UTF-8'],
      '/styles.css': ['styles.css', 'text/css; charset=UTF-8'],
      '/app.js': ['app.js', 'text/javascript; charset=UTF-8'],
      '/household.js': ['household.js', 'text/javascript; charset=UTF-8'],
      '/budget-ui.js': ['budget-ui.js', 'text/javascript; charset=UTF-8'],
      '/pending.js': ['pending.js', 'text/javascript; charset=UTF-8'],
      '/plans.js': ['plans.js', 'text/javascript; charset=UTF-8'],
      '/bootstrap.js': ['bootstrap.js', 'text/javascript; charset=UTF-8'],
      '/debt-settings.js': ['debt-settings.js', 'text/javascript; charset=UTF-8']
    };
    const route = routes[url.pathname];
    if (!route) return new Response('Not found', { status: 404 });
    return new Response(assets[route[0]], {
      headers: { ...pageHeaders,
        'Content-Security-Policy': pageHeaders['Content-Security-Policy'].replace("connect-src 'self'", "connect-src 'self'" + (env.NEON_AUTH_BASE_URL ? ' ' + new URL(env.NEON_AUTH_BASE_URL).origin : '')),
        'Content-Type': route[1], 'Cache-Control': 'no-cache' }
    });
  }
};
