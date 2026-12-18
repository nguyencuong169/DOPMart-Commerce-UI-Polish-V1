// Uses a disposable, local API and its database. Never pass production credentials.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import pg from 'pg';

const enabled = process.env.DOP_QA_ORDER_PROVENANCE === '1';

async function disposableDatabase() {
  const target = new URL(process.env.DATABASE_URL ?? '');
  assert.equal(target.hostname, '127.0.0.1');
  assert.match(target.pathname, /^\/dopmart_qa_/);
  const db = new pg.Client({ connectionString: target.href });
  await db.connect();
  try {
    const { rows: [location] } = await db.query('SELECT current_database() AS db, host(inet_server_addr()) AS ip');
    assert.equal(location.db, target.pathname.slice(1));
    assert.equal(location.ip, '127.0.0.1');
    return db;
  } catch (error) {
    await db.end();
    throw error;
  }
}

test('order source migration is additive, leaves old rows unknown and is retry-safe', { skip: !enabled }, async () => {
  const db = await disposableDatabase();
  try {
    await db.query('BEGIN');
    // A transaction-local table shadows the production-shaped fixture table,
    // modeling a pre-upgrade order without dropping any canonical column.
    await db.query('CREATE TEMP TABLE "Order" (id text PRIMARY KEY, total INT) ON COMMIT DROP');
    await db.query('INSERT INTO "Order" VALUES ($1, $2)', ['legacy-order', 123456]);
    const migration = await readFile(new URL('../prisma/migrations/20261218220000_order_source_channel/migration.sql', import.meta.url), 'utf8');
    await db.query(migration);
    await db.query(migration);
    const { rows } = await db.query('SELECT * FROM "Order"');
    assert.deepEqual(rows, [{ id: 'legacy-order', total: 123456, sourceChannel: null }]);
    await db.query('UPDATE "Order" SET "sourceChannel" = $1 WHERE id = $2', ['dop_app', 'legacy-order']);
    await db.query(migration);
    assert.equal((await db.query('SELECT "sourceChannel" FROM "Order"')).rows[0].sourceChannel, 'dop_app');
  } finally {
    await db.query('ROLLBACK');
    await db.end();
  }
});

test('checkout records proven source and Orders finds account and formatted phone without relabeling legacy sales', {
  skip: !enabled,
}, async () => {
  const base = new URL(process.env.DOP_QA_ORDER_PROVENANCE_API ?? '');
  assert.equal(base.hostname, '127.0.0.1');
  const db = await disposableDatabase();
  const tokenKey = randomUUID();
  const accountName = 'Bùi Ánh ' + tokenKey;
  const email = 'audit-' + tokenKey + '@example.test';
  const password = 'fixture-order-' + tokenKey;
  const category = 'qac-' + tokenKey;
  const product = 'qap-' + tokenKey;
  const unknownId = 'legacy-direct-' + tokenKey;
  const linkedId = 'legacy-linked-' + tokenKey;
  const inviteCode = 'legacy-room-' + tokenKey;
  const req = async (path, { method = 'GET', token, body, expected = 200 } = {}) => {
    const response = await fetch(base.href.replace(/\/$/, '') + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await response.json();
    assert.equal(response.status, expected, `${method} ${path} ${JSON.stringify(json)}`);
    return json;
  };
  try {
    assert.ok(process.env.DOP_QA_STAFF_EMAIL && process.env.DOP_QA_STAFF_PASSWORD);
    const manager = (await req('/auth/login', { method: 'POST', expected: 201, body: {
      email: process.env.DOP_QA_STAFF_EMAIL, password: process.env.DOP_QA_STAFF_PASSWORD,
    } })).accessToken;
    const buyerId = (await req('/customer/register', {
      method: 'POST', expected: 201, body: { email, password, name: accountName },
    })).id;
    const buyer = (await req('/customer/login', { method: 'POST', expected: 201, body: { email, password } })).token;
    await req('/commerce/profile', {
      method: 'PATCH', token: buyer, body: { name: accountName, phone: '(+84) 931-111-222' },
    });

    await req('/admin/categories', {
      method: 'POST', token: manager, expected: 201, body: { id: category, name: 'Danh mục thử' },
    });
    await req('/admin/products', {
      method: 'POST', token: manager, expected: 201,
      body: { id: product, category, name: 'Sản phẩm kiểm tra kênh', price: 10000, initialStock: 5, active: true },
    });

    await db.query(`INSERT INTO "Order"(id,"customerId",recipient,phone,total)
      VALUES($1,$3,'Người nhận cũ','0902220000',3500),($2,$3,'Người nhận nhóm cũ','0902220000',4500)`,
      [unknownId, linkedId, buyerId]);
    await db.query(`INSERT INTO "GroupOrder"(id,"inviteCode",name,"ownerId",status,"expiresAt","orderId")
      VALUES($1,$1,'Nhóm cũ',$2,'ORDERED', now()+interval '1 hour',$3)`, [inviteCode, buyerId, linkedId]);
    const worklist = (q, channel = 'all', token = manager, expected = 200) =>
      req('/admin/orders/worklist?' + new URLSearchParams({ scope: 'backlog', channel, q }), { token, expected });
    const ids = result => result.rows.map(row => row.id).sort();
    // Account name/email must work before a new checkout exists.
    assert.deepEqual(ids(await worklist('bui anh ' + tokenKey)), [unknownId, linkedId].sort());
    assert.deepEqual(ids(await worklist(email.toUpperCase(), 'unknown')), [unknownId]);
    assert.deepEqual(ids(await worklist(email, 'app')), [linkedId]);

    const placement = { recipient: 'Người nhận mới', address: 'Tầng 4', phone: '090 333-4444', payment: 'cod',
      sourceChannel: 'grab', channel: 'GrabFood' };
    const withReview = (quote, key, overrides = {}) => ({
      ...placement, key, expectedTotal: quote.total, reviewToken: quote.reviewToken, ...overrides,
    });
    await req('/commerce/cart/' + product, { method: 'PUT', token: buyer, body: { quantity: 1 } });
    const quote = await req('/commerce/quote', { method: 'POST', token: buyer, body: {}, expected: 201 });
    const directBody = withReview(quote, 'direct-' + tokenKey);
    const direct = await req('/commerce/checkout', { method: 'POST', token: buyer, expected: 201, body: directBody });
    assert.equal((await req('/commerce/checkout', { method: 'POST', token: buyer, expected: 201, body: directBody })).id, direct.id);
    assert.deepEqual(await req('/commerce/cart', { token: buyer }), []);

    const group = await req('/commerce/group-orders', { method: 'POST', token: buyer, expected: 201,
      body: { name: 'Nhóm mới', durationMinutes: 30 } });
    const groupPath = '/commerce/group-orders/' + group.id;
    await req(groupPath + '/items/' + product, { method: 'PUT', token: buyer, body: { quantity: 1 } });
    await req(groupPath + '/close', { method: 'POST', token: buyer, body: {}, expected: 201 });
    const groupQuote = await req(groupPath + '/quote', { method: 'POST', token: buyer, body: {}, expected: 201 });
    const grouped = await req(groupPath + '/checkout', { method: 'POST', token: buyer, expected: 201,
      body: withReview(groupQuote, 'group-' + tokenKey, { recipient: 'Nhận theo nhóm', phone: '090-444-5544' }),
    });
    const buyerHistory = await req('/commerce/orders', { token: buyer });
    for (const row of [direct, grouped, ...buyerHistory]) {
      assert.ok(!Object.hasOwn(row, 'sourceChannel'), 'provenance marker is internal');
    }
    const sqlRows = (await db.query('SELECT id,"sourceChannel" FROM "Order" WHERE "customerId"=$1', [buyerId])).rows;
    assert.deepEqual(new Map(sqlRows.map(row => [row.id, row.sourceChannel])),
      new Map([[direct.id, 'dop_app'], [grouped.id, 'dop_app'], [linkedId, null], [unknownId, null]]));
    const groups = (await db.query('SELECT id,"orderId" FROM "GroupOrder" WHERE "ownerId"=$1',[buyerId])).rows;
    assert.equal(groups.find(row=>row.id===group.id).orderId, grouped.id);
    assert.ok(!groups.some(row=>row.orderId===direct.id));

    const proven = [direct.id, grouped.id, linkedId].sort();
    const all = [...proven, unknownId].sort();
    assert.deepEqual(ids(await worklist(email, 'app')), proven);
    assert.deepEqual(ids(await worklist(email, 'unknown')), [unknownId]);
    // A future explicit but unsupported label must not be overwritten by the legacy fallback.
    await db.query('UPDATE "Order" SET "sourceChannel"=$1 WHERE id=$2', ['other_explicit_source', linkedId]);
    try {
      assert.deepEqual(ids(await worklist(email, 'app')), [direct.id, grouped.id].sort());
      assert.deepEqual(ids(await worklist(email, 'unknown')), [unknownId, linkedId].sort());
      assert.equal((await req('/admin/orders/' + linkedId, { token: manager })).channel, null);
    } finally {
      await db.query('UPDATE "Order" SET "sourceChannel"=NULL WHERE id=$1', [linkedId]);
    }

    assert.deepEqual(ids(await worklist('BUI ANH ' + tokenKey)), all);
    assert.deepEqual(ids(await worklist('093 111 1222')), all);
    assert.deepEqual(ids(await worklist('0084 (0) 931 111 222')), all);
    assert.deepEqual(ids(await worklist('0903334444')), [direct.id]);
    assert.deepEqual(ids(await worklist('+84 903.334.444')), [direct.id]);
    assert.deepEqual(ids(await worklist('084 903.334.444')), []); // not a supported country prefix
    assert.deepEqual(ids(await worklist('Người nhận mới')), [direct.id]);
    assert.deepEqual(ids(await worklist('Nhận theo nhóm')), [grouped.id]);
    assert.deepEqual(ids(await worklist("'%_")), [], 'query characters are literal');
    assert.deepEqual(ids(await worklist(email, 'counter')), []);
    assert.deepEqual(ids(await worklist(email, 'grab')), []);
    for (const id of all) {
      const detail = await req('/admin/orders/' + id, { token: manager });
      assert.equal(detail.channel, id === unknownId ? null : 'DOP App');
      assert.ok(!Object.hasOwn(detail, 'sourceChannel'));
    }
    const recent = await req('/admin/orders', { token: manager });
    for (const id of all) {
      const row = recent.find(order => order.id === id);
      assert.equal(row?.channel, id === unknownId ? null : 'DOP App');
    }
    await worklist(email, 'all', buyer, 401);
    const date = new URLSearchParams({ from: '2026-02-31T00:00:00.000Z', to: '2026-03-03T00:00:00.000Z' });
    await req('/admin/orders/worklist?' + date, { token: manager, expected: 400 });
  } finally {
    await db.end();
  }
});
