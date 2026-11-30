import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import worker from '../dist/server/index.js';

let connection;
if (process.argv.includes('--postgres')) {
  connection = await new Promise(resolve => {
    let value = '';
    if (process.stdin.isTTY) process.stdin.setRawMode(true);
    console.log('Ready for database URL JSON on stdin (input is hidden).');
    process.stdin.setEncoding('utf8');
    const receive = chunk => {
      value += chunk;
      if (/[\r\n]/.test(value)) { process.stdin.off('data', receive); if (process.stdin.isTTY) process.stdin.setRawMode(false); process.stdin.pause(); resolve(JSON.parse(value).url); }
    };
    process.stdin.on('data', receive);
  });
}
const sqlite = connection ? null : new DatabaseSync(':memory:');
if (sqlite) {
  for (const file of (await readdir(new URL('../drizzle/', import.meta.url))).filter(f => f.endsWith('.sql')).sort()) sqlite.exec(await readFile(new URL('../drizzle/' + file, import.meta.url), 'utf8'));
}
const DB = sqlite ? {
  prepare(source) { return { bind(...args) { const statement = sqlite.prepare(source); return {
    async all() { return statement.columns().length ? { results: statement.all(...args) } : { results: [], meta: { changes: Number(statement.run(...args).changes) } }; },
    async run() { return { meta: { changes: Number(statement.run(...args).changes) } }; }
  }; } }; },
  async batch(statements) {
    sqlite.exec('BEGIN');
    try { const result = []; for (const statement of statements) result.push(await statement.all()); sqlite.exec('COMMIT'); return result; }
    catch (error) { sqlite.exec('ROLLBACK'); throw error; }
  }
} : undefined;
const owner = 'budget-test-' + crypto.randomUUID();
const stranger = owner + '-stranger';
const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bangkok' }).format(new Date());
async function call(path, method = 'GET', body, status = 200, user = owner, origin = 'https://test.local') {
  const result = await worker.fetch(new Request('https://test.local' + path, {
    method, headers: { Origin: origin, 'Content-Type': 'application/json', 'oai-authenticated-user-id': user }, body: body === undefined ? undefined : JSON.stringify(body)
  }), { DB, DATABASE_URL: connection, AUTH_PROVIDER: 'sites' });
  const response = await result.json();
  assert.equal(result.status, status, path + ': ' + JSON.stringify(response));
  return response;
}
const budget = month => call('/api/budget?month=' + month);
const ledger = month => call('/api/ledger?month=' + month + '&due=' + month + '&budget=1');
const salary = { kind: 'income', title: 'Salary received November', amount: 3000000, category: 'เงินเดือน', date, note: '', budgetMonth: '2026-12' };
try {
  const income = await call('/api/transactions', 'POST', salary, 201);
  assert.equal((await budget('2026-12')).incomeAmount, 3000000);
  assert.equal((await budget('2026-11')).incomeAmount, 0);
  let cash = await ledger(date.slice(0, 7));
  assert.equal(cash.transactions.find(t => t.id === income.id).date, date);
  assert.equal(cash.transactions.find(t => t.id === income.id).budgetMonth, '2026-12');
  assert.equal((await ledger('2026-12')).transactions.length, 0, 'actual cash report must retain November receipt date');
  const oldClient = { ...salary, title: 'Edited by old client' }; delete oldClient.budgetMonth;
  await call('/api/transactions/' + income.id, 'PUT', oldClient);
  assert.equal((await budget('2026-12')).incomeAmount, 3000000, 'omitted budget field preserves assignment');
  await call('/api/budget', 'PUT', { month: '2026-12', openingAmount: 200000 });
  const debt = await call('/api/debts', 'POST', { title: 'Loan', amount: 500000, category: 'สินเชื่อ', date: '2026-12-21', note: '' }, 201);
  const planned = await call('/api/pending', 'POST', { title: 'Electricity', amount: 125000, category: 'ที่พักและบิล', month: '2026-12', date: '2026-12-15', note: '', repeat: 'once' }, 201);
  let b = await budget('2026-12');
  assert.equal(b.available, 2575000); assert.equal(b.spentAmount, 0); assert.equal(b.debtReserved, 500000); assert.equal(b.plannedReserved, 125000);
  await call('/api/pending/' + planned.id + '/payment', 'PUT', { date, amount: 118000, paymentMethod: 'transfer' });
  b = await budget('2026-12'); assert.equal(b.available, 2582000); assert.equal(b.plannedReserved, 0); assert.equal(b.spentAmount, 118000);
  await call('/api/debts/' + debt.id + '/payment', 'PUT', { date });
  b = await budget('2026-12'); assert.equal(b.available, 2582000); assert.equal(b.debtReserved, 0); assert.equal(b.spentAmount, 618000);
  assert.equal(b.spending.length, 2); assert.ok(b.spending.every(e => e.date === date && e.budgetMonth === '2026-12'));
  assert.equal((await budget('2026-11')).spentAmount, 0, 'prepaid bills belong to their due month in budget view');
  cash = await ledger(date.slice(0, 7)); assert.equal(cash.transactions.filter(t => t.kind === 'expense').reduce((s,t)=>s+t.amount,0),618000);
  await call('/api/pending/' + planned.id + '/payment', 'DELETE');
  await call('/api/debts/' + debt.id + '/payment', 'DELETE');
  b = await budget('2026-12'); assert.equal(b.available,2575000); assert.equal(b.spentAmount,0);
  await call('/api/transactions/' + income.id, 'PUT', { ...salary, budgetMonth: '2027-01' });
  assert.equal((await budget('2026-12')).incomeAmount,0); assert.equal((await budget('2027-01')).incomeAmount,3000000);
  await call('/api/transactions/' + income.id, 'PUT', salary);
  await call('/api/transactions', 'POST', { kind:'expense', title:'December budget paid now', amount:10000, category:'อาหารและเครื่องดื่ม', date, note:'', paymentMethod:'cash', budgetMonth:'2026-12' },201);
  assert.equal((await budget('2026-12')).spentAmount,10000);
  await call('/api/transactions', 'POST', { kind:'income',title:'Legacy',amount:10000,category:'อื่น ๆ',date,note:'' },201);
  assert.equal((await budget(date.slice(0,7))).incomeAmount,10000, 'legacy records default to actual month');
  const other = await call('/api/budget?month=2026-12','GET',undefined,200,stranger);assert.equal(other.incomeAmount,0);assert.equal(other.openingAmount,0);assert.equal(other.available,0);
  await call('/api/budget','PUT',{month:'2026-12',openingAmount:90000},200,stranger);
  assert.equal((await budget('2026-12')).openingAmount,200000);
  await call('/api/budget','PUT',{month:'2026-12',openingAmount:0});assert.equal((await budget('2026-12')).openingAmount,0);
  await call('/api/transactions','POST',{...salary,budgetMonth:'2026-13'},400);
  await call('/api/budget','PUT',{month:'2026-12',openingAmount:-1},400);
  await call('/api/budget','PUT',{month:'2026-12',openingAmount:0.1},400);
  await call('/api/budget?month=2100-01','GET',undefined,400);
  const recurring = await call('/api/pending','POST',{title:'Monthly plan',amount:39900,category:'ของใช้',month:'2027-02',date:null,note:'',repeat:'monthly'},201);
  assert.equal((await budget('2027-03')).plannedReserved,39900, 'budget creates viewed monthly plans without visiting pending page');
  await call('/api/pending/'+recurring.id+'/stop','POST',{month:'2027-02'});
  assert.equal((await budget('2027-03')).plannedReserved,0);
  assert.ok((await ledger('2026-12')).budget);
  assert.equal((await ledger(date.slice(0, 7))).activeBudgetMonth, '2026-12', 'salary allocation wins over same-day miscellaneous income');
  await call('/api/budget','PUT',{month:'2026-12',foodAllowance:300000});
  b = await budget('2026-12');
  assert.equal(b.foodAllowance,300000); assert.equal(b.foodSpent,10000); assert.equal(b.foodRemaining,290000);
  const freeBeforeFood = b.freeAvailable, afterBillsBeforeFood = b.available;
  const meal = await call('/api/transactions','POST',{kind:'expense',title:'Meal',amount:5000,category:'อาหารและเครื่องดื่ม',date,note:'',paymentMethod:'qr',budgetMonth:'2026-12'},201);
  b = await budget('2026-12');
  assert.equal(b.foodRemaining,285000);assert.equal(b.available,afterBillsBeforeFood-5000);assert.equal(b.freeAvailable,freeBeforeFood,'food spending uses the envelope instead of double-reserving it');
  await call('/api/budget','PUT',{month:'2026-12',openingAmount:10000});
  assert.equal((await budget('2026-12')).foodAllowance,300000,'opening edits preserve food allowance');
  await call('/api/budget','PUT',{month:'2026-12',foodAllowance:1000});
  b = await budget('2026-12');assert.equal(b.foodRemaining,0);assert.equal(b.freeAvailable,b.available);assert.equal(b.openingAmount,10000);
  await call('/api/budget','PUT',{month:'2026-12',foodAllowance:300000});
  await call('/api/transactions/'+meal.id,'DELETE');
  assert.equal((await budget('2026-12')).foodRemaining,290000,'removing a meal restores envelope availability');
  await call('/api/budget','PUT',{month:'2026-12',foodAllowance:-1},400);
  assert.equal((await call('/api/budget?month=2026-12','GET',undefined,200,stranger)).foodAllowance,0);
  await call('/api/debts/'+debt.id+'/payment','PUT',{date,budgetMonth:'2027-01'});
  assert.equal((await budget('2027-01')).spentAmount,500000,'payment can use a different funding month from its due date');
  assert.equal((await budget('2026-12')).debtReserved,0);
  assert.ok(!(await budget('2026-12')).spending.some(e=>e.id===debt.id));
  await call('/api/debts/'+debt.id+'/payment','DELETE');
  assert.equal((await budget('2027-01')).spentAmount,0);
  await call('/api/debts/'+debt.id+'/payment','PUT',{date,budgetMonth:'invalid'},400);
  await call('/api/pending/'+planned.id+'/payment','PUT',{date,amount:118000,paymentMethod:'qr',budgetMonth:'2027-01'});
  assert.equal((await budget('2027-01')).spentAmount,118000);
  await call('/api/pending/'+planned.id+'/payment','DELETE');
  assert.equal((await budget('2027-01')).spentAmount,0);
  await call('/api/pending/'+planned.id+'/payment','PUT',{date,amount:118000,paymentMethod:'qr',budgetMonth:'invalid'},400);

  const novOwner = owner + '-november';
  await call('/api/transactions','POST',{...salary,budgetMonth:'2026-11',amount:2576882},201,novOwner);
  const foodExpense = {kind:'expense',title:'Meal',amount:7500,category:'อาหารและเครื่องดื่ม',date,note:'',paymentMethod:'qr',budgetMonth:'2026-11',foodBudget:true};
  await call('/api/transactions','POST',foodExpense,201,novOwner);
  const excludedFood = await call('/api/transactions','POST',{...foodExpense,title:'Outside food allowance',amount:73500,foodBudget:false},201,novOwner);
  await call('/api/transactions','POST',{...foodExpense,title:'Other costs',amount:1487174,category:'อื่น ๆ',foodBudget:null},201,novOwner);
  await call('/api/debts','POST',{title:'Rent',amount:500000,category:'อื่น ๆ',date:'2026-12-01',note:''},201,novOwner);
  await call('/api/debts','POST',{title:'Other bill',amount:65500,category:'อื่น ๆ',date:'2026-12-21',note:''},201,novOwner);
  await call('/api/pending','POST',{title:'Trip',amount:90000,category:'อื่น ๆ',date:'2026-12-25',month:'2026-12',note:'',repeat:'once'},201,novOwner);
  await call('/api/budget','PUT',{month:'2026-11',foodAllowance:300000,foodMonth:'2026-12'},200,novOwner);
  await call('/api/budget','PUT',{month:'2026-11',billMonth:'2026-12'},200,novOwner);
  let november = await call('/api/budget?month=2026-11','GET',undefined,200,novOwner);
  assert.equal(november.month,'2026-11');assert.equal(november.foodMonth,'2026-12');assert.equal(november.billMonth,'2026-12');
  assert.equal(november.spentAmount,1568174);assert.equal(november.foodSpent,7500);assert.equal(november.available,353208);assert.equal(november.foodRemaining,292500);assert.equal(november.freeAvailable,60708);
  const novemberLedger = await call('/api/ledger?month=2026-11&due=2026-11&budget=1','GET',undefined,200,novOwner);
  assert.equal(novemberLedger.debts.length,2);assert.ok(novemberLedger.debts.every(d=>d.date.startsWith('2026-12')));
  const preserveFood = {...foodExpense,title:'Outside food allowance',amount:73500};delete preserveFood.foodBudget;
  await call('/api/transactions/'+excludedFood.id,'PUT',preserveFood,200,novOwner);
  assert.equal((await call('/api/budget?month=2026-11','GET',undefined,200,novOwner)).foodSpent,7500,'omitted food field preserves exclusion');
  await call('/api/transactions/'+excludedFood.id,'PUT',{...preserveFood,foodBudget:true},200,novOwner);
  november=await call('/api/budget?month=2026-11','GET',undefined,200,novOwner);assert.equal(november.foodSpent,81000);assert.equal(november.spentAmount,1568174);
  await call('/api/transactions','POST',{...foodExpense,foodBudget:'false'},400,novOwner);
  await call('/api/budget','PUT',{month:'2026-11',foodAllowance:300000},200,novOwner);
  assert.equal((await call('/api/budget?month=2026-11','GET',undefined,200,novOwner)).foodMonth,'2026-12');
  await call('/api/budget','PUT',{month:'2026-11',billMonth:'2026-13'},400,novOwner);
  console.log('PASS: November funds/December food and bills, per-expense food exclusions, food envelope without duplicate deduction, explicit payment funding month, salary-based defaults, actual dates preserved, legacy fallback, opening funds, monthly plans, validation and owner isolation.');
} catch(error) { console.error(error.stack); process.exitCode=1; }
