// Run against a seeded, disposable PostgreSQL database. All test writes are rolled back.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import { loadAdminOrderWorklist } from '../dist/src/admin-order-worklist.js';

test('Admin worklist filters and totals before paging, not after a 100-row cap', {
  skip: process.env.DOP_QA_ORDER_WORKLIST !== '1',
}, async () => {
  const db = new PrismaClient();
  const marker = 'qa-worklist-' + randomUUID();
  const rollback = new Error('rollback test data');
  try {
    const [target] = await db.$queryRaw`SELECT current_database() as name, inet_server_addr()::text as ip`;
    assert.match(target.name, /^dopmart_qa_/);
    assert.match(target.ip, /^(127\.0\.0\.1|::1)(\/32|\/128)?$/);
    await assert.rejects(db.$transaction(async tx => {
      const customer = await tx.customer.findFirstOrThrow();
      const timestamp = Date.now() - 3_600_000;
      const from = new Date(timestamp - 10_000).toISOString();
      const to = new Date(timestamp + 10_000).toISOString();
      await tx.order.createMany({
        data: Array.from({ length: 110 }, (_, i) => ({
          id: marker + '-' + i, customerId: customer.id,
          recipient: marker + ' Đỗ Ánh', total: 10_000,
          status: i < 5 ? 'cancelled' : i < 10 ? 'pending' : 'completed',
          createdAt: new Date(timestamp + i * 5),
        })),
      });
      const q = { from, to, q: marker + ' Do Anh', channel: 'unknown' };
      const all = await loadAdminOrderWorklist(tx, q);
      assert.equal(all.scopeTotal, 110);
      assert.equal(all.total, 110);
      assert.equal(all.counts.completed, 100);
      assert.equal(all.counts.pending, 5);
      assert.equal(all.counts.cancelled, 5);
      assert.equal(all.filteredTotal, '1050000');
      assert.equal(all.rows.length, 20);
      assert.equal(all.rows[0].id, marker + '-109');
      assert.equal(all.totalPages, 6);
      await tx.$executeRaw`SET LOCAL TIME ZONE 'Asia/Ho_Chi_Minh'`;
      const localClock = await loadAdminOrderWorklist(tx, q);
      assert.equal(localClock.total, all.total);
      assert.equal(localClock.filteredTotal, all.filteredTotal);
      const last = await loadAdminOrderWorklist(tx, { ...q, page: '99' });
      assert.equal(last.page, 6);
      assert.equal(last.rows.at(-1).id, marker + '-0');
      const older = await loadAdminOrderWorklist(tx, { ...q, q: marker + '-0' });
      assert.deepEqual(older.rows.map(x => x.id), [marker + '-0']);
      const cancelled = await loadAdminOrderWorklist(tx, { ...q, status: 'cancelled' });
      assert.equal(cancelled.total, 5);
      assert.equal(cancelled.scopeTotal, 110);
      assert.equal(cancelled.filteredTotal, '0');
      assert.equal((await loadAdminOrderWorklist(tx, { ...q, channel: 'app' })).total, 0);
      assert.equal((await loadAdminOrderWorklist(tx, { ...q, q: '%' })).total, 0);
      await assert.rejects(loadAdminOrderWorklist(tx, { ...q, from: 'invalid' }), { status: 400 });
      throw rollback;
    }, { isolationLevel: 'RepeatableRead', timeout: 15_000 }), (err) => err === rollback);
  } finally {
    await db.$disconnect();
  }
});
