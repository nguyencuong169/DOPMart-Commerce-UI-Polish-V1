import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { hashPassword } from '../src/security';
import { ensureSetupClient } from './setup-client';

const TARGET_DB_NAME = 'dopmart-production';
const PROD_MARKER = 'DOP Mart production pilot database';

const PRODUCTION_ACCOUNTS = [
  { kind: 'Admin', role: 'SUPER_ADMIN',   name: 'dop_admin',    email: 'dop_admin@dopmart.vn' },
  { kind: 'Admin', role: 'STORE_MANAGER', name: 'DOP_CuongNH',  email: 'dop_cuongnh@dopmart.vn' },
  { kind: 'Admin', role: 'STORE_MANAGER', name: 'DOP_AnhNTT',   email: 'dop_anhntt@dopmart.vn' },
  { kind: 'Admin', role: 'STORE_MANAGER', name: 'DOP_AnhLTN',   email: 'dop_anhltn@dopmart.vn' },
  { kind: 'User',  role: 'CUSTOMER',      name: 'CuongNH_user', email: 'cuongnh_user@dopmart.vn' },
  { kind: 'User',  role: 'CUSTOMER',      name: 'AnhNTT_user',  email: 'anhntt_user@dopmart.vn' },
  { kind: 'User',  role: 'CUSTOMER',      name: 'AnhLTN_user',  email: 'anhltn_user@dopmart.vn' },
] as const;

function quoteIdent(ident: string): string {
  return `"${ident.replaceAll('"', '""')}"`;
}

// An explicit admin URL may only create the intended database on the same server.
// Reject routing/identity overrides in query parameters; keep TLS configuration supported.
const connectionOptions = new Set(['schema', 'ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'uselibpqcompat', 'application_name', 'connect_timeout']);
function parseConnection(raw: string, label: string): URL {
  let parsed: URL;
  try { parsed = new URL(raw); } catch { throw new Error(`${label} phải là URL PostgreSQL hợp lệ.`); }
  if (!['postgresql:', 'postgres:'].includes(parsed.protocol) || !parsed.hostname || !parsed.username || parsed.hash)
    throw new Error(`${label} phải có host và tài khoản PostgreSQL rõ ràng.`);
  for (const [key, value] of parsed.searchParams) {
    if (!connectionOptions.has(key) || (key === 'schema' && value !== 'public'))
      throw new Error(`${label} có tham số kết nối không được hỗ trợ hoặc schema khác public.`);
  }
  return parsed;
}

function getAdminUrlArg(): string | undefined {
  const args = process.argv.slice(2);
  const inline = args.filter(a => a.startsWith('--admin-url='));
  const separated = args.filter(a => a === '--admin-url');
  if (inline.length + separated.length > 1) throw new Error('Chỉ cung cấp một tham số --admin-url.');
  if (inline.length || separated.length) {
    const value = (inline.length ? inline[0].slice('--admin-url='.length) : args[args.indexOf('--admin-url') + 1])?.trim();
    if (!value || value.startsWith('--')) throw new Error('Thiếu URL PostgreSQL cho --admin-url.');
    return value;
  }
  return process.env.DATABASE_ADMIN_URL?.trim() || undefined;
}

function buildProductionUrl(rawUrl: string | undefined) {
  const base = rawUrl?.trim();
  if (!base) {
    throw new Error('DATABASE_URL (hoặc DATABASE_URL_PRODUCTION) chưa được cấu hình trong apps/api/.env');
  }
  const parsed = parseConnection(base, 'DATABASE_URL');
  const targetName = TARGET_DB_NAME;
  if (process.env.DOPMART_PROD_DB_NAME?.trim() && process.env.DOPMART_PROD_DB_NAME.trim() !== targetName)
    throw new Error('Production setup chỉ chấp nhận database dopmart-production.');
  if (process.env.DATABASE_URL_PRODUCTION?.trim()) {
    if (decodeURIComponent(parsed.pathname.slice(1)) !== targetName)
      throw new Error('DATABASE_URL_PRODUCTION phải trỏ đúng database dopmart-production.');
  } else if (!['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)) {
    throw new Error('Phải cấu hình DATABASE_URL_PRODUCTION rõ ràng khi dùng PostgreSQL từ xa.');
  }
  parsed.pathname = `/${encodeURIComponent(targetName)}`;
  if (!parsed.searchParams.has('schema')) parsed.searchParams.set('schema', 'public');
  return { url: parsed.href, dbName: targetName, appUser: decodeURIComponent(parsed.username), host: parsed.hostname, port: parsed.port || '5432' };
}

type ProductionTarget = ReturnType<typeof buildProductionUrl>;
function validateAdminUrl(raw: string | undefined, target: ProductionTarget): string | undefined {
  if (!raw) return undefined;
  const admin = parseConnection(raw, 'DATABASE_ADMIN_URL');
  if (admin.hostname.toLowerCase() !== target.host.toLowerCase() || (admin.port || '5432') !== target.port)
    throw new Error('DATABASE_ADMIN_URL phải cùng host và port với DATABASE_URL_PRODUCTION.');
  if (admin.pathname !== '/postgres') throw new Error('DATABASE_ADMIN_URL phải trỏ tới database quản trị postgres.');
  return admin.href;
}

function dbClient(connectionString: string) {
  return new Client({ connectionString, connectionTimeoutMillis: 8000 });
}

async function createDatabaseWithUrl(rawUrl: string, target: ProductionTarget) {
  const admin = new URL(rawUrl);
  admin.pathname = '/postgres';
  const server = dbClient(admin.href);
  try {
    await server.connect();
    try {
      await server.query(`CREATE DATABASE ${quoteIdent(target.dbName)} WITH OWNER = ${quoteIdent(target.appUser)} ENCODING 'UTF8' TEMPLATE template0`);
      console.log(`Đã tạo database mới: ${target.dbName}`);
    } catch (error) {
      // A concurrent creator is allowed; the application connection verifies ownership before seeding.
      if ((error as { code?: string }).code !== '42P04') throw error;
    }
  } finally {
    await server.end();
  }
}

function tryCreateDatabaseViaLocalPsql(target: ProductionTarget): boolean {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(target.host.toLowerCase())) return false;
  // Never infer a different cluster from a Unix socket or invoke sudo. Use only
  // the explicitly configured host/port and existing noninteractive psql credentials.
  const host = target.host.replace(/^\[|\]$/g, '');
  const sql = `CREATE DATABASE ${quoteIdent(target.dbName)} WITH OWNER = ${quoteIdent(target.appUser)} ENCODING 'UTF8' TEMPLATE template0;`;
  try {
    execFileSync('psql', ['-X', '-w', '-U', 'postgres', '-h', host, '-p', target.port, '-v', 'ON_ERROR_STOP=1', '-d', 'postgres', '-c', sql], { stdio: 'pipe', timeout: 8000 });
    console.log(`Đã tạo database mới: ${target.dbName}`);
    return true;
  } catch { return false; }
}

async function ensureDatabaseExists(target: ProductionTarget, adminUrl?: string) {
  const probe = dbClient(target.url);
  try {
    await probe.connect();
    return probe;
  } catch (error) {
    await probe.end().catch(() => undefined);
    if ((error as { code?: string }).code !== '3D000') throw error;
  }

  if (adminUrl) {
    await createDatabaseWithUrl(adminUrl, target);
  } else {
    try {
      await createDatabaseWithUrl(target.url, target);
    } catch (error) {
      if ((error as { code?: string }).code !== '42501') throw error;
      if (!tryCreateDatabaseViaLocalPsql(target)) {
        throw new Error(
          `Role PostgreSQL chưa có quyền CREATEDB. Thêm DATABASE_ADMIN_URL (tài khoản quản trị cùng host/port, database postgres) vào apps/api/.env rồi chạy lại npm run db:setup:production, ` +
          `hoặc tạo DB trống trong pgAdmin: CREATE DATABASE ${quoteIdent(target.dbName)} WITH OWNER = ${quoteIdent(target.appUser)} ENCODING 'UTF8' TEMPLATE template0;`
        );
      }
    }
  }

  // Never seed with the privileged admin connection; verify the app role owns the DB.
  const created = dbClient(target.url);
  try { await created.connect(); return created; } catch (error) { await created.end().catch(() => undefined); throw error; }
}

function createProductionLoginReport(dbName: string) {
  const generated = PRODUCTION_ACCOUNTS.map((account) => ({
    ...account,
    password: randomBytes(24).toString('base64url'),
  }));
  const hashes = Object.fromEntries(generated.map((a) => [a.email, hashPassword(a.password)]));

  const adminRows = generated
    .filter((a) => a.kind === 'Admin')
    .map((a) => `| ${a.name} | \`${a.role}\` | \`${a.email}\` | \`${a.password}\` |`)
    .join('\n');

  const userRows = generated
    .filter((a) => a.kind === 'User')
    .map((a) => `| ${a.name} | \`${a.role}\` | \`${a.email}\` | \`${a.password}\` |`)
    .join('\n');

  const file = resolve('..', '..', 'PROD_LOGIN_ACCOUNTS.generated.md');
  const temp = resolve(`${file}.${randomUUID()}.tmp`);
  const content = [
    '# Tài khoản DOP Mart Production',
    '',
    `- Database: \`${dbName}\``,
    `- Tạo lúc: ${new Date().toISOString()}`,
    '- Lưu ý: File này đã được đưa vào `.gitignore` (không commit lên Git). Nên đổi mật khẩu sau khi bàn giao tài khoản.',
    '',
    '## Tài khoản Quản trị (Admin Portal)',
    '',
    '| Tên tài khoản | Quyền | Email đăng nhập | Password |',
    '|---|---|---|---|',
    adminRows,
    '',
    '## Tài khoản Người dùng (Storefront)',
    '',
    '| Tên tài khoản | Vai trò | Email đăng nhập | Password |',
    '|---|---|---|---|',
    userRows,
    '',
  ].join('\n');

  return {
    hashes,
    stage() { writeFileSync(temp, content, { encoding: 'utf8', mode: 0o600, flag: 'wx' }); },
    discard() { rmSync(temp, { force: true }); },
    publish() {
      renameSync(temp, file);
      console.log(`Đã xuất thông tin tài khoản Production tại: ${file}`);
    },
  };
}

async function main() {
  if (process.argv.includes('--reset') || process.env.DOPMART_CONFIRM_PROD_RESET)
    throw new Error('Không hỗ trợ reset database production. Script chỉ khởi tạo database trống.');

  const sourceUrl = process.env.DATABASE_URL_PRODUCTION?.trim() || process.env.DATABASE_URL;
  const target = buildProductionUrl(sourceUrl);
  const { dbName } = target;
  const adminUrl = validateAdminUrl(getAdminUrlArg(), target);
  ensureSetupClient();

  const ddl = readFileSync(resolve('prisma/ddl.sql'), 'utf8');
  const dml = readFileSync(resolve('prisma/dml.production.sql'), 'utf8');
  const report = createProductionLoginReport(dbName);

  const db = await ensureDatabaseExists(target, adminUrl);
  try {
    const { rows: [lock] } = await db.query('SELECT pg_try_advisory_lock(742019, 31) AS held');
    if (!lock.held) throw new Error('Một tiến trình khởi tạo dopmart-production khác đang chạy.');

    const { rows: [state] } = await db.query(`
      SELECT
        current_database() AS name,
        pg_get_userbyid(d.datdba)=current_user AS owned,
        pg_encoding_to_char(d.encoding)='UTF8' AS utf8,
        EXISTS (SELECT 1 FROM pg_namespace WHERE nspname NOT IN ('public','information_schema') AND nspname !~ '^pg_') AS custom_schemas,
        EXISTS (
          SELECT 1 FROM pg_depend p
          JOIN pg_namespace n ON n.oid = p.refobjid
          WHERE p.refclassid = 'pg_namespace'::regclass AND n.nspname = 'public'
        ) AS populated
      FROM pg_database d WHERE d.datname=current_database()
    `);
    if (state.name !== dbName || !state.owned || !state.utf8 || state.custom_schemas)
      throw new Error('Production setup yêu cầu đúng database UTF-8 do role hiện tại sở hữu và không chứa schema khác.');

    if (state.populated) {
      throw new Error(`Database "${dbName}" đã có dữ liệu; không thay đổi hoặc xóa dữ liệu hiện có.`);
    }

    await db.query('BEGIN');
    try {
      await db.query("SET LOCAL search_path TO pg_catalog; SET LOCAL lock_timeout = '5s'; SET LOCAL TIME ZONE 'UTC'");
      await db.query(`COMMENT ON SCHEMA public IS '${PROD_MARKER}'`);
      await db.query('SET LOCAL search_path TO public');
      await db.query(ddl);
      await db.query("SELECT set_config('dopmart.prod_password_hashes', $1, true)", [JSON.stringify(report.hashes)]);
      await db.query(dml);

      const { rows: [summary] } = await db.query(`
        SELECT
          (SELECT count(*)::int FROM "Category") AS categories,
          (SELECT count(*)::int FROM "Staff" WHERE active) AS active_staff,
          (SELECT count(*)::int FROM "Customer" WHERE "passwordHash" IS NOT NULL) AS customers,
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

      report.stage();
      try {
        await db.query('COMMIT');
      } catch (error) {
        report.discard();
        throw error;
      }

      report.publish();
      console.table(summary);
      console.log(`DOP Mart production DB đã sẵn sàng: ${dbName}`);
      console.log('Gợi ý: Chạy "npm run db:prod" để trỏ ứng dụng sang dopmart-production.');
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
