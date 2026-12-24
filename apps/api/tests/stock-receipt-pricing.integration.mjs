// Run only against a fresh disposable database seeded with prisma/ddl.sql + dml.sql.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const base = 'http://127.0.0.1:3000/api';
const databaseUrl = process.env.DATABASE_URL ?? '';
assert.equal(process.env.DOP_GROUP_PARITY_FIXTURE, '1', 'Explicit disposable fixture required');
assert.match(databaseUrl, /^postgresql:\/\/[^@]+@127\.0\.0\.1:\d+\/dopmart_qa_[a-z_]+$/);
const db = new pg.Client({ connectionString: databaseUrl });
const sku = 'sku-04990', baseUnit = 'unit-04990-can', packUnit = 'unit-04990-pack';
const reference = 'PN-UNIT-PRICE-QA-' + randomUUID();
const stateSql = `SELECT i.quantity AS physical,i."reservedQuantity" AS held, p."costPrice" AS cost,
  p.price AS "legacyPrice", (SELECT price FROM "ProductUnit" WHERE id=$2) AS "basePrice",
  (SELECT price FROM "ProductUnit" WHERE id=$3) AS "packPrice"
FROM "Inventory" i JOIN "Product" p ON p.id=i."productId" WHERE p.id=$1`;
const state = async () => (await db.query(stateSql, [sku, baseUnit, packUnit])).rows[0];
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
  const packDefault = process.env.DOP_QA_PACK_DEFAULT === '1';
  if (packDefault) {
    await db.query('UPDATE "ProductUnit" SET "isDefault" = (id = $1) WHERE "productId" = $2', [packUnit, sku]);
  }
  const before = await state();
  assert.deepEqual(before, { physical: 112, held: 18, cost: 10250, legacyPrice: 12500, basePrice: 12500, packPrice: 70700 });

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
  const { rows: [expected] } = await db.query(`SELECT round((112::numeric*10250 + 60099)/118)::int AS cost,
    (round(round((112::numeric*10250 + 60099)/118) * 1.15 / 100) * 100)::int AS price`);
  assert.equal(expected.cost, 10238);
  const after = await state();
  assert.deepEqual(after, { physical: 118, held: 18, cost: expected.cost, legacyPrice: expected.price,
    basePrice: expected.price, packPrice: before.packPrice });
  await call(confirmUrl, { method: 'POST', body: {}, token: staff, expected: 409 });
  assert.deepEqual(await state(), after);
  assert.deepEqual((await db.query('SELECT delta FROM "StockMovement" WHERE "receiptId"=$1', [draft.id])).rows, [{ delta: 6 }]);

  const data = await call('/products/' + sku);
  assert.equal(data.costPrice, undefined);
  assert.equal(data.costKnown, undefined);
  const headline = packDefault ? before.packPrice : expected.price;
  assert.equal(data.price, headline);
  assert.equal(data.unit, packDefault ? 'Lốc 6 lon' : 'Lon 250ml');
  assert.deepEqual(data.units.map(x => [x.id, x.price, x.isDefault]).sort(), [
    [baseUnit, expected.price, !packDefault], [packUnit, before.packPrice, packDefault],
  ]);
  const profile = { name: 'QA quy cách bán', email: randomUUID() + '@example.test', password: 'fixture-' + randomUUID() };
  await call('/customer/register', { method: 'POST', body: profile });
  const { token } = await call('/customer/login', { method: 'POST', body: profile });
  for (const [unitId, expectedSubtotal] of [[baseUnit, expected.price], [packUnit, before.packPrice], ['', headline]]) {
    await call('/commerce/cart/' + sku, { method: 'PUT', token, body: { unitId, quantity: 1 } });
    const quote = await call('/commerce/quote', { method: 'POST', token, body: {} });
    assert.equal(quote.subtotal, expectedSubtotal);
    await call('/commerce/cart/' + sku, { method: 'PUT', token, body: { unitId, quantity: 0 } });
  }
  assert.deepEqual(await state(), after, 'quotes must not modify stock');
  assert.deepEqual(await previousLineSnapshots(), previousLines, 'posting a receipt must not rewrite past sale snapshots');
  assert.deepEqual(await historyReport(), reportBefore, 'stock/price changes must not rewrite past revenue or costs');
  assert.equal(await historyCsv(), csvBefore, 'historical report CSV must remain unchanged');
  console.log('PASS receipt pack cost uses actual invoice total (10.238đ), single quote follows base price, explicit packs retain price, stock movement exactly once.');
} finally {
  await db.end();
}
