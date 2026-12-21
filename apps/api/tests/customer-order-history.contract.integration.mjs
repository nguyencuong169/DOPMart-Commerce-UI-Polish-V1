// Build the API first: npm run build -w @dopmart/api.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ContentAdminController } from '../dist/src/content.controller.js';
import { dopOrderScope } from '../dist/src/dop-order-scope.js';

test('customer history uses DOP totals/status, parent scope, stable pagination and only summary fields', async () => {
  const rows = [{ id: 'order-2', status: 'completed', total: 32_000, createdAt: new Date() }];
  let captured, rendered, isolation;
  const controller = new ContentAdminController({
    $transaction: (fn, config) => {
      isolation=config;
      return fn({
        customer: { findUnique: async input => { captured=input; return { _count:{orders:21} }; } },
        $queryRaw: async ([body], source, id, limit, offset) => {
          rendered={body,source,id,limit,offset};
          return rows;
        },
      });
    },
  });
  assert.deepEqual(Reflect.getMetadata('roles', controller.customerOrders),
    ['SUPER_ADMIN', 'STORE_MANAGER', 'SALES_STAFF']);
  assert.deepEqual(await controller.customerOrders('cust-1', '2'), { page: 2, pageSize: 20, total: 21, rows });
  assert.deepEqual(isolation,{isolationLevel:'RepeatableRead'});
  assert.deepEqual(captured,{where:{id:'cust-1'},select:{_count:{select:{orders:{where:dopOrderScope}}}}});
  assert.match(rendered.body,/SELECT o.id, o.status, o.total, o."createdAt"/);
  assert.match(rendered.source.sql,/"SellerOrder"/);
  assert.deepEqual([rendered.id,rendered.limit,rendered.offset],['cust-1',20,20]);
});

test('customer history rejects an invalid page or missing customer', async () => {
  let calls = 0;
  const controller = new ContentAdminController({
    $transaction: fn=>fn({ customer: { findUnique: async () => { calls++; return null; } } }),
  });
  for (const invalid of ['0', '-1', '1.5', '2abc', 'Infinity', '10001']) {
    await assert.rejects(controller.customerOrders('cust-1', invalid), { status: 400 });
  }
  assert.equal(calls, 0);
  await assert.rejects(controller.customerOrders('missing'), { status: 404 });
  assert.equal(calls, 1);
});
