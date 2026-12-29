// Group cancel / leave against a disposable local database and its API.
// DOP_GROUP_CART_FIXTURE=1 DATABASE_URL=postgresql://…@127.0.0.1/dopmart_qa_… DOP_GROUP_CART_API=http://127.0.0.1:3000/api
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const database = new URL(process.env.DATABASE_URL);
assert.equal(process.env.DOP_GROUP_CART_FIXTURE, '1');
assert.equal(database.hostname, '127.0.0.1');
assert.match(database.pathname, /^\/dopmart_qa_/);
const apiBase = new URL(process.env.DOP_GROUP_CART_API);
assert.equal(apiBase.hostname, '127.0.0.1');
const routes = '/commerce/group-orders';
const product = 'sku-00355', pack = 'unit-00355-pack';

async function call(token, path, method = 'GET', body) {
  const response = await fetch(apiBase.href.replace(/\/$/, '') + path, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json().catch(() => null) };
}
async function ok(token, path, method, body) {
  const { status, data } = await call(token, path, method, body);
  assert.ok(status >= 200 && status < 300, `${method ?? 'GET'} ${path}: ${status} ${JSON.stringify(data)}`);
  return data;
}
async function customer(name) {
  const credentials = { name, email: randomUUID() + '@example.test', password: 'fixture-' + randomUUID() };
  await ok(null, '/customer/register', 'POST', credentials);
  return (await ok(null, '/customer/login', 'POST', credentials)).token;
}
const add = (token, id, quantity) => ok(token, `${routes}/${id}/items/${product}`, 'PUT', { quantity, unitId: pack });
const group = (token, id) => ok(token, `${routes}/${id}`);

const owner = await customer('Trưởng nhóm hủy'), member = await customer('Thành viên rời'), idle = await customer('Thành viên chưa chốt');
const join = async (token, g) => ok(token, routes + '/join', 'POST', { inviteCode: g.inviteCode });

// 1. A member leaves: their lines go, the group stays open for the rest.
let g = await ok(owner, routes, 'POST', { name: "Nhóm kiểm thử hủy", durationMinutes: 30 });
await join(member, g);
await add(member, g.id, 1);
assert.equal((await call(member, `${routes}/${g.id}/cancel`, 'POST')).status, 403, 'members cannot cancel');
assert.equal((await call(owner, `${routes}/${g.id}/leave`, 'POST')).status, 409, 'owner cannot leave');
assert.deepEqual(await ok(member, `${routes}/${g.id}/leave`, 'POST'), { ok: true, left: true });
assert.deepEqual(await ok(member, `${routes}/${g.id}/leave`, 'POST'), { ok: true, left: false }, 'leave is idempotent');
let view = await group(owner, g.id);
assert.equal(view.status, 'OPEN');
assert.equal(view.members.length, 1);
assert.equal(view.itemCount ?? view.items?.length ?? 0, 0);
assert.equal((await call(member, `${routes}/${g.id}/items/${product}`, 'PUT', { quantity: 1, unitId: pack })).status, 403, 'left member cannot edit');

// 2. An idle member no longer blocks the lock: leaving locks a group whose other members are ready.
g = await ok(owner, routes, 'POST', { name: "Nhóm kiểm thử hủy", durationMinutes: 30 });
await join(member, g); await join(idle, g);
await add(member, g.id, 1);
await ok(member, `${routes}/${g.id}/ready`, 'POST');
await ok(owner, `${routes}/${g.id}/ready`, 'POST');
assert.equal((await group(owner, g.id)).status, 'OPEN');
await ok(idle, `${routes}/${g.id}/leave`, 'POST');
assert.equal((await group(owner, g.id)).status, 'LOCKED');
assert.equal((await call(member, `${routes}/${g.id}/leave`, 'POST')).status, 409, 'cannot leave a locked group');

// 3. The owner cancels a locked group; it becomes terminal and read-only, and every
//    member's group basket is deleted (nothing moves into personal carts).
const memberCartBefore = await ok(member, '/commerce/cart');
view = await ok(owner, `${routes}/${g.id}/cancel`, 'POST');
assert.equal(view.status, 'CANCELLED');
assert.equal(view.itemCount ?? 0, 0);
assert.ok(view.members.every(m => m.items.length === 0), 'group baskets emptied');
assert.deepEqual(await ok(member, '/commerce/cart'), memberCartBefore, 'member personal cart untouched');
assert.equal((await ok(owner, `${routes}/${g.id}/cancel`, 'POST')).status, 'CANCELLED', 'cancel is idempotent');
assert.equal((await call(owner, `${routes}/${g.id}/quote`, 'POST', {})).status, 409, 'no checkout after cancel');
assert.equal((await call(owner, `${routes}/${g.id}/extend`, 'POST', { minutes: 15 })).status, 409, 'no extend after cancel');
assert.equal((await call(idle, routes + '/join', 'POST', { inviteCode: g.inviteCode })).status, 409, 'no join after cancel');
assert.equal((await group(member, g.id)).status, 'CANCELLED', 'members see the cancelled state');

// 4. An open group with a copied owner cart: cancelling leaves the personal cart untouched.
await ok(owner, '/commerce/cart/' + product, 'PUT', { quantity: 1, unitId: pack });
const before = await ok(owner, '/commerce/cart');
g = await ok(owner, routes, 'POST', { name: "Nhóm kiểm thử hết hạn", durationMinutes: 15 });
assert.equal((await ok(owner, `${routes}/${g.id}/cancel`, 'POST')).status, 'CANCELLED');
assert.deepEqual((await ok(owner, '/commerce/cart')).map(i => [i.productId, i.unitId, i.quantity]),
  before.map(i => [i.productId, i.unitId, i.quantity]));
assert.equal((await call(owner, `${routes}/${g.id}/items/${product}`, 'PUT', { quantity: 2, unitId: pack })).status, 409);

// 5. The owner removes an idle member: their items go, and the ready members' group locks.
g = await ok(owner, routes, 'POST', { name: "Nhóm kiểm thử hủy", durationMinutes: 30 });
await join(member, g); await join(idle, g);
await add(member, g.id, 1); await add(idle, g.id, 1);
await ok(member, `${routes}/${g.id}/ready`, 'POST');
await ok(owner, `${routes}/${g.id}/ready`, 'POST');
const idleId = (await group(owner, g.id)).members.find(m => m.customer.name === 'Thành viên chưa chốt').id;
const ownerId = (await group(owner, g.id)).members.find(m => m.isMe).id;
assert.equal((await call(member, `${routes}/${g.id}/members/${idleId}`, 'DELETE')).status, 403, 'only the owner removes');
assert.equal((await call(owner, `${routes}/${g.id}/members/${ownerId}`, 'DELETE')).status, 409, 'owner cannot remove self');
view = await ok(owner, `${routes}/${g.id}/members/${idleId}`, 'DELETE');
assert.equal(view.status, 'LOCKED');
assert.equal(view.members.length, 2);
assert.equal((await ok(owner, `${routes}/${g.id}/members/${idleId}`, 'DELETE')).members.length, 2, 'remove is idempotent');
assert.equal((await call(idle, `${routes}/${g.id}/items/${product}`, 'PUT', { quantity: 1, unitId: pack })).status, 409, 'removed member cannot edit a locked group');

console.log('PASS group cancel/leave/remove: member leave + idempotence, idle member unblocks lock, owner-only cancel, terminal state, personal cart kept, owner removes idle member');
