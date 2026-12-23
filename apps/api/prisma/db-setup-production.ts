import 'dotenv/config';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { hashPassword } from '../src/security';
import { ensureSetupClient } from './setup-client';

const TARGET_DB_NAME = 'dopmart-production';
const PROD_MARKER = 'DOP Mart production pilot database';

function buildProductionUrl(rawUrl: string | undefined): { url: string; dbName: string } {
  const base = rawUrl?.trim();
  if (!base) {
    throw new Error('DATABASE_URL (hoặc DATABASE_URL_PRODUCTION) chưa được cấu hình trong apps/api/.env');
  }
  const parsed = new URL(base);
  if (!['postgresql:', 'postgres:'].includes(parsed.protocol)) {
    throw new Error('DATABASE_URL phải là chuỗi kết nối PostgreSQL hợp lệ.');
  }
  const targetName = process.env.DOPMART_PROD_DB_NAME?.trim() || TARGET_DB_NAME;
  parsed.pathname = `/${encodeURIComponent(targetName)}`;
  if (!parsed.searchParams.has('schema')) {
    parsed.searchParams.set('schema', 'public');
  }
  return { url: parsed.href, dbName: targetName };
}

function dbClient(connectionString: string) {
  return new Client({ connectionString, connectionTimeoutMillis: 8000 });
}

async function ensureDatabaseExists(url: string, dbName: string) {
  const probe = dbClient(url);
  try {
    await probe.connect();
    return probe;
  } catch (error) {
    await probe.end().catch(() => undefined);
    if ((error as { code?: string }).code !== '3D000') throw error;
  }

  const admin = new URL(url);
  admin.pathname = '/postgres';
  const server = dbClient(admin.href);
  try {
    await server.connect();
    try {
      await server.query(`CREATE DATABASE "${dbName.replaceAll('"', '""')}" ENCODING 'UTF8' TEMPLATE template0`);
      console.log(`Đã tạo database mới: ${dbName}`);
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === '42501') {
        throw new Error(`Role PostgreSQL chưa có quyền CREATEDB. Hãy tạo DB "${dbName}" trong pgAdmin rồi chạy lại.`);
      }
      if (code !== '42P04') throw error;
    }
  } finally {
    await server.end();
  }

  const created = dbClient(url);
  await created.connect();
  return created;
}

function resolveAdminCredentials() {
  const email = (process.env.ADMIN_EMAIL || 'admin@dopmart.vn').trim().toLowerCase();
  const envPassword = process.env.ADMIN_PASSWORD?.trim();
  if (envPassword && envPassword.length >= 12) {
    return { email, password: envPassword, generated: false };
  }
  return {
    email,
    password: randomBytes(24).toString('base64url'),
    generated: true,
  };
}

function writeCredentialReport(dbName: string, email: string, password: string) {
  const file = resolve('..', '..', 'PROD_LOGIN_ACCOUNTS.generated.md');
  const temp = resolve(`${file}.${randomUUID()}.tmp`);
  const content = [
    '# Tài khoản quản trị DOP Mart Production (khởi tạo ban đầu)',
    '',
    `- Database: \`${dbName}\``,
    `- Tạo lúc: ${new Date().toISOString()}`,
    '- Lưu ý: File này không commit lên Git. Nên đổi mật khẩu ngay sau lần đăng nhập đầu tiên.',
    '',
    '| Vai trò | Email | Password |',
    '|---|---|---|',
    `| SUPER_ADMIN | \`${email}\` | \`${password}\` |`,
    '',
  ].join('\n');

  return {
    stage() { writeFileSync(temp, content, { encoding: 'utf8', mode: 0o600, flag: 'wx' }); },
    discard() { rmSync(temp, { force: true }); },
    publish() {
      renameSync(temp, file);
      console.log(`Đã xuất thông tin đăng nhập quản trị tại: ${file}`);
    },
  };
}

async function main() {
  const allowReset = process.argv.includes('--reset')
    || process.env.DOPMART_CONFIRM_PROD_RESET === TARGET_DB_NAME;

  const sourceUrl = process.env.DATABASE_URL_PRODUCTION || process.env.DATABASE_URL;
  const { url, dbName } = buildProductionUrl(sourceUrl);
  ensureSetupClient();

  const ddl = readFileSync(resolve('prisma/ddl.sql'), 'utf8');
  const dml = readFileSync(resolve('prisma/dml.production.sql'), 'utf8');
  const creds = resolveAdminCredentials();
  const passwordHash = hashPassword(creds.password);
  const report = creds.generated ? writeCredentialReport(dbName, creds.email, creds.password) : null;

  const db = await ensureDatabaseExists(url, dbName);
  try {
    const { rows: [lock] } = await db.query('SELECT pg_try_advisory_lock(742019, 31) AS held');
    if (!lock.held) throw new Error('Một tiến trình khởi tạo dopmart-production khác đang chạy.');

    const { rows: [state] } = await db.query(`
      SELECT
        EXISTS (
          SELECT 1 FROM pg_depend p
          JOIN pg_namespace n ON n.oid = p.refobjid
          WHERE p.refclassid = 'pg_namespace'::regclass AND n.nspname = 'public'
        ) AS populated
    `);

    if (state.populated && !allowReset) {
      throw new Error(
        `Database "${dbName}" đã có dữ liệu nên không tự động xóa. ` +
        `Nếu muốn khởi tạo lại từ đầu, chạy với --reset hoặc đặt DOPMART_CONFIRM_PROD_RESET=${dbName}.`
      );
    }

    await db.query('BEGIN');
    try {
      await db.query("SET LOCAL search_path TO pg_catalog; SET LOCAL lock_timeout = '5s'; SET LOCAL TIME ZONE 'UTC'");
      if (state.populated) {
        await db.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
      }
      await db.query(`COMMENT ON SCHEMA public IS '${PROD_MARKER}'`);
      await db.query('SET LOCAL search_path TO public');
      await db.query(ddl);
      await db.query("SELECT set_config('dopmart.prod_admin_email', $1, true)", [creds.email]);
      await db.query("SELECT set_config('dopmart.prod_admin_password_hash', $1, true)", [passwordHash]);
      await db.query(dml);

      const { rows: [summary] } = await db.query(`
        SELECT
          (SELECT count(*)::int FROM "Category") AS categories,
          (SELECT count(*)::int FROM "Staff" WHERE active) AS active_staff,
          (SELECT count(*)::int FROM "Product" WHERE active) AS products,
          (SELECT count(*)::int FROM "ProductUnit") AS product_units,
          (SELECT COALESCE(sum(quantity), 0)::int FROM "Inventory") AS total_stock_units,
          (SELECT count(*)::int FROM "StockReceipt" WHERE status = 'CONFIRMED') AS confirmed_receipts,
          (SELECT count(*)::int FROM "Promotion") AS vouchers,
          (SELECT count(*)::int FROM "Combo") AS combos
      `);

      const { rows: unbalanced } = await db.query(`
        SELECT i."productId"
        FROM "Inventory" i
        LEFT JOIN (
          SELECT "productId", sum(delta) AS moved FROM "StockMovement" GROUP BY "productId"
        ) m ON m."productId" = i."productId"
        WHERE i.quantity <> COALESCE(m.moved, 0)
      `);
      if (unbalanced.length) {
        throw new Error(`Lệch tồn kho sau khi nạp DML: ${unbalanced.map(r => r.productId).join(', ')}`);
      }

      report?.stage();
      try {
        await db.query('COMMIT');
      } catch (error) {
        report?.discard();
        throw error;
      }

      report?.publish();
      console.table(summary);
      console.log(`DOP Mart production DB đã sẵn sàng: ${dbName}`);
      console.log('Gợi ý: Chạy "npm run db:use:production" để trỏ ứng dụng sang dopmart-production.');
    } catch (error) {
      await db.query('ROLLBACK').catch(() => undefined);
      throw error;
    }
  } finally {
    await db.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
