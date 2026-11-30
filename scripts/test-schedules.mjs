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

const monthOffset = (month, offset) => { const [y,m] = month.split('-').map(Number); return new Date(Date.UTC(y,m-1+offset,1)).toISOString().slice(0,7); };
const ledger = (user, month) => call(user, '/api/ledger?month='+month+'&due='+month);
const payload = {title:'Scheduled test', amount:10000, category:'บัตรเครดิต', note:'', date:'2028-01-15'};
try {
  await call(a, '/api/cards', 'POST', {name:'KTC 1234', dueDay:31}, 201);
  let data=await ledger(a,'2028-01');
  const card=data.cards[0]; assert.equal(card.dueDay,31);
  assert.equal((await ledger(b,'2028-01')).cards.length,0);
  await call(b,'/api/cards/'+card.id,'PUT',{name:'Unauthorized',dueDay:1},404);
  await call(a,'/api/cards','POST',{name:'Invalid',dueDay:32},400);
  await call(b,'/api/debts','POST',{...payload,cardId:card.id,scheduleType:'installment',installmentCount:3},400);
  await call(a,'/api/debts','POST',{...payload,cardId:card.id,scheduleType:'installment',installmentCount:1},400);
  await call(a,'/api/debts','POST',{...payload,cardId:card.id,scheduleType:'installment',installmentCount:121},400);
  await call(a,'/api/debts','POST',{...payload,date:'2099-12-01',cardId:card.id,scheduleType:'installment',installmentCount:3},400);
  const series=await call(a,'/api/debts','POST',{...payload,cardId:card.id,scheduleType:'installment',installmentCount:3},201);
  assert.equal(series.date,'2028-01-31');
  data=await ledger(a,'2028-01'); const jan=data.debts[0]; assert.equal(jan.installmentNo,1);assert.equal(jan.installmentTotal,3);
  assert.equal(jan.card,'KTC 1234');assert.equal(jan.amount,10000);
  assert.equal((await ledger(a,'2028-02')).debts[0].date,'2028-02-29');
  assert.equal((await ledger(a,'2028-03')).debts[0].date,'2028-03-31');
  assert.equal((await ledger(a,'2028-04')).debts.length,0);
  await call(a,'/api/cards/'+card.id,'PUT',{name:'Card updated',dueDay:20});
  assert.equal((await ledger(a,'2028-03')).debts[0].date,'2028-03-31');
  await call(a,'/api/debt-schedules/'+series.id+'/stop','POST',{},409);
  assert.equal((await ledger(a,'2028-03')).debts.length,1);
  const start=monthOffset(date.slice(0,7),1);
  const recurring=await call(a,'/api/debts','POST',{...payload,title:'Monthly test',date:start+'-01',cardId:card.id,scheduleType:'monthly'},201);
  assert.equal(recurring.date,start+'-20');
  const later=monthOffset(start,3);
  const concurrent=await Promise.all([ledger(a,later),ledger(a,later)]);
  assert.ok(concurrent.every(r=>r.debts.filter(d=>d.title==='Monthly test').length===1));
  const preview=concurrent[0].debts.find(d=>d.title==='Monthly test');
  await call(a,'/api/debts/'+preview.id,'DELETE');
  assert.equal((await ledger(a,later)).debts.filter(d=>d.title==='Monthly test').length,0);
  const first=(await ledger(a,start)).debts.find(d=>d.title==='Monthly test');
  await call(a,'/api/debts/'+first.id+'/payment','PUT',{date});
  await call(b,'/api/debt-schedules/'+recurring.id+'/stop','POST',{},409);
  await call(a,'/api/debt-schedules/'+recurring.id+'/stop','POST',{});
  assert.equal((await ledger(a,start)).debts.find(d=>d.id===first.id).paidOn,date);
  assert.equal((await ledger(a,monthOffset(start,6))).debts.filter(d=>d.title==='Monthly test').length,0);
  const past=monthOffset(date.slice(0,7),-2);
  await call(a,'/api/debts','POST',{...payload,title:'Backfill test',date:past+'-20',scheduleType:'monthly'},201);
  data=await ledger(a,date.slice(0,7));
  assert.equal(data.overdue.filter(d=>d.title==='Backfill test').length,3);
  assert.equal((await ledger(a,date.slice(0,7))).overdue.filter(d=>d.title==='Backfill test').length,3);
  console.log('PASS: card settings and ownership, 3 installments, leap February, preserved schedules after card edits, monthly creation, concurrent idempotency, cancelled payments, stop recurrence, paid history, overdue backfill, validation.');
} catch(error) {console.error(error.message);process.exitCode=1;}
