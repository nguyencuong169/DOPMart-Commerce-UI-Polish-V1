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
  const { accessToken: session, refreshToken: oldRefresh } = await request('/auth/login', {
    method: 'POST', status: 201, body: { email, password },
  });
  const path = '/admin/staff/' + staff.id;
  const auditCount = async () => Number((await db.query(
    'SELECT count(*) FROM "AuditLog" WHERE action=$1', ['STAFF_ACCESS:' + staff.id],
  )).rows[0].count);

  await request('/admin/customers/worklist', { token: session });
  await request('/admin/staff', { token: session, status: 403 });
  const self = await request('/auth/session', { token });
  await request('/admin/staff/' + self.id, {
    method: 'PATCH', token, status: 400,
    body: { ...original, expected: { role: self.role, active: true } },
  });
  const noOp = await request(path, { method: 'PATCH', token, body: { ...original, expected: original } });
  assert.deepEqual(noOp, staff);
  assert.equal(await auditCount(), 0);
  await request('/auth/session', { token: session });

  const next = { role: 'WAREHOUSE_STAFF', active: true };
  await request(path, { method: 'PATCH', token, body: next, status: 400 });
  const updated = await request(path, { method: 'PATCH', token, body: { ...next, expected: original } });
  assert.equal(updated.role, next.role);
  await request('/auth/session', { token: session, status: 401 });
  assert.equal(await auditCount(), 1);

  const stale = await request(path, {
    method: 'PATCH', token, body: { ...original, expected: original }, status: 409,
  });
  assert.equal(stale.code, 'STAFF_ACCESS_CHANGED');
  assert.deepEqual(await request(path, { token }), updated);
  assert.equal(await auditCount(), 1, 'rejected stale changes do not write an audit');
  await request(path, { method: 'PATCH', token, body: { ...next, expected: next } });
  assert.equal(await auditCount(), 1, 'a reviewed no-op does not write another audit');
  const login = (status = 201) => request('/auth/login', { method: 'POST', status, body: { email, password } });
  const rejectRefresh = refreshToken => request('/auth/refresh', {
    method: 'POST', status: 401, body: { refreshToken },
  });
  await rejectRefresh(oldRefresh);
  const warehouse = await login();
  await request('/admin/customers/worklist', { token: warehouse.accessToken, status: 403 });
  const locked = { ...next, active: false };
  await request(path, { method: 'PATCH', token, body: { ...locked, expected: next } });
  await request('/auth/session', { token: warehouse.accessToken, status: 401 });
  await login(401);
  await request(path, { method: 'PATCH', token, body: { ...next, expected: locked } });
  await rejectRefresh(warehouse.refreshToken);
  await request('/auth/session', { token: warehouse.accessToken, status: 401 });
  const fresh = await login();
  assert.equal((await request('/auth/session', { token: fresh.accessToken })).role, next.role);
  assert.equal(await auditCount(), 3, 'role, lock and unlock each recorded once');
  console.log('PASS staff permissions, self-edit rejection, lock, unlock, revoked refresh and fresh login');
} finally {
  await db.end();
}
console.log('Staff access: no-op preserved the active session and audit count; actual change revoked session once.');
