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

const read=(user,month,due=month)=>call(user,'/api/ledger?month='+month+'&due='+due);
const expense={kind:'expense',title:'Card purchase',amount:27900,category:'เดินทาง',date,note:''};
const [year,month]=date.slice(0,7).split('-').map(Number);
const dueMonth=new Date(Date.UTC(year,month,1)).toISOString().slice(0,7);
try {
 await call(a,'/api/cards','POST',{name:'First Choice 4597',dueDay:21},201);
 const card=(await read(a,date.slice(0,7))).cards[0];
 const purchase=await call(a,'/api/transactions','POST',{...expense,paymentMethod:'card',cardId:card.id,dueMonth},201);
 assert.equal(purchase.debt,true);assert.equal(purchase.dueDate,dueMonth+'-21');
 let ledger=await read(a,date.slice(0,7),dueMonth);
 assert.equal(ledger.transactions.length,0);assert.equal(ledger.debts[0].date,dueMonth+'-21');assert.equal(ledger.debts[0].purchasedOn,date);assert.equal(ledger.debts[0].category,'เดินทาง');
 assert.equal((await read(b,date.slice(0,7),dueMonth)).debts.length,0);
 await call(b,'/api/transactions','POST',{...expense,paymentMethod:'card',cardId:card.id,dueMonth},400);
 await call(a,'/api/transactions','POST',{...expense,paymentMethod:'card',cardId:card.id,dueMonth:date.slice(0,7)},400);
 await call(a,'/api/transactions','POST',{...expense,paymentMethod:'invalid'},400);
 await call(a,'/api/debts/'+purchase.id+'/payment','PUT',{date});
 ledger=await read(a,date.slice(0,7),dueMonth);assert.equal(ledger.transactions.length,1);assert.equal(ledger.transactions[0].amount,27900);assert.equal(ledger.transactions[0].paymentMethod,'card');assert.equal(ledger.transactions[0].category,'เดินทาง');assert.equal(ledger.transactions[0].purchasedOn,date);
 await call(a,'/api/debts/'+purchase.id+'/payment','DELETE');
 assert.equal((await read(a,date.slice(0,7),dueMonth)).transactions.length,0);
 const cash=await call(a,'/api/transactions','POST',{...expense,title:'Cash',amount:10000,paymentMethod:'cash'},201);
 await call(a,'/api/transactions','POST',{...expense,title:'QR',amount:5000,paymentMethod:'qr'},201);
 ledger=await read(a,date.slice(0,7),dueMonth);assert.equal(ledger.transactions.length,2);assert.equal(ledger.transactions.reduce((n,t)=>n+t.amount,0),15000);assert.ok(ledger.transactions.some(t=>t.paymentMethod==='qr'));assert.ok(ledger.transactions.some(t=>t.paymentMethod==='cash'));
 await call(a,'/api/transactions/'+cash.id,'PUT',{...expense,paymentMethod:'card',cardId:card.id,dueMonth},400);
 const series=await call(a,'/api/transactions','POST',{...expense,title:'Installment purchase',paymentMethod:'card',cardId:card.id,dueMonth,scheduleType:'installment',installmentCount:3},201);
 assert.equal(series.debt,true);ledger=await read(a,date.slice(0,7),dueMonth);const installment=ledger.debts.find(d=>d.title==='Installment purchase');assert.equal(installment.installmentTotal,3);assert.equal(installment.purchasedOn,date);assert.equal(installment.date,dueMonth+'-21');
 assert.equal(ledger.transactions.length,2);
 console.log('PASS: cash and QR methods, independent purchase and due dates, canonical card day, owner permissions, early due rejection, no duplicate expenses, settlement and undo, installment purchase origin.');
} catch(error) {console.error(error.message);process.exitCode=1;}
