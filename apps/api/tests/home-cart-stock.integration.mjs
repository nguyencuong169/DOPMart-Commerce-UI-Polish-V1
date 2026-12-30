// HOME-01: disposable marked fixture only; real API, two independent requests.
import assert from 'node:assert/strict';
import { randomUUID, randomBytes, createHash } from 'node:crypto';
import pg from 'pg';

const database = new URL(process.env.DATABASE_URL);
assert.equal(process.env.DOP_GROUP_CART_FIXTURE, '1');
assert.equal(database.hostname, '127.0.0.1');
assert.match(database.pathname, /^\/dopmart_qa_/);
const base = new URL(process.env.DOP_GROUP_CART_API);
assert.equal(base.hostname, '127.0.0.1');
const db = new pg.Client({connectionString:database.href});
const product = 'sku-00355', box = 'unit-00355-box', pack = 'unit-00355-pack';
let token;
const path = '/commerce/cart/' + product;
async function api(path, method='GET', body) {
  const response = await fetch(base.href.replace(/\/$/, '') + path, {
    method, headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    body:body===undefined?undefined:JSON.stringify(body),
  });
  return {status:response.status,data:await response.json()};
}
async function ok(path,method,body) {
 const r=await api(path,method,body);assert.ok(r.status>=200&&r.status<300,JSON.stringify(r));return r.data;
}
const set = (unitId,quantity,expectedQuantity) => api(path,'PUT',{unitId,quantity,expectedQuantity});
function success(r){assert.ok(r.status>=200&&r.status<300,JSON.stringify(r));}
function conflict(r,code){assert.equal(r.status,409,JSON.stringify(r));if(code)assert.equal(r.data.code,code);}
await db.connect();
try {
 const {rows:[marker]}=await db.query("SELECT current_database() AS name, obj_description(to_regnamespace('public'),'pg_namespace') AS marker");
 assert.equal(marker.name,database.pathname.slice(1));
 assert.equal(marker.marker,'DOP Mart disposable demo database');
 const {rows:[seed]}=await db.query('SELECT id FROM "Customer" LIMIT 1');
 const probe=randomBytes(32).toString('base64url'),hash=createHash('sha256').update(probe).digest('hex');
 await db.query('INSERT INTO "CustomerSession"(hash,"customerId","expiresAt") VALUES($1,$2,$3)',[hash,seed.id,new Date(Date.now()+60000).toISOString()]);
 try{token=probe;assert.equal((await ok('/commerce/profile')).id,seed.id);}
 finally{token=undefined;await db.query('DELETE FROM "CustomerSession" WHERE hash=$1',[hash]);}
 const credentials={name:'HOME-01 QA',email:randomUUID()+'@example.test',password:'fixture-'+randomUUID()};
 await ok('/customer/register','POST',credentials);
 ({token}=await ok('/customer/login','POST',credentials));
 const customer=(await ok('/commerce/profile')).id;
 const {rows:[stock]}=await db.query('SELECT quantity,"reservedQuantity" FROM "Inventory" WHERE "productId"=$1',[product]);
 const stockAt=async()=>(await db.query('SELECT quantity,"reservedQuantity" FROM "Inventory" WHERE "productId"=$1',[product])).rows[0];
 const lines=async()=>(await db.query('SELECT "unitId",quantity FROM "CartItem" WHERE "customerId"=$1 AND "productId"=$2 ORDER BY "unitId"',[customer,product])).rows;
 const orders=async()=>(await db.query('SELECT count(*)::int AS count FROM "Order" WHERE "customerId"=$1',[customer])).rows[0].count;
 async function assertLines(expected){assert.deepEqual(await lines(),expected);}
 try {
  // Four base units available after reservations. A pack consumes all four.
  await db.query('UPDATE "Inventory" SET quantity=5,"reservedQuantity"=1 WHERE "productId"=$1',[product]);
  const inventory=await stockAt(),beforeOrders=await orders();
  success(await set(pack,1,0));
  conflict(await set(box,1,0),'INSUFFICIENT_STOCK');
  await assertLines([{unitId:pack,quantity:1}]);
  success(await set(pack,0,1));
  success(await set(box,1,0));
  conflict(await set(pack,1,0),'INSUFFICIENT_STOCK');
  success(await set(box,0,1));
  // Distinct rows, the same customer's serializable transactions: never both accepted.
  for(let i=0;i<3;i++){
   const results=await Promise.all([set(pack,1,0),set(box,1,0)]);
   assert.equal(results.filter(r=>r.status<300).length,1,JSON.stringify(results));
   assert.equal(results.filter(r=>r.status===409).length,1,JSON.stringify(results));
   const existing=await lines();assert.equal(existing.length,1);
   // Replay after lost response must reconcile rather than overwrite.
   conflict(await set(existing[0].unitId,existing[0].quantity,0),'CART_CHANGED');
   success(await set(existing[0].unitId,0,existing[0].quantity));
  }
  // Legacy empty alias still consumes physical units and is canonicalized only
  // when current optimistic write contract asks for normalization.
  success(await set('',1,undefined));
  conflict(await set(pack,1,0),'INSUFFICIENT_STOCK');
  success(await set(box,1,0));
  await assertLines([{unitId:box,quantity:2}]);
  // A group snapshot is a distinct draft — personal changes must not count it.
  const groupRequest={key:randomUUID(),name:'HOME-01 QA',durationMinutes:30};
  const room=await ok('/commerce/group-orders','POST',groupRequest);
  // H11-05: if the client cannot verify the 2xx response, replay its exact
  // intent. The returned invitation must be the original, not another room.
  const replay=await ok('/commerce/group-orders','POST',groupRequest);
  assert.equal(replay.id,room.id);assert.equal(replay.inviteCode,room.inviteCode);
  assert.equal((await db.query('SELECT count(*)::int AS count FROM "GroupOrder" WHERE "ownerId"=$1',[customer])).rows[0].count,1);
  await assertLines([{unitId:box,quantity:2}]);
  success(await set(box,4,2));
  assert.equal((await ok('/commerce/group-orders/'+room.id)).items.find(i=>i.productId===product).quantity,2);
  // Falling stock cannot trap an over-stock line; reduction and zero remain valid.
  await db.query('UPDATE "Inventory" SET quantity=2 WHERE "productId"=$1',[product]);
  success(await set(box,3,4));
  conflict(await set(box,4,3),'INSUFFICIENT_STOCK');
  success(await set(box,0,3));
  await assertLines([]);
  assert.equal(await orders(),beforeOrders);
  assert.deepEqual(await stockAt(),{quantity:2,reservedQuantity:inventory.reservedQuantity});
  // Alias normalization retains the existing combined 99-per-unit limit.
  await db.query('UPDATE "Inventory" SET quantity=201 WHERE "productId"=$1',[product]);
  success(await set('',98,undefined));
  conflict(await set(box,2,0),'INSUFFICIENT_STOCK');
  success(await set(box,1,0));
  await assertLines([{unitId:box,quantity:99}]);
  success(await set(box,0,99));
  assert.equal(await orders(),beforeOrders);
  console.log('HOME-01 cart stock: sequential aggregate, concurrent units, aliases, expectedQuantity/replay, group isolation, same-key room replay, decrease/zero and no order or reservation writes passed.');
 } finally {await db.query('UPDATE "Inventory" SET quantity=$2,"reservedQuantity"=$3 WHERE "productId"=$1',[product,stock.quantity,stock.reservedQuantity]);}
} finally {await db.end();}
