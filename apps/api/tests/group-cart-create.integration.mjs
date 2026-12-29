// Run only against a disposable, freshly seeded local database and its API.
import assert from 'node:assert/strict';
import { randomUUID, randomBytes, createHash } from 'node:crypto';
import pg from 'pg';

const database = new URL(process.env.DATABASE_URL);
assert.equal(process.env.DOP_GROUP_CART_FIXTURE, '1');
assert.equal(database.hostname, '127.0.0.1');
assert.match(database.pathname, /^\/dopmart_qa_/);
const apiBase = new URL(process.env.DOP_GROUP_CART_API);
assert.equal(apiBase.hostname, '127.0.0.1');

const db = new pg.Client({ connectionString: database.toString() });
const box = 'unit-00355-box', pack = 'unit-00355-pack', milk = 'sku-00355';
const stale = 'sku-07617', stalePack = 'unit-07617-pack';
const routes = '/commerce/group-orders';
let token;

async function api(path, method = 'GET', body, expectedStatus) {
  const response = await fetch(apiBase.href.replace(/\/$/, '') + path, {
    method, headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    }, body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json();
  if (expectedStatus !== undefined) assert.equal(response.status,expectedStatus,`${method} ${path}: ${response.status} ${JSON.stringify(data)}`);
  else assert.ok(response.ok, `${method} ${path}: ${response.status} ${JSON.stringify(data)}`);
  return data;
}
const set = (product, unitId, quantity) => api('/commerce/cart/' + product, 'PUT', { unitId, quantity });
const create = (key) => api(routes, 'POST', { name:'  Nhóm kiểm thử giỏ  ', durationMinutes:30, ...(key ? { key } : {}) });
const cart = () => api('/commerce/cart');
const lines = (items) => items.map(i => [i.productId, i.unitId, i.quantity])
  .sort((a, b) => String(a[0]).localeCompare(String(b[0])) || String(a[1]).localeCompare(String(b[1])));

await db.connect();
try {
  const {rows:[marker]}=await db.query("SELECT current_database() AS name, obj_description(to_regnamespace('public'),'pg_namespace') AS marker");
  assert.equal(marker.name,database.pathname.slice(1));
  assert.equal(marker.marker,'DOP Mart disposable demo database');
  const {rows:[seed]}=await db.query('SELECT id FROM "Customer" LIMIT 1');
  assert.ok(seed,'use a db:setup QA database');
  const probe=randomBytes(32).toString('base64url'),hash=createHash('sha256').update(probe).digest('hex');
  await db.query('INSERT INTO "CustomerSession"(hash,"customerId","expiresAt") VALUES($1,$2,$3)',[hash,seed.id,new Date(Date.now()+60000).toISOString()]);
  try { token=probe; assert.equal((await api('/commerce/profile')).id,seed.id,'API must point to the marked QA DB'); }
  finally { token=undefined; await db.query('DELETE FROM "CustomerSession" WHERE hash=$1',[hash]); }
  const credentials = {name:'Nhóm kiểm thử', email:randomUUID() + '@example.test', password:'fixture-' + randomUUID()};
  await api('/customer/register', 'POST', credentials);
  ({ token } = await api('/customer/login', 'POST', credentials));
  await set(milk,box,1);
  await set(stale,stalePack,1);

  const profile=await api('/commerce/profile');
  const ownerRoomCount=async()=>(await db.query('SELECT count(*)::int AS n FROM "GroupOrder" WHERE "ownerId"=$1',[profile.id])).rows[0].n;
  const beforeInvalid=await ownerRoomCount(), beforeInvalidCart=lines(await cart());
  const beforeInvalidStock=(await db.query('SELECT "productId",quantity,"reservedQuantity" FROM "Inventory" WHERE "productId"=ANY($1) ORDER BY "productId"',[[milk,stale]])).rows;
  for(const body of [{},{name:''},{name:' 	 '},{name:42},{name:'x'.repeat(101)}]){
    const invalid=await api(routes,'POST',{...body,durationMinutes:30,key:randomUUID()},400);
    assert.equal(invalid.code,'INVALID_GROUP_NAME');
  }
  assert.equal(await ownerRoomCount(),beforeInvalid,'invalid group names must never create rooms');
  assert.deepEqual(lines(await cart()),beforeInvalidCart);
  assert.deepEqual((await db.query('SELECT "productId",quantity,"reservedQuantity" FROM "Inventory" WHERE "productId"=ANY($1) ORDER BY "productId"',[[milk,stale]])).rows,beforeInvalidStock);

  await db.query('UPDATE "Product" SET active=false WHERE id=$1', [stale]);
  try {
    const key=randomUUID();
    const inventoryBefore=(await db.query('SELECT "productId",quantity,"reservedQuantity" FROM "Inventory" WHERE "productId"=ANY($1) ORDER BY "productId"',[[milk,stale]])).rows;
    const mixed = await create(key);
    assert.equal(mixed.name,'Nhóm kiểm thử giỏ');
    assert.equal(mixed.skippedCartLineCount,1);
    assert.deepEqual(lines(mixed.items),[[milk,box,1]]);
    assert.deepEqual(lines(await cart()),[[milk,box,1],[stale,stalePack,1]]);
    // Replay after a committed response was lost. Even if availability changed, never recopy.
    await db.query('UPDATE "Product" SET active=true WHERE id=$1', [stale]);
    try {
      const replay=await create(key);
      assert.equal(replay.id,mixed.id);
      assert.equal(replay.inviteCode,mixed.inviteCode);
      const legacyReplay=await api(routes,'POST',{durationMinutes:30,key});
      assert.equal(legacyReplay.id,mixed.id,'already-committed legacy calls recover instead of duplicating');
      assert.equal(replay.skippedCartLineCount,undefined,'the historical copy count is unknown, not zero');
      assert.deepEqual(lines(replay.items),[[milk,box,1]]);
      assert.deepEqual(lines(await cart()),[[milk,box,1],[stale,stalePack,1]]);
      assert.deepEqual((await db.query('SELECT "productId",quantity,"reservedQuantity" FROM "Inventory" WHERE "productId"=ANY($1) ORDER BY "productId"',[[milk,stale]])).rows,inventoryBefore);
      assert.equal((await db.query('SELECT count(*)::int AS n FROM "GroupOrder" WHERE "ownerId"=$1',[mixed.ownerId])).rows[0].n,1);
    } finally { await db.query('UPDATE "Product" SET active=false WHERE id=$1', [stale]); }
    const group = routes + '/' + mixed.id;
    // A copied SKU is not reserved by either draft. Both destinations accept
    // independent absolute updates without treating the other as an order.
    await set(milk,box,2);
    await api(group+'/items/'+milk,'PUT',{unitId:box,quantity:3,expectedQuantity:1});
    assert.deepEqual(lines((await api(group)).items),[[milk,box,3]]);
    assert.deepEqual(lines(await cart()),[[milk,box,2],[stale,stalePack,1]]);
    assert.deepEqual((await db.query('SELECT "productId",quantity,"reservedQuantity" FROM "Inventory" WHERE "productId"=ANY($1) ORDER BY "productId"',[[milk,stale]])).rows,inventoryBefore);
    await api(group+'/ready','POST',{});
    const quote = await api(group+'/quote','POST',{});
    await api(group+'/checkout','POST',{
      recipient:'Kiểm thử', phone:'0900000000', address:'Bàn QA', payment:'cod',
      key:randomUUID(), expectedTotal:quote.total, reviewToken:quote.reviewToken,
    });
    assert.deepEqual(lines(await cart()),[],'A successful group checkout clears the owner’s entire personal cart, including the skipped stale line');

    const empty = await create();
    assert.equal(empty.skippedCartLineCount,0);
    assert.deepEqual(empty.items,[]);
    assert.notEqual(empty.inviteCode,mixed.inviteCode);
  } finally {
    await db.query('UPDATE "Product" SET active=true WHERE id=$1', [stale]);
  }

  await set(stale,stalePack,0);
  await set(milk,box,1);
  await set(milk,pack,1);
  const {rows:[inventory]} = await db.query('SELECT quantity, "reservedQuantity" FROM "Inventory" WHERE "productId"=$1',[milk]);
  await db.query('UPDATE "Inventory" SET quantity="reservedQuantity"+4 WHERE "productId"=$1',[milk]);
  try {
    const key=randomUUID();
    const [first,second]=await Promise.all([create(key),create(key)]);
    assert.equal(first.id,second.id,'concurrent create with the same key returns one room');
    assert.equal(first.inviteCode,second.inviteCode);
    assert.equal([first,second].filter(result=>result.skippedCartLineCount===1).length,1);
    assert.equal([first,second].filter(result=>result.skippedCartLineCount===undefined).length,1);
    const group=first;
    assert.deepEqual(lines(second.items),[[milk,box,1]]);
    assert.deepEqual(lines(group.items),[[milk,box,1]]);
    assert.deepEqual(lines(await cart()),[[milk,box,1],[milk,pack,1]]);
    const {rows:[after]} = await db.query('SELECT quantity, "reservedQuantity" FROM "Inventory" WHERE "productId"=$1',[milk]);
    assert.deepEqual(after,{quantity:inventory.reservedQuantity+4,reservedQuantity:inventory.reservedQuantity});
  } finally {
    await db.query('UPDATE "Inventory" SET quantity=$2 WHERE "productId"=$1',[milk,inventory.quantity]);
  }
  console.log('PASS required trimmed name, unchanged cart/stock on rejection, mixed cart, committed replay/concurrent creation, full owner cleanup at checkout and aggregate unit availability.');
} finally {
  await db.end();
}
