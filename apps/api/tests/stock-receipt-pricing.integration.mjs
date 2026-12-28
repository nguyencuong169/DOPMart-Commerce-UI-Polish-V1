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
      items: [{ productId: sku, quantity: 2, unitCost: 50000, multiplier: 6, unitName: 'Lốc 6 lon' }] },
  });
  assert.equal((await call('/admin/inventory/receipts/' + draft.id, { token: staff })).status, 'DRAFT');
  assert.deepEqual(await state(), before);
  assert.deepEqual((await db.query('SELECT delta FROM "StockMovement" WHERE "receiptId"=$1', [draft.id])).rows, []);

  const draftUrl = '/admin/inventory/receipts/' + draft.id;
  const updated = await call(draftUrl, { method: 'PATCH', token: staff, body: {
    expected: draft, reference, supplierName: 'QA giá nhập đã sửa', notes:'Đã đối chiếu',
    items:[{productId:sku,quantity:1,unitCost:60099,multiplier:6,unitName:'Lốc 6 lon'}],
  }});
  assert.equal(updated.items[0].unitCost,60099);
  assert.equal(updated.items[0].quantity,1);
  assert.equal(updated.supplierName,'QA giá nhập đã sửa');
  assert.deepEqual(await state(),before,'editing draft does not affect stock or cost');
  await call(draftUrl,{method:'PATCH',token:staff,expected:409,body:{expected:draft,reference,supplierName:'QA stale',items:updated.items}});
  const confirmUrl = draftUrl + '/confirm';
  await call(confirmUrl,{method:'POST',token:staff,expected:409,body:{expected:draft}});
  // Two Admin tabs submit the same reviewed draft before either receives a response.
  const submit = () => fetch(base + confirmUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + staff },
    body: JSON.stringify({ expected: updated }),
  });
  const attempts = await Promise.all([submit(), submit()]);
  assert.equal(attempts.filter(r => r.ok).length, 1);
  assert.equal(attempts.filter(r => r.status === 409).length, 1);
  const accepted = await attempts.find(r => r.ok).json();
  const confirmed = await call(draftUrl, { token: staff });
  assert.equal(confirmed.id, draft.id);
  assert.equal(confirmed.status, 'CONFIRMED');
  assert.equal(accepted.status, confirmed.status);
  assert.deepEqual(confirmed.items.map(({ product, ...line }) => line), accepted.items);
  const { rows: [expected] } = await db.query(`SELECT round((112::numeric*10250 + 60099)/118)::int AS cost,
    (round(round((112::numeric*10250 + 60099)/118) * 1.15 / 100) * 100)::int AS price`);
  assert.equal(expected.cost, 10238);
  const after = await state();
  assert.deepEqual(after, { physical: 118, held: 18, cost: expected.cost, legacyPrice: expected.price,
    basePrice: expected.price, packPrice: before.packPrice });
  await call(confirmUrl, { method: 'POST', body: {}, token: staff, expected: 409 });
  assert.deepEqual(await state(), after);
  assert.deepEqual((await db.query('SELECT delta FROM "StockMovement" WHERE "receiptId"=$1', [draft.id])).rows, [{ delta: 6 }]);

  console.log('PASS concurrent receipt confirmation, exact read-back, one movement and unchanged reservations');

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
  await call(draftUrl, {method:'PATCH',token:staff,expected:409,body:{expected:confirmed,reference,supplierName:'QA',items:confirmed.items}});
  const correction = (expected, price) => ({expected,supplierName:'QA corrected',notes:'Đối chiếu',reason:'Giá nhập nhầm',items:[{productId:sku,unitCost:price}]});
  const costUrl=draftUrl+'/cost';
  await call(costUrl,{method:'PATCH',body:correction(confirmed,71000),expected:401});
  await call(costUrl,{method:'PATCH',token:staff,body:{...correction(confirmed,71000),items:[{productId:sku,unitCost:71000,quantity:2}]},expected:400});
  const responses=await Promise.all([71000,72000].map(price=>fetch(base+costUrl,{method:'PATCH',headers:{'Content-Type':'application/json',Authorization:'Bearer '+staff},body:JSON.stringify(correction(confirmed,price))})));
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
  const updatedConfirmed=await call(draftUrl,{token:staff});
  const newInvoice=updatedConfirmed.items[0].unitCost;
  const weighted=Math.floor((112*10250+newInvoice+59)/118);
  const corrected=await state();
  assert.equal(corrected.physical,after.physical);
  assert.equal(corrected.held,after.held);
  assert.equal(corrected.cost,weighted);
  assert.equal(corrected.basePrice,Math.round(weighted*1.15/100)*100);
  assert.equal(corrected.packPrice,before.packPrice);
  assert.deepEqual((await db.query('SELECT delta FROM "StockMovement" WHERE "receiptId"=$1',[draft.id])).rows,[{delta:6}]);
  await call(costUrl,{method:'PATCH',token:staff,body:correction(confirmed,61000),expected:409});
  const restored=await call(costUrl,{method:'PATCH',token:staff,body:correction(updatedConfirmed,60099)});
  assert.deepEqual(await state(),after,'correction can be reversed without accumulated rounding');
  assert.equal(restored.items[0].unitCost,60099);
  assert.deepEqual(await previousLineSnapshots(),previousLines);
  assert.deepEqual(await historyReport(),reportBefore);
  assert.equal(await historyCsv(),csvBefore);
  const laterDraft=await call('/admin/inventory/receipts',{method:'POST',token:staff,body:{reference:reference+'-later',supplierName:'QA',items:[{productId:sku,quantity:1,unitCost:11000}]}});
  await call('/admin/inventory/receipts/'+laterDraft.id+'/confirm',{method:'POST',token:staff,body:{}});
  const laterState=await state();
  await call(costUrl,{method:'PATCH',token:staff,body:correction(restored,50000),expected:409});
  assert.deepEqual(await state(),laterState,'historical correction rejected atomically after subsequent receipt');
  // Simulate a receipt posted before this release (no exact cost-basis snapshot).
  const legacy=await call('/admin/inventory/receipts/'+laterDraft.id,{token:staff});
  await db.query('DELETE FROM "AuditLog" WHERE id=$1',['receipt-cost-basis:'+legacy.items[0].id]);
  const legacyUrl='/admin/inventory/receipts/'+legacy.id+'/cost';
  if(process.env.DOP_QA_WAREHOUSE_PASSWORD){
    const {accessToken:warehouse}=await call('/auth/login',{method:'POST',body:{email:'warehouse@demo.example',password:process.env.DOP_QA_WAREHOUSE_PASSWORD}});
    await call(legacyUrl,{method:'PATCH',token:warehouse,body:correction(legacy,21000),expected:403});
  }
  const adjusted=await call(legacyUrl,{method:'PATCH',token:staff,body:correction(legacy,21000)});
  const legacyState=await state();
  assert.equal(legacyState.cost,Math.floor((laterState.physical*laterState.cost+10000+Math.floor(laterState.physical/2))/laterState.physical));
  assert.equal(legacyState.physical,laterState.physical);
  assert.equal(legacyState.held,laterState.held);
  assert.equal(legacyState.packPrice,laterState.packPrice);
  await call(legacyUrl,{method:'PATCH',token:staff,body:correction(adjusted,11000)});
  assert.deepEqual(await state(),laterState,'legacy rounded carrying basis remains stable on reverse adjustment');
  assert.deepEqual(await previousLineSnapshots(),previousLines);
  assert.deepEqual(await historyReport(),reportBefore);
  assert.equal(await historyCsv(),csvBefore);
  console.log('PASS draft edit, stale confirmation, confirmed price correction, concurrent/stale guard, no duplicate stock, no historical revenue rewrite, later receipt guard.');
  console.log('PASS receipt pack cost uses actual invoice total (10.238đ), single quote follows base price, explicit packs retain price, stock movement exactly once.');
} finally {
  await db.end();
}
