// Run only with the local disposable QA fixture; this confirms one seeded shipping order.
import assert from 'node:assert/strict';
import pg from 'pg';

assert.equal(process.env.DOP_GROUP_PARITY_FIXTURE, '1');
const url = process.env.DATABASE_URL ?? '';
assert.match(url, /^postgresql:\/\/[^@]+@127\.0\.0\.1:\d+\/dopmart_qa_[a-z_]+$/);
const db = new pg.Client({ connectionString: url });
const base = 'http://127.0.0.1:3000/api';
const id = 'demo-order-shipping';
await db.connect();
try {
  const [target] = (await db.query('SELECT current_database() AS name, inet_server_addr()::text AS ip')).rows;
  assert.equal(target.name, new URL(url).pathname.slice(1));
  assert.match(target.ip, /^127\.0\.0\.1/);
  const token = async () => {
    const response = await fetch(base + '/auth/login', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({ email: process.env.DOP_QA_STAFF_EMAIL, password: process.env.DOP_QA_STAFF_PASSWORD }),
    });
    assert.ok(response.ok);
    return (await response.json()).accessToken;
  };
  const [first, second] = await Promise.all([token(), token()]);
  const demandSql = `SELECT i."productId", i.quantity, i."reservedQuantity",
    sum(oi.quantity * coalesce(oi."unitMultiplier", 1))::int AS demand
    FROM "OrderItem" oi JOIN "Inventory" i ON i."productId"=oi."productId"
    WHERE oi."orderId"=$1 GROUP BY i."productId", i.quantity, i."reservedQuantity" ORDER BY i."productId"`;
  const snapshot = async () => (await db.query(demandSql, [id])).rows;
  const order = async () => (await db.query('SELECT status,"completedAt" FROM "Order" WHERE id=$1', [id])).rows[0];
  assert.equal((await order()).status, 'shipping');
  const before = await snapshot();
  assert.ok(before.length);
  const change = async (access, status, expectedStatus) => {
    const response = await fetch(base + '/admin/orders/' + id, {
      method: 'PATCH',
      headers: {'Content-Type':'application/json', Authorization:'Bearer '+access},
      body: JSON.stringify({ status, expectedStatus }),
    });
    return { http: response.status, body: await response.json() };
  };
  const finish = access => change(access, 'completed');
  const rejectedCancel = async expectedStatus => {
    const result = await change(first, 'cancelled', expectedStatus);
    assert.equal(result.http, 409);
    assert.equal(result.body.code, 'ORDER_STATE_CHANGED');
    assert.equal((await order()).status, expectedStatus);
  };
  await rejectedCancel('shipping');
  assert.deepEqual(await snapshot(), before);
  const results = await Promise.all([finish(first), finish(second)]);
  assert.deepEqual(results.map(r => r.http).sort(), [200, 409]);
  assert.equal(results.find(r => r.http === 409).body.code, 'ORDER_STATE_CHANGED');
  assert.equal((await order()).status, 'completed');
  assert.ok((await order()).completedAt);
  const expected = before.map(r => ({ ...r, quantity:r.quantity-r.demand, reservedQuantity:r.reservedQuantity-r.demand }));
  assert.deepEqual(await snapshot(), expected);
  await rejectedCancel('completed');
  assert.equal((await finish(second)).body.code, 'ORDER_STATE_CHANGED');
  assert.deepEqual(await snapshot(), expected);
  const audit = await db.query('SELECT count(*)::int AS n FROM "AuditLog" WHERE action=$1', ['ORDER:'+id+':completed']);
  assert.equal(audit.rows[0].n, 1);
  console.log('PASS: Orders conflict returns 409; one status, stock delta, and audit entry.');
} finally {
  await db.end();
}
