// Run after npm run build -w @dopmart/api. No DB is accessed: the controller runs with query doubles.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ContentAdminController } from '../dist/src/content.controller.js';

const from = '2026-12-15T17:00:00.000Z', to = '2026-12-16T17:00:00.000Z';
const completion = new Date('2026-12-15T17:05:00.000Z');

function fixture(cost = 32_000) {
  const next = {
    id: 'new-completed',
    createdAt: new Date('2026-12-15T16:59:00Z'), completedAt: completion,
    promotionCode: '=unsafe,code', subtotal: 100_000, merchandiseDiscount: 20_000,
    shippingFee: 15_000, shippingDiscount: 10_000, total: 85_000,
    cost: cost === null ? null : BigInt(cost * 2),
    originalCost: cost === null ? null : BigInt(cost * 2), costAdjustment: 0n,
  };
  const calls = { completed: [], transactions: [], sql: [] };
  const db = {
    $transaction: (ops, options) => {
      calls.transactions.push(options.isolationLevel);
      return Promise.all(ops);
    },
    product: { count: async () => 1 }, customer: { count: async () => 1 },
    $queryRaw: async (strings, ...args) => {
      calls.sql.push(args);
      for (const arg of args) if (arg && typeof arg === 'object' && "sql" in arg && arg.sql.startsWith("o.status='completed'")) calls.completed.push(arg);
      return strings[0].includes('SELECT count(*)::int') ? [{count:0}] : [next];
    },
  };
  return { api: new ContentAdminController(db), calls };
}

test('completed-date revenue, COGS and chart reconcile independently of order creation and shipping', async () => {
  const { api, calls } = fixture();
  const data = await api.dashboard(from, to, from, to);
  assert.equal(data.ordersCreatedInPeriod, 0);
  assert.equal(data.completedOrders, 1);
  assert.equal(data.completedOrderRevenue, 85_000);
  assert.equal(data.completedOrderShippingCollected, 5_000);
  assert.equal(data.completedOrderNetMerchandiseRevenue, 80_000);
  assert.equal(data.completedOrderCogs, 64_000);
  assert.equal(data.completedOrderNetProfit, 16_000);
  assert.deepEqual(data.dailyCompletedOrders, [{
    createdAt: completion.toISOString(), total: 85_000, netMerchandiseRevenue: 80_000,
  }]);
  assert.deepEqual(calls.transactions, ['RepeatableRead']);
  assert.equal(calls.completed.length, 2);
  assert(calls.completed.every(where => where.sql.includes('COALESCE(o."completedAt",o."createdAt")')
    && where.values[0].toISOString() === from && where.values[1].toISOString() === to));
});

test('financial drilldown and CSV expose exact row totals and preserve unknown cost', async () => {
  const { api, calls } = fixture(null);
  const data = await api.revenueReport(from, to, '2');
  assert.equal(data.page, 2);
  assert.equal(data.pageSize, 20);
  assert.equal(data.total, 1);
  assert.equal(data.rows[0].total, 85_000);
  assert.equal(data.rows[0].netMerchandiseRevenue, 80_000);
  assert.equal(data.rows[0].cogs, null);
  assert.equal(data.rows[0].grossProfit, null);
  assert.equal(data.summary.completedOrderCostComplete, false);
  assert.equal(data.summary.completedOrderCogs, null);
  assert.deepEqual(calls.transactions, ['RepeatableRead']);
  assert.deepEqual(calls.sql[0].find(arg=>arg?.sql?.startsWith("LIMIT")).values, [20, 20]);
  const { csv } = await api.revenueReport(from, to, undefined, 'csv');
  assert(csv.includes('"2026-12-16 00:05:00"'));
  assert(csv.includes('"\'=unsafe,code",100000,20000,80000,15000,10000,5000,85000,,'));
  assert.deepEqual(calls.sql.at(-1).some(arg=>arg?.sql?.startsWith("LIMIT")), false);
});

test('requires explicit valid date bounds, a valid page, and manager role metadata', async () => {
  const { api } = fixture();
  assert.deepEqual(Reflect.getMetadata('roles', api.revenueReport), ['SUPER_ADMIN', 'STORE_MANAGER']);
  await assert.rejects(api.revenueReport('2026-12-16T00:00:00', to), { status: 400 });
  await assert.rejects(api.revenueReport(from, from), { status: 400 });
  await assert.rejects(api.revenueReport(from, to, '0'), { status: 400 });
});
