import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from 'pg';

const steps = [
  'updates/20261219_voucher_limit_upgrade.sql',
  'updates/20261215_saved_voucher_wallet.sql',
  'updates/20261216_group_sale_units.sql',
  'migrations/20261218220000_order_source_channel/migration.sql',
  'migrations/20261219150000_in_app_notifications/migration.sql',
  'migrations/20261219154500_announcement_campaigns/migration.sql',
] as const;

const baseTables = ['Staff', 'Customer', 'Order', 'Promotion', 'Product', 'ProductUnit', 'GroupOrderItem'];
const transactionStatement = /^\s*(?:BEGIN|COMMIT|ROLLBACK|START TRANSACTION)\s*;/im;

function migrationBody(sql: string): string {
  // Historical scripts have their own transaction when run alone. The consolidated
  // runner owns the transaction; omit only a matched outer wrapper.
  const wrapped = /^(\s*(?:--[^\n]*(?:\n|$)\s*)*)BEGIN;\s*([\s\S]*?)\s*COMMIT;\s*$/i.exec(sql);
  const body = wrapped ? wrapped[1] + wrapped[2] : sql;
  if (transactionStatement.test(body)) throw new Error('Unexpected transaction statement in upgrade SQL.');
  return body;
}

async function main(): Promise<void> {
  const connection = process.env.DATABASE_URL?.trim();
  if (!connection) throw new Error('Thiếu DATABASE_URL. Chưa cập nhật DB.');
  const target = new URL(connection);
  if (!['postgres:', 'postgresql:'].includes(target.protocol) || !target.pathname.slice(1)
      || (target.searchParams.has('schema') && target.searchParams.get('schema') !== 'public')) {
    throw new Error('Cần DATABASE_URL PostgreSQL có tên DB và dùng schema public.');
  }
  const batches = steps.map(step => ({ step, sql: migrationBody(readFileSync(resolve(__dirname, step), 'utf8')) }));
  const expected = decodeURIComponent(target.pathname.slice(1));
  const db = new Client({ connectionString: connection, connectionTimeoutMillis: 5000 });
  let begun = false;
  let current = 'kiểm tra DB đích';

  try {
    await db.connect();
    await db.query('BEGIN');
    begun = true;
    await db.query("SET LOCAL search_path TO public; SET LOCAL lock_timeout = '5s'");
    const { rows: [info] } = await db.query(
      "SELECT current_database() AS name, current_setting('server_encoding') AS encoding");
    if (info.name !== expected || info.encoding !== 'UTF8') throw new Error('DB đích hoặc encoding không khớp.');
    const { rows: [guard] } = await db.query(
      'SELECT bool_and(to_regclass(format(\'public.%I\', name)) IS NOT NULL) AS valid FROM unnest($1::text[]) AS t(name)',
      [baseTables]);
    if (!guard.valid) throw new Error('Không nhận ra schema DOP Mart đang dùng. Không tự tạo hoặc nạp lại DB.');
    const { rows: [lock] } = await db.query('SELECT pg_try_advisory_xact_lock(742019, 30) AS held');
    if (!lock.held) throw new Error('Đang có phiên cập nhật hoặc reset khác. Hãy đợi rồi chạy lại.');
    console.log('Đang nâng cấp schema DOP Mart:', info.name);

    for (const { step, sql } of batches) {
      current = step;
      await db.query(sql);
    }

    current = 'đối chiếu schema';
    await db.query(`
      SELECT "quantityLimit" FROM "Promotion" LIMIT 0;
      SELECT "sourceChannel" FROM "Order" LIMIT 0;
      SELECT "unitId" FROM "GroupOrderItem" LIMIT 0;
      SELECT "customerId","promotionCode" FROM "SavedVoucher" LIMIT 0;
      SELECT "campaignId","customerId","readAt" FROM "CustomerNotification" LIMIT 0;
      SELECT "createdAt" FROM "StaffNotification" LIMIT 0;
      SELECT "notificationId","staffId" FROM "StaffNotificationRead" LIMIT 0;
      SELECT "news","promotions" FROM "CustomerNotificationPreference" LIMIT 0;
      SELECT "revision","recipientCount" FROM "AnnouncementCampaign" LIMIT 0;
    `);
    current = 'commit';
    await db.query('COMMIT');
    begun = false;
    console.log('Đã nâng cấp schema:', info.name, '(không reset hoặc nạp seed).');
  } catch (error) {
    if (begun) await db.query('ROLLBACK').catch(() => undefined);
    throw new Error(`Nâng cấp thất bại ở bước ${current}: ${error instanceof Error ? error.message : 'lỗi PostgreSQL'}`);
  } finally {
    await db.end().catch(() => undefined);
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
