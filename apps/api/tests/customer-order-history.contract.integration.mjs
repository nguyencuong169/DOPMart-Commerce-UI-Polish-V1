// Build the API first: npm run build -w @dopmart/api.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ContentAdminController } from '../dist/src/content.controller.js';

test('customer history is parent-scoped, stable, paginated and limited to summary fields', async () => {
  const rows = [{ id: 'order-2', status: 'completed', total: 32_000, createdAt: new Date() }];
  let captured;
  const controller = new ContentAdminController({ customer: {
    findUnique: async (input) => {
      captured = input;
      return { _count: { orders: 21 }, orders: rows };
    },
  } });
  assert.deepEqual(Reflect.getMetadata('roles', controller.customerOrders),
    ['SUPER_ADMIN', 'STORE_MANAGER', 'SALES_STAFF']);
  assert.deepEqual(await controller.customerOrders('cust-1', '2'), { page: 2, pageSize: 20, total: 21, rows });
  assert.deepEqual(captured.where, { id: 'cust-1' });
  assert.deepEqual(captured.select.orders, {
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: 20, take: 20,
    select: { id: true, status: true, total: true, createdAt: true },
  });
});

test('customer history rejects an invalid page or missing customer', async () => {
  let calls = 0;
  const controller = new ContentAdminController({ customer: { findUnique: async () => { calls++; return null; } } });
  for (const invalid of ['0', '-1', '1.5', '2abc', 'Infinity', '10001']) {
    await assert.rejects(controller.customerOrders('cust-1', invalid), { status: 400 });
  }
  assert.equal(calls, 0);
  await assert.rejects(controller.customerOrders('missing'), { status: 404 });
  assert.equal(calls, 1);
});
