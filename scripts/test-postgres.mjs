import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const input = await new Promise(resolve => {
  let value = '';
  if (process.stdin.isTTY) process.stdin.setRawMode(true);
  console.log('Ready for database URL JSON on stdin (input is hidden).');
  process.stdin.setEncoding('utf8');
  const receive = chunk => {
    value += chunk;
    if (/[\r\n]/.test(value)) { process.stdin.off('data', receive); if (process.stdin.isTTY) process.stdin.setRawMode(false); process.stdin.pause(); resolve(JSON.parse(value)); }
  };
  process.stdin.on('data', receive);
});
const stamp = crypto.randomUUID().slice(0, 8);
const a = 'test-a-' + stamp, b = 'test-b-' + stamp, c = 'test-c-' + stamp, stranger = 'test-x-' + stamp;
const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bangkok' }).format(new Date());
async function call(user, path, method = 'GET', body, status = 200) {
  const response = await worker.fetch(new Request('https://test.banmeaw.local' + path, {
    method, headers: { 'oai-authenticated-user-id': user, Origin: 'https://test.banmeaw.local', 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  }), { DATABASE_URL: input.url, AUTH_PROVIDER: 'sites' });
  const result = await response.json();
  assert.equal(response.status, status, path + ': ' + JSON.stringify(result));
  return result;
}
try {
  await call(a, '/api/home', 'POST', { name: 'QA home', alias: 'A' }, 201);
  const invite = await call(a, '/api/home/invite', 'POST', {}, 201);
  await call(b, '/api/home/join', 'POST', { alias: 'B', code: invite.code }, 201);
  await call(c, '/api/home/join', 'POST', { alias: 'C', code: invite.code }, 201);
  const home = await call(c, '/api/home');
  assert.equal(home.home.members.length, 3);
  await call(b, '/api/home', 'POST', { name: 'Duplicate', alias: 'B' }, 409);
  const shares = [{ userId: a, amount: 334 }, { userId: b, amount: 333 }, { userId: c, amount: 333 }];
  const shared = await call(a, '/api/plans/shared', 'POST', { title: 'Shared bill', amount: 1000, date, note: '', card: 'KTC 1234', shares }, 201);
  await call(a, '/api/plans/shared', 'POST', { title: 'Invalid', amount: 1001, date, note: '', shares }, 400);
  await call(stranger, '/api/plans/shared/' + shared.id + '/shares/' + b, 'PUT', { date }, 403);
  await call(b, '/api/plans/shared/' + shared.id + '/shares/' + a, 'PUT', { date }, 409);
  await call(b, '/api/plans/shared/' + shared.id + '/shares/' + b, 'PUT', { date });
  let plans = await call(a, '/api/plans');
  assert.equal(plans.debts[0].card, 'KTC 1234');
  assert.equal(plans.debts[0].shares.find(s => s.userId === b).paidOn, date);
  assert.equal(plans.debts[0].shares.reduce((n, s) => n + s.amount, 0), 1000);
  await call(b, '/api/plans/shared/' + shared.id + '/shares/' + b, 'DELETE', {});
  await call(a, '/api/plans/receivables', 'POST', { person: 'Borrower', title: 'Loan', amount: 10000, date, note: '' }, 201);
  plans = await call(a, '/api/plans');
  const receivable = plans.receivables[0];
  assert.equal((await call(b, '/api/plans')).receivables.length, 0);
  await call(a, '/api/plans/receivables/' + receivable.id + '/payment', 'PUT', { date });
  await call(a, '/api/plans/receivables/' + receivable.id + '/payment', 'DELETE', {});
  await call(a, '/api/transactions', 'POST', { kind: 'income', title: 'Income', amount: 12345, category: 'Other', date, note: '' }, 201);
  const debt = await call(a, '/api/debts', 'POST', { title: 'Debt', amount: 1000, category: 'Other', date, note: '', card: 'KTC 1234' }, 201);
  await call(a, '/api/debts/' + debt.id, 'PUT', { title: 'Debt', amount: 1000, category: 'Other', date, note: '', card: 'SCB 5678' });
  await call(a, '/api/debts', 'POST', { title: 'Invalid card', amount: 1000, category: 'Other', date, note: '', card: 'X'.repeat(81) }, 400);
  await call(a, '/api/debts/' + debt.id + '/payment', 'PUT', { date });
  const ledger = await call(a, '/api/ledger?month=' + date.slice(0, 7) + '&due=' + date.slice(0, 7));
  assert.equal(ledger.transactions.length, 2);
  assert.equal(ledger.debts[0].paidOn, date);
  assert.equal(ledger.debts[0].card, 'SCB 5678');
  assert.equal(ledger.transactions.find(t => t.linked).card, 'SCB 5678');
  assert.equal(ledger.transactions.find(t => t.kind === 'income').amount, 12345);
  await call(a, '/api/home/stock', 'POST', { title: 'Cat food', quantity: 2000, unit: 'bag', lowAt: 1000, barcode: '' }, 201);
  const item = (await call(c, '/api/home')).stock[0];
  await call(c, '/api/home/stock/' + item.id + '/adjust', 'POST', { delta: -1000 });
  assert.equal((await call(b, '/api/home')).stock[0].quantity, 1000);
  await call(a, '/api/home/stock/' + item.id, 'PUT', { title: 'Cat food', quantity: 3000, unit: 'bag', lowAt: 1000, barcode: '', revision: 0 }, 409);
  assert.equal((await call(stranger, '/api/plans')).debts.length, 0);
  console.log('PASS: PostgreSQL ledger, paid debts, three-member invites, exact shares, permissions, receivables, stock, stale updates.');
} catch (error) { console.error(error.message); process.exitCode = 1; }
