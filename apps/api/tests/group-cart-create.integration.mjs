// Run only against a disposable, freshly seeded local database and its API.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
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

async function api(path, method = 'GET', body) {
  const response = await fetch(apiBase.href.replace(/\/$/, '') + path, {
    method, headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    }, body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json();
  assert.ok(response.ok, `${method} ${path}: ${response.status} ${JSON.stringify(data)}`);
  return data;
}
const set = (product, unitId, quantity) => api('/commerce/cart/' + product, 'PUT', { unitId, quantity });
const create = () => api(routes, 'POST', { durationMinutes:30 });
const cart = () => api('/commerce/cart');
const lines = (items) => items.map(i => [i.productId, i.unitId, i.quantity])
  .sort((a, b) => String(a[0]).localeCompare(String(b[0])) || String(a[1]).localeCompare(String(b[1])));

await db.connect();
try {
  const credentials = {name:'Nhóm kiểm thử', email:randomUUID() + '@example.test', password:'fixture-' + randomUUID()};
  await api('/customer/register', 'POST', credentials);
  ({ token } = await api('/customer/login', 'POST', credentials));
  await set(milk,box,1);
  await set(stale,stalePack,1);

  await db.query('UPDATE "Product" SET active=false WHERE id=$1', [stale]);
  try {
    const mixed = await create();
    assert.equal(mixed.skippedCartLineCount,1);
    assert.deepEqual(lines(mixed.items),[[milk,box,1]]);
    assert.deepEqual(lines(await cart()),[[milk,box,1],[stale,stalePack,1]]);
    const group = routes + '/' + mixed.id;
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
    const group = await create();
    assert.equal(group.skippedCartLineCount,1);
    assert.deepEqual(lines(group.items),[[milk,box,1]]);
    assert.deepEqual(lines(await cart()),[[milk,box,1],[milk,pack,1]]);
    const {rows:[after]} = await db.query('SELECT quantity, "reservedQuantity" FROM "Inventory" WHERE "productId"=$1',[milk]);
    assert.deepEqual(after,{quantity:inventory.reservedQuantity+4,reservedQuantity:inventory.reservedQuantity});
  } finally {
    await db.query('UPDATE "Inventory" SET quantity=$2 WHERE "productId"=$1',[milk,inventory.quantity]);
  }
  console.log('PASS stale-only invite, mixed cart, full owner cleanup at checkout and aggregate unit availability.');
} finally {
  await db.end();
}
