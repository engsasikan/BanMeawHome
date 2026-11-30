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
const owner = 'household-test-' + crypto.randomUUID();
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
const member = owner + '-member';
const second = owner + '-second';
try {
  await call('/api/home', 'POST', { name: 'Household', alias: 'Owner' }, 201);
  const invite = await call('/api/home/invite', 'POST', {}, 201);
  await call('/api/home/join', 'POST', { alias: 'Member', code: invite.code }, 201, member);
  await call('/api/home/join', 'POST', { alias: 'Second', code: invite.code }, 201, second);
  let home = await call('/api/home');
  assert.equal(home.home.members.length, 3);
  assert.equal(home.home.members.filter(m => m.isOwner).length, 1);
  assert.equal(home.home.members.find(m => m.isOwner).id, owner);
  await call('/api/home', 'PUT', { name: 'Updated household' });
  assert.equal((await call('/api/home', 'GET', undefined, 200, member)).home.name, 'Updated household');
  await call('/api/home', 'PUT', { name: 'Forbidden' }, 403, member);
  await call('/api/home', 'PUT', { name: '' }, 400);
  await call('/api/home/members/' + encodeURIComponent(member), 'PUT', { name: 'My name' }, 200, member);
  await call('/api/home/members/' + encodeURIComponent(second), 'PUT', { name: 'Forbidden' }, 403, member);
  await call('/api/home/members/' + encodeURIComponent(owner), 'PUT', { name: 'Owner updated' });
  await call('/api/home/members/' + encodeURIComponent(second), 'PUT', { name: 'Second updated' });
  await call('/api/home/members/' + encodeURIComponent(second), 'PUT', { name: 'x'.repeat(41) }, 400);
  await call('/api/home/members/' + encodeURIComponent(stranger), 'PUT', { name: 'Other home' }, 404);
  home = await call('/api/home', 'GET', undefined, 200, second);
  assert.equal(home.home.myName, 'Second updated');
  assert.equal(home.home.members.find(m => m.id === member).name, 'My name');
  assert.equal(home.home.members.find(m => m.isOwner).name, 'Owner updated');
  await call('/api/home/invite', 'POST', {}, 403, member);
  await call('/api/home/stock', 'POST', { title: 'Rice', quantity: 2000, unit: 'kg', lowAt: 1000, barcode: '123456' }, 201);
  let stock = (await call('/api/home', 'GET', undefined, 200, member)).stock[0];
  const route = '/api/home/stock/' + stock.id;
  await call(route + '/adjust', 'POST', { delta: -250 }, 200, member);
  assert.equal((await call('/api/home')).stock[0].quantity, 1750);
  await call(route + '/adjust', 'POST', { delta: 3250 }, 200, second);
  assert.equal((await call('/api/home')).stock[0].quantity, 5000);
  if (connection) await Promise.all([call(route + '/adjust', 'POST', { delta: -3000 }, [200, 409], member), call(route + '/adjust', 'POST', { delta: -3000 }, [200, 409], second)]);
  else { await call(route + '/adjust', 'POST', { delta: -3000 }); await call(route + '/adjust', 'POST', { delta: -3000 }, 409); }
  stock = (await call('/api/home')).stock[0];
  assert.equal(stock.quantity, 2000, 'concurrent use must not overdraw inventory');
  await call(route + '/adjust', 'POST', { delta: 0 }, 400);
  await call(route + '/adjust', 'POST', { delta: 0.5 }, 400);
  await call(route + '/adjust', 'POST', { delta: 999999001 }, 400);
  await call(route + '/adjust', 'POST', { delta: 999999000 }, 409);
  await call(route + '/adjust', 'POST', { delta: -2001 }, 409);
  await call(route, 'PUT', { title: 'Rice', quantity: 7000, unit: 'kg', lowAt: 1000, barcode: '123456', revision: 0 }, 409);
  await call(route + '/adjust', 'POST', { delta: 1000 }, 403, stranger);
  await call('/api/home', 'POST', { name: 'Other home', alias: 'Other' }, 201, stranger);
  await call(route + '/adjust', 'POST', { delta: 1000 }, 409, stranger);
  assert.equal((await call('/api/home')).stock[0].quantity, 2000);
  assert.equal((await call('/api/home', 'GET', undefined, 200, stranger)).stock.length, 0);
  await call('/api/home/members/' + encodeURIComponent(owner), 'PUT', { name: 'Forged' }, 404, stranger);
  console.log('PASS: three-member roles, owner-only home rename, self/owner alias permissions, invite permissions, variable decimal stock changes, concurrent overdraw protection, bounds and stale update protection, cross-home isolation.');
} catch (error) { console.error(error.stack); process.exitCode = 1; }
