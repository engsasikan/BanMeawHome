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
const owner = 'pending-test-' + crypto.randomUUID();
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
const read = month => call('/api/pending?month=' + month);
const ledger = () => call('/api/ledger?month=' + date.slice(0, 7) + '&due=' + date.slice(0, 7));
const plan = { title: 'Electricity', amount: 125000, category: 'ที่พักและบิล', month: '2026-12', date: '2026-12-31', note: '', repeat: 'once' };
try {
  const once = await call('/api/pending', 'POST', plan, 201);
  assert.equal((await ledger()).transactions.length, 0, 'plans must not count as spending');
  await call('/api/pending/' + once.id + '/payment', 'PUT', { date, amount: 118000, paymentMethod: 'transfer' });
  let transactions = (await ledger()).transactions;
  assert.equal(transactions.length, 1); assert.equal(transactions[0].amount, 118000); assert.equal(Number(transactions[0].linked), 2);
  assert.equal(transactions[0].paymentMethod, 'transfer'); assert.equal(transactions[0].category, plan.category);
  await call('/api/pending/' + once.id + '/payment', 'PUT', { date, amount: 118000, paymentMethod: 'transfer' }, 409);
  assert.equal((await ledger()).transactions.length, 1);
  await call('/api/pending/' + once.id, 'PUT', { ...plan, scope: 'single' }, 409);
  await call('/api/pending/' + once.id + '/payment', 'DELETE');
  assert.equal((await ledger()).transactions.length, 0);
  await call('/api/pending/' + once.id + '/payment', 'PUT', { date: '2099-12-31', amount: 10, paymentMethod: 'cash' }, 400);
  await call('/api/pending/' + once.id + '/payment', 'PUT', { date, amount: 0, paymentMethod: 'cash' }, 400);
  await call('/api/pending/' + once.id + '/payment', 'PUT', { date, amount: 100, paymentMethod: 'card' }, 400);
  await call('/api/pending/' + once.id, 'DELETE');
  assert.equal((await read('2026-12')).entries.length, 0);

  const schedule = await call('/api/pending', 'POST', { ...plan, title: 'Rent', repeat: 'monthly' }, 201);
  const dec = (await read('2026-12')).entries[0];
  const feb = (await read('2027-02')).entries[0];
  assert.equal(feb.date, '2027-02-28');
  if (connection) await Promise.all([read('2027-02'), read('2027-02')]);
  else { await read('2027-02'); await read('2027-02'); }
  assert.equal((await read('2027-02')).entries.length, 1, 'monthly materialization must be idempotent');
  const jan = (await read('2027-01')).entries[0];
  await call('/api/pending/' + feb.id + '/payment', 'PUT', { date, amount: 120000, paymentMethod: 'qr' });
  await call('/api/pending/' + jan.id, 'PUT', { ...plan, title: 'Revised rent', amount: 200000, month: '2027-01', date: '2027-01-30', scope: 'future' });
  assert.equal((await read('2026-12')).entries[0].amount, 125000, 'old months retain their budget');
  assert.equal((await read('2027-01')).entries[0].amount, 200000);
  assert.equal((await read('2027-02')).entries[0].amount, 125000, 'paid budget must remain unchanged');
  assert.equal((await read('2027-02')).entries[0].actualAmount, 120000);
  let april = (await read('2027-04')).entries[0];
  assert.equal(april.amount, 200000); assert.equal(april.date, '2027-04-30');
  await call('/api/pending/' + april.id, 'PUT', { ...plan, amount: 210000, month: '2027-04', date: null, scope: 'single' });
  april = (await read('2027-04')).entries[0];
  assert.equal(april.date, null); assert.equal(april.amount, 210000);
  assert.equal((await read('2027-05')).entries[0].amount, 200000);
  await call('/api/pending/' + april.id, 'DELETE');
  assert.equal((await read('2027-04')).entries.length, 0, 'deleted monthly entry must not regenerate');
  const march = (await read('2027-03')).entries[0];
  await call('/api/pending/' + march.id, 'PUT', { ...plan, title: 'Latest rent', amount: 300000, month: '2027-03', date: null, scope: 'future' });
  assert.equal((await read('2027-03')).entries[0].date, null);
  assert.equal((await read('2027-05')).entries[0].amount, 300000);
  assert.equal((await read('2027-05')).entries[0].date, null);
  assert.equal((await read('2027-01')).entries[0].amount, 200000);
  await call('/api/pending/' + jan.id, 'PUT', { ...plan, month: '2027-01', date: '2027-01-21', scope: 'single' }, 409, stranger);
  assert.equal((await call('/api/pending?month=2027-01', 'GET', undefined, 200, stranger)).entries.length, 0);
  await call('/api/pending/' + jan.id + '/payment', 'PUT', { date, amount: 10, paymentMethod: 'cash' }, 409, stranger);
  await call('/api/pending/' + schedule.id + '/stop', 'POST', { month: '2027-01' }, 409, stranger);
  await call('/api/pending/' + schedule.id + '/stop', 'POST', { month: '2027-01' });
  assert.equal((await read('2027-03')).entries.length, 0);
  assert.equal((await read('2027-06')).entries.length, 0);
  assert.equal((await read('2027-02')).entries[0].paidOn, date, 'stopping must retain paid future entries');
  assert.equal((await read('2027-01')).entries.length, 1);

  const monthOnly = await call('/api/pending', 'POST', { ...plan, month: '2026-10', date: null, repeat: 'monthly', title: 'Month only' }, 201);
  let old = await read('2026-10');
  assert.equal(old.entries[0].date, null);
  assert.ok((await read('2026-12')).overdue.some(e => e.scheduleId === monthOnly.id && e.month === '2026-10'));
  assert.equal((await read('2026-09')).entries.length, 0, 'no recurrence before start');
  await call('/api/pending', 'POST', { ...plan, date: '2027-01-01' }, 400);
  await call('/api/pending', 'POST', { ...plan, month: '2100-01', date: null }, 400);
  await call('/api/pending', 'POST', plan, 403, owner, 'https://stranger.local');
  await call('/api/pending?month=invalid', 'GET', undefined, 400);
  const dueToday = await call('/api/pending', 'POST', { ...plan, title: 'Due today', month: date.slice(0, 7), date }, 201);
  assert.ok((await read('2027-12')).dueToday.some(e => e.id === dueToday.id), 'today filter must work when viewing another month');
  console.log('PASS: budgets excluded from spending; actual amount/method/date included once; undo; monthly dates and null dates; versioned future edits; paid/history preserved; cancellation/stop; owner isolation; validation/CSRF.');
} catch (error) { console.error(error.stack); process.exitCode = 1; }
