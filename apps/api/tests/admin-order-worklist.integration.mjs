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

test('explicit backlog searches all actionable orders before paging without widening the dated view', {
  skip: process.env.DOP_QA_ORDER_WORKLIST !== '1',
}, async () => {
  const db = new PrismaClient();
  const marker = 'qa-backlog-' + randomUUID();
  const rollback = new Error('rollback backlog fixture');
  try {
    const [target] = await db.$queryRaw`SELECT current_database() as name, inet_server_addr()::text as ip`;
    assert.match(target.name, /^dopmart_qa_/);
    assert.match(target.ip, /^(127\.0\.0\.1|::1)(\/32|\/128)?$/);
    await assert.rejects(db.$transaction(async tx => {
      const customer = await tx.customer.findFirstOrThrow();
      const now = Date.now();
      const days = 86_400_000;
      const old = now - 45 * days;
      const q = marker + ' Do Anh';
      const orderId = suffix => marker + '-' + suffix;
      const order = (suffix, status, total, createdAt, suffixName = 'Đỗ Ánh') => ({
        id: orderId(suffix), customerId: customer.id, recipient: marker + ' ' + suffixName,
        status, total, createdAt: new Date(createdAt),
      });
      await tx.order.createMany({
        data: [
          ...Array.from({ length: 24 }, (_, i) =>
            order(i, i < 8 ? 'pending' : i < 16 ? 'confirmed' : 'shipping', (i + 1) * 1000, old + i)),
          order('recent', 'shipping', 800, now - 60_000),
          order('completed', 'completed', 1100, old + 90),
          order('cancelled', 'cancelled', 1200, old + 100),
          order('future', 'pending', 1300, now + days),
          order('other', 'pending', 1400, old + 110, 'Khách khác'),
        ],
      });
      await tx.groupOrder.createMany({
        data: [3, 13, 23].map(i => ({
          id: orderId('group-' + i), inviteCode: orderId('invite-' + i),
          name: 'QA nhóm', ownerId: customer.id, status: 'ORDERED',
          expiresAt: new Date(now + days), orderId: orderId(i),
        })),
      });
      const readFixture = () => tx.order.findMany({
        where: { id: { startsWith: marker } }, orderBy: { id: 'asc' },
      });
      const before = await readFixture();

      // The recent period stays recent (even with an upper bound after now);
      // only its sibling preview count covers older actionable rows.
      const period = {
        from: new Date(now - 30 * days).toISOString(), to: new Date(now + 2 * days).toISOString(), q,
      };
      const recent = await loadAdminOrderWorklist(tx, period);
      assert.deepEqual(recent.rows.map(x => x.id), [orderId('recent')]);
      assert.equal(recent.scopeTotal, 1);
      assert.equal(recent.total, 1);
      assert.equal(recent.filteredTotal, '800');
      assert.equal(recent.backlogCount, 25);
      const recentClosed = await loadAdminOrderWorklist(tx, { ...period, scope: 'period', status: 'completed' });
      assert.equal(recentClosed.total, 0);
      assert.equal(recentClosed.backlogCount, 25);
      const recentApp = await loadAdminOrderWorklist(tx, { ...period, channel: 'app' });
      assert.equal(recentApp.total, 0);
      assert.equal(recentApp.backlogCount, 3);
      assert.equal((await loadAdminOrderWorklist(tx, { ...period, channel: 'unknown' })).backlogCount, 22);

      const backlog = { scope: 'backlog', q };
      const all = await loadAdminOrderWorklist(tx, backlog);
      assert.equal(all.scopeTotal, 25);
      assert.equal(all.backlogCount, 25);
      assert.equal(all.total, 25);
      assert.deepEqual(all.counts, { pending: 8, confirmed: 8, shipping: 9, cancelled: 0, completed: 0 });
      assert.equal(all.filteredTotal, '300800');
      assert.equal(all.totalPages, 2);
      assert.deepEqual(all.rows.map(x => x.id), [
        ...Array.from({ length: 20 }, (_, i) => orderId(i)),
      ]);
      const later = await loadAdminOrderWorklist(tx, { ...backlog, page: '99' });
      assert.equal(later.page, 2);
      assert.deepEqual(later.rows.map(x => x.id), [20, 21, 22, 23, 'recent'].map(orderId));

      // A new pending order still precedes the oldest confirmed/shipping order only
      // in the opt-in dashboard sort. Default chronological pagination is unchanged.
      await tx.order.update({ where: { id: orderId(7) }, data: { createdAt: new Date(now - 120_000) } });
      const priority = await loadAdminOrderWorklist(tx, { ...backlog, sort: 'priority' });
      assert.equal(priority.total, all.total);
      assert.deepEqual(priority.rows.slice(0, 9).map(x => x.id), [0, 1, 2, 3, 4, 5, 6, 7, 8].map(orderId));
      assert.deepEqual((await loadAdminOrderWorklist(tx, backlog)).rows.slice(6, 9).map(x => x.id), [6, 8, 9].map(orderId));
      await tx.order.update({ where: { id: orderId(7) }, data: { createdAt: new Date(old + 7) } });
      await assert.rejects(loadAdminOrderWorklist(tx, { ...period, sort: 'priority' }), { status: 400 });
      await assert.rejects(loadAdminOrderWorklist(tx, { ...backlog, sort: 'unknown' }), { status: 400 });

      const app = await loadAdminOrderWorklist(tx, { ...backlog, channel: 'app' });
      assert.equal(app.scopeTotal, 3);
      assert.deepEqual(app.rows.map(x => x.id), [3, 13, 23].map(orderId));
      assert.equal(app.filteredTotal, '42000');
      const confirmed = await loadAdminOrderWorklist(tx, { ...backlog, channel: 'app', status: 'confirmed' });
      assert.equal(confirmed.scopeTotal, 3);
      assert.equal(confirmed.total, 1);
      assert.equal(confirmed.filteredTotal, '14000');
      assert.deepEqual(confirmed.rows.map(x => x.id), [orderId(13)]);
      const closed = await loadAdminOrderWorklist(tx, { ...backlog, status: 'completed' });
      assert.equal(closed.scopeTotal, 25);
      assert.equal(closed.total, 0);
      assert.equal(closed.filteredTotal, '0');
      assert.deepEqual(closed.rows, []);
      assert.equal((await loadAdminOrderWorklist(tx, { ...backlog, q: orderId('future') })).scopeTotal, 0);
      assert.equal((await loadAdminOrderWorklist(tx, { ...backlog, q: orderId('cancelled') })).scopeTotal, 0);
      assert.equal((await loadAdminOrderWorklist(tx, { ...backlog, channel: 'counter' })).scopeTotal, 0);
      assert.deepEqual(
        (await loadAdminOrderWorklist(tx, { ...backlog, q: orderId(0) })).rows.map(x => x.id),
        [orderId(0)],
      );

      await tx.$executeRaw`SET LOCAL TIME ZONE 'Asia/Ho_Chi_Minh'`;
      const local = await loadAdminOrderWorklist(tx, backlog);
      assert.equal(local.total, all.total);
      assert.deepEqual(local.rows.map(x => x.id), all.rows.map(x => x.id));
      for (const input of [
        { ...period, scope: 'older' }, { ...period, scope: null }, { ...backlog, scope: ['backlog','period'] },
        { ...backlog, from: period.from }, { ...backlog, to: period.to },
        { ...backlog, status: 'incomplete' }, { ...backlog, channel: 'missing' },
      ]) {
        await assert.rejects(loadAdminOrderWorklist(tx, input), { status: 400 });
      }
      assert.deepEqual(await readFixture(), before);
      throw rollback;
    }, { isolationLevel: 'RepeatableRead', timeout: 15_000 }), err => err === rollback);
    assert.equal(await db.order.count({ where: { id: { startsWith: marker } } }), 0);
  } finally {
    await db.$disconnect();
  }
});
