function validBudgetMonth(value) {
  return typeof value === 'string' && /^20\d{2}-(0[1-9]|1[0-2])$/.test(value);
}

async function activeBudgetMonth(db, owner) {
  const { results } = await db.prepare("SELECT COALESCE(budget_month, SUBSTR(occurred_on, 1, 7)) AS month FROM transactions WHERE owner_id = ? AND kind = 'income' AND occurred_on <= ? ORDER BY occurred_on DESC, CASE WHEN category = 'เงินเดือน' THEN 0 ELSE 1 END, budget_month DESC, created_at DESC, id DESC LIMIT 1").bind(owner, today()).all();
  return results[0]?.month || today().slice(0, 7);
}

async function readBudget(db, owner, month, materialize = true) {
  if (materialize) await materializeMonthly(db, owner, [month]);
  await materializePlanned(db, owner, month);
  const [opening, incomes, spending, debts, planned] = await db.batch([
    db.prepare('SELECT opening_amount AS amount, food_allowance AS foodAllowance FROM monthly_budgets WHERE owner_id = ? AND month = ?').bind(owner, month),
    db.prepare(`SELECT id, kind, title, amount, category, occurred_on AS date, note, 0 AS linked,
      NULL AS dueDate, NULL AS card, payment_method AS paymentMethod, NULL AS purchasedOn,
      COALESCE(budget_month, SUBSTR(occurred_on, 1, 7)) AS budgetMonth
      FROM transactions WHERE owner_id = ? AND kind = 'income' AND COALESCE(budget_month, SUBSTR(occurred_on, 1, 7)) = ? ORDER BY occurred_on DESC, id`).bind(owner, month),
    db.prepare(`SELECT id, kind, title, amount, category, occurred_on AS date, note, 0 AS linked,
        NULL AS dueDate, NULL AS card, payment_method AS paymentMethod, NULL AS purchasedOn,
        COALESCE(budget_month, SUBSTR(occurred_on, 1, 7)) AS budgetMonth
      FROM transactions WHERE owner_id = ? AND kind = 'expense' AND COALESCE(budget_month, SUBSTR(occurred_on, 1, 7)) = ?
      UNION ALL
      SELECT id, 'expense', title, amount, CASE WHEN purchased_on IS NOT NULL THEN category ELSE 'ชำระหนี้' END, paid_on, note, 1, due_on, card_label, CASE WHEN card_label <> '' THEN 'card' ELSE NULL END, purchased_on, COALESCE(paid_budget_month, SUBSTR(due_on, 1, 7))
        FROM debts WHERE owner_id = ? AND COALESCE(paid_budget_month, SUBSTR(due_on, 1, 7)) = ? AND paid_on IS NOT NULL AND cancelled = 0
      UNION ALL
      SELECT id, 'expense', title, actual_amount, category, paid_on, note, 2, COALESCE(due_on, planned_month || '-01'), NULL, payment_method, NULL, COALESCE(paid_budget_month, planned_month)
        FROM planned_payments WHERE owner_id = ? AND COALESCE(paid_budget_month, planned_month) = ? AND paid_on IS NOT NULL AND cancelled = 0
      ORDER BY date DESC, title ASC`).bind(owner, month, owner, month, owner, month),
    db.prepare('SELECT id, title, amount FROM debts WHERE owner_id = ? AND due_on >= ? AND due_on < ? AND paid_on IS NULL AND cancelled = 0').bind(owner, month + '-01', nextMonth(month) + '-01'),
    db.prepare('SELECT id, title, amount FROM planned_payments WHERE owner_id = ? AND planned_month = ? AND paid_on IS NULL AND cancelled = 0').bind(owner, month)
  ]);
  const sum = rows => rows.reduce((total, row) => total + Number(row.amount), 0);
  const openingAmount = Number(opening.results[0]?.amount || 0);
  const incomeAmount = sum(incomes.results);
  const spentAmount = sum(spending.results);
  const debtReserved = sum(debts.results);
  const plannedReserved = sum(planned.results);
  const foodAllowance = Number(opening.results[0]?.foodAllowance || 0);
  const foodSpent = sum(spending.results.filter(row => row.category === 'อาหารและเครื่องดื่ม'));
  const foodRemaining = Math.max(foodAllowance - foodSpent, 0);
  const available = openingAmount + incomeAmount - spentAmount - debtReserved - plannedReserved;
  return { month, openingAmount, incomeAmount, spentAmount, debtReserved, plannedReserved,
    available, cashRemaining: openingAmount + incomeAmount - spentAmount,
    foodAllowance, foodSpent, foodRemaining, freeAvailable: available - foodRemaining,
    incomes: incomes.results, spending: spending.results, debtCount: debts.results.length, plannedCount: planned.results.length };
}

async function handleBudget(request, url, db, owner) {
  if (request.method === 'GET') {
    const month = url.searchParams.get('month');
    if (!validBudgetMonth(month)) return json({ error: 'กรุณาระบุเดือนงบประมาณให้ถูกต้อง' }, 400);
    return json(await readBudget(db, owner, month));
  }
  const rejected = rejectWrite(request, url);
  if (rejected) return rejected;
  if (request.method !== 'PUT') return json({ error: 'ระบบไม่รองรับการดำเนินการนี้' }, 405);
  const body = await request.json();
  if (body && Object.hasOwn(body, 'foodAllowance')) {
    if (!validBudgetMonth(body.month) || !Number.isSafeInteger(body.foodAllowance) || body.foodAllowance < 0 || body.foodAllowance > maxAmount) return json({ error: 'กรุณาระบุเดือนและงบอาหารตั้งแต่ 0 บาทให้ถูกต้อง' }, 400);
    await db.prepare(`INSERT INTO monthly_budgets(owner_id, month, food_allowance) VALUES (?, ?, ?)
      ON CONFLICT(owner_id, month) DO UPDATE SET food_allowance = excluded.food_allowance`).bind(owner, body.month, body.foodAllowance).run();
    return json({ updated: true });
  }
  if (!validBudgetMonth(body?.month) || !Number.isSafeInteger(body?.openingAmount) || body.openingAmount < 0 || body.openingAmount > maxAmount) return json({ error: 'กรุณาระบุเดือนและยอดเงินยกมาตั้งแต่ 0 บาทให้ถูกต้อง' }, 400);
  await db.prepare(`INSERT INTO monthly_budgets(owner_id, month, opening_amount) VALUES (?, ?, ?)
    ON CONFLICT(owner_id, month) DO UPDATE SET opening_amount = excluded.opening_amount`).bind(owner, body.month, body.openingAmount).run();
  return json({ updated: true });
}
