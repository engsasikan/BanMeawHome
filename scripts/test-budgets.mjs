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
  console.log('PASS: cross-month allocation with actual dates preserved, legacy fallback, opening funds, prepaid debt and planned settlement counted once, undo, edits, monthly plans, validation and owner isolation.');
} catch(error) { console.error(error.stack); process.exitCode=1; }
