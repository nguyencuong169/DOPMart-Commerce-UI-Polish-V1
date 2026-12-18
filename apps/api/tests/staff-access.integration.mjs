// Run against a freshly seeded, disposable PostgreSQL database with its local API.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

assert.equal(process.env.DOP_STAFF_ACCESS_FIXTURE, '1');
const database = new URL(process.env.DATABASE_URL);
assert.equal(database.hostname, '127.0.0.1');
assert.match(database.pathname, /^\/dopmart_qa_/);
const api = new URL(process.env.DOP_STAFF_ACCESS_API);
assert.equal(api.hostname, '127.0.0.1');
assert.ok(process.env.QA_PASSWORD);

async function request(path, { method = 'GET', body, token, status = 200 } = {}) {
  const response = await fetch(api.href.replace(/\/$/, '') + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  assert.equal(response.status, status, `${method} ${path}`);
  return response.json();
}

const db = new pg.Client({ connectionString: database.href });
await db.connect();
try {
  const { accessToken: token } = await request('/auth/login', {
    method: 'POST', status: 201,
    body: { email: 'tu.anh.admin@dopmart.vn', password: process.env.QA_PASSWORD },
  });
  const password = 'fixture-' + randomUUID();
  const email = 'staff-' + randomUUID() + '@example.test';
  const original = { role: 'SALES_STAFF', active: true };
  const staff = await request('/admin/staff', {
    method: 'POST', status: 201, token, body: { name: 'Nhân viên kiểm thử', email, role: original.role, password },
  });
  const { accessToken: session } = await request('/auth/login', {
    method: 'POST', status: 201, body: { email, password },
  });
  const path = '/admin/staff/' + staff.id;
  const auditCount = async () => Number((await db.query(
    'SELECT count(*) FROM "AuditLog" WHERE action=$1', ['STAFF_ACCESS:' + staff.id],
  )).rows[0].count);

  const noOp = await request(path, { method: 'PATCH', token, body: original });
  assert.deepEqual(noOp, staff);
  assert.equal(await auditCount(), 0);
  await request('/auth/session', { token: session });

  const next = { role: 'WAREHOUSE_STAFF', active: true };
  const updated = await request(path, { method: 'PATCH', token, body: next });
  assert.equal(updated.role, next.role);
  await request('/auth/session', { token: session, status: 401 });
  assert.equal(await auditCount(), 1);

  await request(path, { method: 'PATCH', token, body: next });
  assert.equal(await auditCount(), 1, 'replaying the update does not write another audit');
} finally {
  await db.end();
}
console.log('Staff access: no-op preserved the active session and audit count; actual change revoked session once.');
