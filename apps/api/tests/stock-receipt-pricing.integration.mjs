// Run only against a fresh disposable database seeded with prisma/ddl.sql + dml.sql.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const base = 'http://127.0.0.1:3000/api';
const databaseUrl = process.env.DATABASE_URL ?? '';
assert.equal(process.env.DOP_GROUP_PARITY_FIXTURE, '1', 'Explicit disposable fixture required');
assert.match(databaseUrl, /^postgresql:\/\/[^@]+@127\.0\.0\.1:\d+\/dopmart_qa_[a-z_]+$/);
const db = new pg.Client({ connectionString: databaseUrl });
const sku = 'sku-04990', baseUnit = 'unit-04990-can', defaultPack = 'unit-04990-pack';
const reference = 'PN-UNIT-PRICE-QA-' + randomUUID();
const stateSql = `SELECT i.quantity AS physical,i."reservedQuantity" AS held, p."costPrice" AS cost,
  p.price AS "legacyPrice", (SELECT price FROM "ProductUnit" WHERE id=$2) AS "basePrice",
  (SELECT price FROM "ProductUnit" WHERE id=$3) AS "packPrice"
FROM "Inventory" i JOIN "Product" p ON p.id=i."productId" WHERE p.id=$1`;
const state = async () => (await db.query(stateSql, [sku, baseUnit, defaultPack])).rows[0];
const call = async (path, { method = 'GET', body, token, expected } = {}) => {
  const response = await fetch(base + path, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await response.json();
  if (expected === undefined) assert.ok(response.ok, path + ' ' + JSON.stringify(json));
  else assert.equal(response.status, expected, path + ' ' + JSON.stringify(json));
  return json;
};

await db.connect();
try {
  const { rows: [identity] } = await db.query('SELECT current_database() AS db, inet_server_addr()::text AS addr');
  assert.equal(identity.db, new URL(databaseUrl).pathname.slice(1));
  assert.match(identity.addr, /^127\.0\.0\.1/);
  const before = await state();
  assert.deepEqual(before, { physical: 106, held: 18, cost: 10250, legacyPrice: 70700, basePrice: 12500, packPrice: 70700 });

  const { accessToken: staff } = await call('/auth/login', {
    method: 'POST', body: { email: process.env.DOP_QA_STAFF_EMAIL, password: process.env.DOP_QA_STAFF_PASSWORD },
  });
  const previousLineSnapshots = async () => (await db.query(`SELECT oi.id, oi."unitPrice", oi."unitCostAtSale", oi."unitName"
    FROM "OrderItem" oi JOIN "Order" o ON o.id=oi."orderId"
    WHERE oi."productId"=$1 AND o.status='completed' ORDER BY oi.id`, [sku])).rows;
  const previousLines = await previousLineSnapshots();
  assert.ok(previousLines.length > 0, 'fixture must have a completed order for this SKU');
  const reportQuery = new URLSearchParams({
    from: new Date(Date.now() - 10 * 86_400_000).toISOString(),
    to: new Date(Date.now() + 86_400_000).toISOString(),
  });
  const historyReport = () => call('/admin/reports/revenue?' + reportQuery, { token: staff });
  const historyCsv = async () => {
    const response = await fetch(base + '/admin/reports/revenue?' + reportQuery + '&format=csv', {
      headers: { Authorization: 'Bearer ' + staff },
    });
    assert.ok(response.ok);
    return response.text();
  };
  const reportBefore = await historyReport();
  const csvBefore = await historyCsv();
  assert.ok(reportBefore.total > 0, 'fixture must have completed orders in the report');
  const draft = await call('/admin/inventory/receipts', {
    method: 'POST', token: staff, body: { reference, supplierName: 'QA ghi nhận giá nhập',
      items: [{ productId: sku, quantity: 1, unitCost: 60099, multiplier: 6, unitName: 'Lốc 6 lon' }] },
  });
  assert.equal((await call('/admin/inventory/receipts/' + draft.id, { token: staff })).status, 'DRAFT');
  assert.deepEqual(await state(), before);
  assert.deepEqual((await db.query('SELECT delta FROM "StockMovement" WHERE "receiptId"=$1', [draft.id])).rows, []);

  const confirmUrl = '/admin/inventory/receipts/' + draft.id + '/confirm';
  const confirmed = await call(confirmUrl, { method: 'POST', body: {}, token: staff });
  assert.equal(confirmed.status, 'CONFIRMED');
  const { rows: [expected] } = await db.query(`SELECT round((106::numeric*10250 + 60099)/112)::int AS cost,
    (round(round((106::numeric*10250 + 60099)/112) * 1.15 / 100) * 100)::int AS price`);
  assert.equal(expected.cost, 10237);
  const after = await state();
  assert.deepEqual(after, { physical: 112, held: 18, cost: expected.cost, legacyPrice: expected.price,
    basePrice: expected.price, packPrice: before.packPrice });
  await call(confirmUrl, { method: 'POST', body: {}, token: staff, expected: 409 });
  assert.deepEqual(await state(), after);
  assert.deepEqual((await db.query('SELECT delta FROM "StockMovement" WHERE "receiptId"=$1', [draft.id])).rows, [{ delta: 6 }]);

  const data = await call('/products/' + sku);
  assert.equal(data.costPrice, undefined);
  assert.equal(data.costKnown, undefined);
  assert.equal(data.price, before.packPrice, 'public headline follows default pack');
  assert.equal(data.unit, 'Lốc 6 lon');
  assert.deepEqual(data.units.map(x => [x.id, x.price, x.isDefault]).sort(), [
    [baseUnit, expected.price, false], [defaultPack, before.packPrice, true],
  ]);
  const profile = { name: 'QA quy cách bán', email: randomUUID() + '@example.test', password: 'fixture-' + randomUUID() };
  await call('/customer/register', { method: 'POST', body: profile });
  const { token } = await call('/customer/login', { method: 'POST', body: profile });
  for (const [unitId, expectedSubtotal] of [[baseUnit, expected.price], [defaultPack, before.packPrice], ['', before.packPrice]]) {
    await call('/commerce/cart/' + sku, { method: 'PUT', token, body: { unitId, quantity: 1 } });
    const quote = await call('/commerce/quote', { method: 'POST', token, body: {} });
    assert.equal(quote.subtotal, expectedSubtotal);
    await call('/commerce/cart/' + sku, { method: 'PUT', token, body: { unitId, quantity: 0 } });
  }
  assert.deepEqual(await state(), after, 'quotes must not modify stock');
  assert.deepEqual(await previousLineSnapshots(), previousLines, 'posting a receipt must not rewrite past sale snapshots');
  assert.deepEqual(await historyReport(), reportBefore, 'stock/price changes must not rewrite past revenue or costs');
  assert.equal(await historyCsv(), csvBefore, 'historical report CSV must remain unchanged');
  console.log('PASS receipt pack cost uses actual invoice total (10.237đ), single quote follows base price, default/explicit packs retain price, stock movement exactly once.');
} finally {
  await db.end();
}
