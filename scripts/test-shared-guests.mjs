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
const owner = 'neon:' + crypto.randomUUID();
const stranger = owner + '-stranger';
const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bangkok' }).format(new Date());
async function call(path, method = 'GET', body, status = 200, user = owner, origin = 'https://test.local') {
  const result = await worker.fetch(new Request('https://test.local' + path, {
    method, headers: { Origin: origin, 'Content-Type': 'application/json', 'oai-authenticated-user-id': user }, body: body === undefined ? undefined : JSON.stringify(body)
  }), { DB, DATABASE_URL: connection, AUTH_PROVIDER: 'sites' });
  const response = await result.json();
  if (Array.isArray(status)) assert.ok(status.includes(result.status), path + ': ' + JSON.stringify(response));
  else assert.equal(result.status, status, path + ': ' + JSON.stringify(response));
  return response;
}

const member = 'neon:' + crypto.randomUUID();
try {
  await call('/api/home', 'POST', { name: 'Utility split test', alias: 'Owner' }, 201);
  const invite = await call('/api/home/invite', 'POST', {}, 201);
  await call('/api/home/join', 'POST', { alias: 'Member', code: invite.code }, 201, member);
  const bill = shares => ({ title: 'Water and electricity', amount: 90000, date, note: '', shares });
  const shares = [{ userId: owner, amount: 30000 }, { userId: member, amount: 30000 }, { userId: 'guest', name: 'Mother', amount: 30000 }];
  const created = await call('/api/plans/shared', 'POST', bill(shares), 201);
  const plans = await call('/api/plans');
  const debt = plans.debts.find(d => d.id === created.id);
  assert.equal(plans.home.members.length, 2);
  assert.equal(debt.shares.length, 3);
  assert.equal(debt.shares.reduce((n,s) => n+s.amount,0), 90000);
  const guest = debt.shares.find(s => s.isGuest);
  assert.ok(guest.userId.startsWith('guest:'));
  assert.equal(guest.name, 'Mother');
  const route = '/api/plans/shared/' + created.id + '/shares/';
  await call(route + encodeURIComponent(guest.userId), 'PUT', { date }, 409, member);
  await call(route + encodeURIComponent(guest.userId), 'PUT', { date });
  await call(route + encodeURIComponent(guest.userId), 'DELETE', {});
  await call(route + encodeURIComponent(member), 'PUT', { date }, 200, member);
  await call('/api/plans/shared', 'POST', bill([{ userId:owner, amount:45000 }, { userId:member, amount:45000 }]), 201);
  for (const invalid of [
    [{ userId:'guest', name:'Mother', amount:90000 }],
    [{ userId:owner, amount:30000 }, { userId:member, amount:30000 }, { userId:stranger, amount:30000 }],
    shares.map(s=>s.userId==='guest'? {...s,name:''}:s),
    shares.map(s=>s.userId==='guest'? {...s,userId:guest.userId}:s),
    [...shares, { userId:'guest', name:'Duplicate', amount:0 }],
    shares.map(s=>({...s,amount:1})),
    [null]
  ]) await call('/api/plans/shared', 'POST', bill(invalid), 400);
  await call('/api/home', 'POST', {name:'Other',alias:'Other'},201,stranger);
  assert.equal((await call('/api/plans','GET',undefined,200,stranger)).debts.length,0);
  await call(route + encodeURIComponent(guest.userId),'PUT',{date},409,stranger);
  console.log('PASS: household-only and +1 shares, totals, guest identity, encoded payment routes, settlement permissions, invalid participants and cross-house isolation.');
} catch(error) { console.error(error.stack); process.exitCode=1; }
