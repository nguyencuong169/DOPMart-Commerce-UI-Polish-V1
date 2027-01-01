import 'dotenv/config';
import { isDeepStrictEqual } from 'node:util';
import { inspectSchema, migrate, verifyLifecycle } from './production-schema';
import { verifyMedia } from './production-media';
import { backup, compareBackup, verifyBackup, requiredDirectory } from './production-backup';
import { reconcile, snapshot } from './production-reconcile';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readdirSync, realpathSync, lstatSync, constants, copyFileSync, existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { basename, dirname, resolve } from 'node:path';
import { Client } from 'pg';
import { hashPassword, verifyPassword } from '../src/security';
import { prepareProfile } from './profile-update';
import { ensureSetupClient } from './setup-client';
import { openingCampaign } from './demo-opening-offers';
import { readDatabaseEnv, DB_PROFILE_KEY } from '../src/database-profile';

const TARGET_DB_NAME = 'dopmart-production';
const PROD_MARKER = 'DOP Mart production pilot database';

const PRODUCTION_ACCOUNTS = [
  { kind: 'Admin', id: 'prod-staff-super', role: 'SUPER_ADMIN',   name: 'DOP Mart · Quản trị hệ thống', email: 'dop_admin@dopmart.vn' },
  { kind: 'Admin', id: 'prod-staff-cuongnh', role: 'STORE_MANAGER', name: 'Hùng Cường', email: 'dop_cuongnh@dopmart.vn' },
  { kind: 'Admin', id: 'prod-staff-anhntt', role: 'STORE_MANAGER', name: 'Tú Anh', email: 'dop_anhntt@dopmart.vn' },
  { kind: 'Admin', id: 'prod-staff-anhltn', role: 'STORE_MANAGER', name: 'Ngọc Ánh', email: 'dop_anhltn@dopmart.vn' },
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
    if (parsed.searchParams.getAll(key).length !== 1) throw new Error(label+' có tham số lặp.');
    if (!connectionOptions.has(key) || (key === 'schema' && value !== 'public'))
      throw new Error(`${label} có tham số kết nối không được hỗ trợ hoặc schema khác public.`);
  }
  return parsed;
}

function getAdminUrlArg(fallback?: string): string | undefined {
  const args = process.argv.slice(2);
  const inline = args.filter(a => a.startsWith('--admin-url='));
  const separated = args.filter(a => a === '--admin-url');
  if (inline.length + separated.length > 1) throw new Error('Chỉ cung cấp một tham số --admin-url.');
  if (inline.length || separated.length) {
    const value = (inline.length ? inline[0].slice('--admin-url='.length) : args[args.indexOf('--admin-url') + 1])?.trim();
    if (!value || value.startsWith('--')) throw new Error('Thiếu URL PostgreSQL cho --admin-url.');
    return value;
  }
  return (process.env.DATABASE_ADMIN_URL ?? fallback)?.trim() || undefined;
}

function buildProductionUrl(rawUrl: string | undefined, explicitProduction: boolean) {
  const base = rawUrl?.trim();
  if (!base) {
    throw new Error('DATABASE_URL (hoặc DATABASE_URL_PRODUCTION) chưa được cấu hình trong apps/api/.env');
  }
  const parsed = parseConnection(base, 'DATABASE_URL');
  const targetName = TARGET_DB_NAME;
  if (process.env.DOPMART_PROD_DB_NAME?.trim() && process.env.DOPMART_PROD_DB_NAME.trim() !== targetName)
    throw new Error('Production setup chỉ chấp nhận database dopmart-production.');
  if (explicitProduction) {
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
    const { rows: [info] } = await server.query("SELECT current_setting('server_version_num')::int AS version, pg_is_in_recovery() AS replica");
    if (info.version < 160000 || info.replica) throw new Error('Cần PostgreSQL 16+ trên máy chính để khởi tạo DB.');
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
          `Role PostgreSQL chưa có quyền CREATEDB. Thêm DATABASE_ADMIN_URL (tài khoản quản trị cùng host/port, database postgres) vào apps/api/.env rồi chạy lại npm run db:production, ` +
          `hoặc tạo DB trống trong pgAdmin: CREATE DATABASE ${quoteIdent(target.dbName)} WITH OWNER = ${quoteIdent(target.appUser)} ENCODING 'UTF8' TEMPLATE template0;`
        );
      }
    }
  }

  // Never seed with the privileged admin connection; verify the app role owns the DB.
  const created = dbClient(target.url);
  try { await created.connect(); return created; } catch (error) { await created.end().catch(() => undefined); throw error; }
}

const loginReportFile = () => resolve('..', '..', 'PROD_LOGIN_ACCOUNTS.generated.md');
type ProductionAccount = typeof PRODUCTION_ACCOUNTS[number];
type ReportAccount = ProductionAccount & { password: string | null };
function createProductionLoginReport(dbName: string, generated: ReportAccount[] = PRODUCTION_ACCOUNTS.map(account => ({
  ...account, password: randomBytes(24).toString('base64url'),
}))) {
  const hashes = Object.fromEntries(generated.filter(a => a.password !== null).map(a => [a.email, hashPassword(a.password!)]));

  const adminRows = generated
    .filter((a) => a.kind === 'Admin')
    .map((a) => `| ${a.name} | \`${a.role}\` | \`${a.email}\` | \`${a.password ?? 'Đã có · mật khẩu không thay đổi'}\` |`)
    .join('\n');

  const userRows = generated
    .filter((a) => a.kind === 'User')
    .map((a) => `| ${a.name} | \`${a.role}\` | \`${a.email}\` | \`${a.password ?? 'Đã có · mật khẩu không thay đổi'}\` |`)
    .join('\n');

  const file = loginReportFile();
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
    '| Họ tên | Quyền | Username (email) | Password |',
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
    temp,
    archiveExisting(archiveName: string) {
      if (!existsSync(file)) return undefined;
      const backup = resolve(`${file}.${archiveName}.backup`);
      copyFileSync(file, backup, constants.COPYFILE_EXCL);
      return backup;
    },
    stage() { writeFileSync(temp, content, { encoding: 'utf8', mode: 0o600, flag: 'wx' }); },
    discard() { rmSync(temp, { force: true }); },
    publish() {
      renameSync(temp, file);
      console.log(`Đã xuất thông tin tài khoản Production tại: ${file}`);
    },
  };
}

async function stateOf(db: Client, targetName: string) {
  const { rows: [state] } = await db.query(`
    SELECT current_database() AS name,
      d.oid::text AS oid,
      pg_get_userbyid(d.datdba)=current_user AS owned,
      pg_encoding_to_char(d.encoding)='UTF8' AS utf8,
      obj_description(to_regnamespace('public'), 'pg_namespace') AS marker,
      EXISTS (SELECT 1 FROM pg_namespace WHERE nspname NOT IN ('public','information_schema') AND nspname !~ '^pg_') AS custom_schemas,
      EXISTS (SELECT 1 FROM pg_depend p JOIN pg_namespace n ON n.oid = p.refobjid
        WHERE p.refclassid = 'pg_namespace'::regclass AND n.nspname = 'public') AS populated,
      (SELECT count(*)::int FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid()) AS other_connections
    FROM pg_database d WHERE d.datname=current_database()
  `);
  if (state.name !== targetName || !state.owned || !state.utf8 || state.custom_schemas)
    throw new Error('Production setup yêu cầu đúng database UTF-8 do role hiện tại sở hữu và không chứa schema khác.');
  return state;
}

const CONFIRM_RESET = 'RESET dopmart-production';
function validateResetConfirmation() {
  // Do not accept persistent environment flags or ambiguous aliases. Automation
  // must name the production DB explicitly on the command line each time.
  if (process.argv.includes('--reset') || process.env.DOPMART_CONFIRM_PROD_RESET)
    throw new Error('Không hỗ trợ reset bằng cờ cũ hoặc biến môi trường; chạy quy trình DBA trong docs/database-workflow.md và xác nhận tại terminal.');
  const args = process.argv.slice(2).filter(a => a.startsWith('--confirm-reset'));
  if (args.length && (args.length !== 1 || args[0] !== '--confirm-reset=dopmart-production'))
    throw new Error('Xác nhận reset phải đúng --confirm-reset=dopmart-production.');
  return args.length === 1;
}

async function confirmReplacement(explicit: boolean, target: ProductionTarget) {
  if (explicit) return;
  if (!process.stdin.isTTY || !process.stdout.isTTY)
    throw new Error('Database đã có dữ liệu. Chạy lại lệnh trong terminal tương tác và nhập xác nhận RESET dopmart-production.');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    console.log(`Database đích: ${target.host}:${target.port}/${target.dbName}`);
    console.log('Tất cả đơn hàng, tồn kho, tài khoản, voucher, Rao vặt và dữ liệu phát sinh sẽ không còn trong DB hoạt động. DB cũ sẽ được lưu riêng; tài khoản seed được tạo mật khẩu mới.');
    const answer = await rl.question(`Nhập chính xác "${CONFIRM_RESET}" để tiếp tục: `);
    if (answer.trim() !== CONFIRM_RESET) throw new Error('Đã hủy reset; database cũ không thay đổi.');
  } finally { rl.close(); }
}

type LoginReport = ReturnType<typeof createProductionLoginReport>;
async function seedEmptyDatabase(db: Client, ddl: string, dml: string, report: LoginReport, mode: 'initial' | 'candidate') {
  const seeds=openingManifest(dml);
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
        (SELECT count(*)::int FROM "Combo") AS combos,
        (SELECT count(*)::int FROM "PrepaidPlan") AS prepaid_plans,
        (SELECT count(*)::int FROM "PrepaidPlan" WHERE active) AS active_prepaid_plans,
        (SELECT count(*)::int FROM "Order") AS orders,
        (SELECT count(*)::int FROM "ClassifiedPost") AS classifieds
    `);

    const { rows: seededStaff } = await db.query('SELECT id, email, name, role, active, "passwordHash" FROM "Staff"');
    for (const expected of PRODUCTION_ACCOUNTS.filter(a => a.kind === 'Admin')) {
      const row = seededStaff.find(r => r.id === expected.id);
      if (!row || row.email !== expected.email || row.name !== expected.name || row.role !== expected.role || !row.active || row.passwordHash !== report.hashes[expected.email])
        throw new Error('Tài khoản quản trị production không khớp cấu hình seed.');
    }
    const { rows: seededPlans } = await db.query('SELECT "faceValue", price, active FROM "PrepaidPlan" ORDER BY "faceValue"');
    const expectedPlans = [[100000,100000],[200000,190000],[300000,280000],[500000,470000],[1000000,950000]];
    if (seededPlans.length !== expectedPlans.length ||
        seededPlans.some((p,i) => !p.active || p.faceValue !== expectedPlans[i][0] || p.price !== expectedPlans[i][1]))
      throw new Error('Production seed phải có đủ 5 gói thẻ trả trước đang mở bán.');

    if (seededStaff.length !== 4) throw new Error('Production seed phải có đúng 4 tài khoản quản trị.');
    await verifyOpeningOffers(db,{...seeds,audits:[...seeds.combos,...seeds.promotions].map(o=>openingAudit(o.id)),skipped:[]});
    if(summary.combos!==seeds.combos.length||summary.vouchers!==seeds.promotions.length)
      throw new Error('Số bản nháp khai trương không khớp manifest.');
    const activation=await planOpeningActivation(db,seeds,{combos:[],items:[],promotions:[],audits:[],skipped:[]});
    await applyOpeningActivation(db,activation);
    await verifyOpeningActivation(db,activation);
    for(const skipped of activation.skipped) console.warn('Không kích hoạt: '+skipped);
    if(activationRequested()) console.log('Kích hoạt ưu đãi khai trương: '+activation.rows.map(r=>r.code).join(', '));


    const { rows: unbalanced } = await db.query(`
      SELECT p.id AS "productId"
      FROM "Product" p
      LEFT JOIN "Inventory" i ON i."productId" = p.id
      LEFT JOIN "StockReceipt" r ON r.reference = 'PN-PROD-OPENING-01' AND r.status = 'CONFIRMED'
      LEFT JOIN "StockReceiptItem" l ON l."receiptId" = r.id AND l."productId" = p.id
      LEFT JOIN (
        SELECT "productId", sum(delta) AS moved FROM "StockMovement" GROUP BY "productId"
      ) m ON m."productId" = p.id
      WHERE i."productId" IS NULL OR i."reservedQuantity" <> 0
         OR i.quantity IS DISTINCT FROM m.moved
         OR i.quantity IS DISTINCT FROM l.quantity::bigint * l.multiplier
    `);
    if (unbalanced.length) {
      throw new Error(`Lệch tồn kho sau khi nạp DML: ${unbalanced.map(r => r.productId).join(', ')}`);
    }

    // The approved pilot is versioned with dml.production.sql. Reject even a
    // self-consistent but incomplete opening balance before publishing anything.
    if (summary.products !== 16 || summary.product_units !== 17 ||
        summary.total_stock_units !== 66 || summary.confirmed_receipts !== 1) {
      throw new Error('DML production không khớp baseline 16 SKU, 17 quy cách, 66 đơn vị và 1 phiếu nhập.');
    }

    report.stage();
    // On first bootstrap the transaction can still roll back if publication
    // fails. A replacement must wait until the name swap to publish instead.
    let backup: string | undefined;
    if (mode === 'initial') {
      backup = report.archiveExisting('initial-' + randomUUID());
      try { report.publish(); }
      catch (error) {
        if (backup) rmSync(backup, { force: true });
        throw error;
      }
    }
    try {
      await db.query('COMMIT');
    } catch (error) {
      if (mode === 'initial') {
        // A lost response may mean the data is already committed. Keep both
        // reports until their hashes can be checked against the active DB.
        throw new Error('Chưa xác nhận được COMMIT khởi tạo. Giữ file tài khoản mới tại ' +
          loginReportFile() + (backup ? ' và file cũ tại ' + backup : '') +
          '. Kiểm tra DB trước khi sử dụng. Không chạy reset lại.');
      }
      throw error;
    }

    return summary;
  } catch (error) {
    await db.query('ROLLBACK').catch(() => undefined);
    report.discard();
    throw error;
  }
}

function maintenanceUrl(target: ProductionTarget, adminUrl?: string) {
  const url = new URL(adminUrl || target.url);
  url.pathname = '/postgres';
  return url.href;
}
function withDatabase(target: ProductionTarget, dbName: string): ProductionTarget {
  const url = new URL(target.url);
  url.pathname = `/${encodeURIComponent(dbName)}`;
  return { ...target, url: url.href, dbName };
}

async function renamePair(server: Client, oldName: string, archiveName: string, newName: string, oldOid: string, newOid: string) {
  await server.query('BEGIN');
  try {
    await server.query("SET LOCAL lock_timeout = '5s'");
    const { rows } = await server.query('SELECT datname, oid::text AS oid FROM pg_database WHERE datname = ANY($1::text[])', [[oldName, newName, archiveName]]);
    if (!rows.some(r => r.datname === oldName && r.oid === oldOid) ||
        !rows.some(r => r.datname === newName && r.oid === newOid) ||
        rows.some(r => r.datname === archiveName))
      throw new Error('Tên/OID database đã thay đổi; hủy thay thế.');
    // Both renames are transactional. If any other connection prevents a
    // rename, PostgreSQL rolls back BOTH changes; never terminate other sessions.
    await server.query(`ALTER DATABASE ${quoteIdent(oldName)} RENAME TO ${quoteIdent(archiveName)}`);
    await server.query(`ALTER DATABASE ${quoteIdent(newName)} RENAME TO ${quoteIdent(oldName)}`);
    await server.query('COMMIT');
  } catch (error) {
    await server.query('ROLLBACK').catch(() => undefined);
    throw error;
  }
}

async function replacementState(target: ProductionTarget, adminUrl: string | undefined, archiveName: string, nextName: string, oldOid: string, candidateOid: string): Promise<'original' | 'swapped' | 'unknown'> {
  const probe = dbClient(maintenanceUrl(target, adminUrl));
  try {
    await probe.connect();
    const { rows } = await probe.query('SELECT datname, oid::text AS oid FROM pg_database WHERE datname=ANY($1::text[])', [[target.dbName, archiveName, nextName]]);
    const oid = (name: string) => rows.find(row => row.datname === name)?.oid;
    if (oid(target.dbName) === oldOid && oid(nextName) === candidateOid && !oid(archiveName)) return 'original';
    if (oid(target.dbName) === candidateOid && oid(archiveName) === oldOid && !oid(nextName)) return 'swapped';
    return 'unknown';
  } catch { return 'unknown'; }
  finally { await probe.end().catch(() => undefined); }
}

async function replaceProduction(target: ProductionTarget, adminUrl: string | undefined, old: Client, oldOid: string, ddl: string, dml: string, report: LoginReport) {
  const stamp = new Date().toISOString().replace(/[^0-9]/g, '').slice(0,14) + '-' + randomBytes(4).toString('hex');
  const archiveName = `dopmart-production-backup-${stamp}`;
  const nextName = `dopmart-production-next-${stamp}`;
  const next = withDatabase(target, nextName);
  const server = dbClient(maintenanceUrl(target, adminUrl));
  let created = false, swapped = false, preserve = false, oldClosed = false, candidateOid = '', credentialBackup: string | undefined;
  try {
    await server.connect();
    const { rows: [lock] } = await server.query('SELECT pg_try_advisory_lock(742019, 32) AS held');
    if (!lock.held) throw new Error('Một tiến trình thay production khác đang chạy.');
    // Ensure the confirmed target has not changed and no other users are connected.
    const state = await stateOf(old, target.dbName);
    if (state.oid !== oldOid || state.marker !== PROD_MARKER || !state.populated)
      throw new Error('DB production không còn đúng trạng thái đã xác nhận; hủy reset.');
    if (state.other_connections) throw new Error('Dừng API và đóng các kết nối production trước khi reset. DB cũ chưa thay đổi.');

    // Create a fresh DB before changing the active database. Never seed with the
    // privileged maintenance role; verify the new DB is owned by the app role.
    await server.query(`CREATE DATABASE ${quoteIdent(nextName)} WITH OWNER = ${quoteIdent(target.appUser)} ENCODING 'UTF8' TEMPLATE template0`);
    created = true;
    const { rows: [candidateState] } = await server.query('SELECT oid::text AS oid FROM pg_database WHERE datname=$1', [nextName]);
    if (!candidateState) throw new Error('Không xác nhận được DB chuẩn bị.');
    candidateOid = candidateState.oid;
    const candidate = dbClient(next.url);
    let summary;
    try {
      await candidate.connect();
      const fresh = await stateOf(candidate, nextName);
      if (fresh.populated) throw new Error('DB mới không trống; hủy thay thế.');
      if (fresh.oid !== candidateOid) throw new Error('OID DB chuẩn bị đã thay đổi.');
      summary = await seedEmptyDatabase(candidate, ddl, dml, report, 'candidate');
    } finally { await candidate.end().catch(() => undefined); }

    credentialBackup = report.archiveExisting(archiveName);
    await old.end(); oldClosed = true;
    try { await renamePair(server, target.dbName, archiveName, nextName, oldOid, candidateOid); }
    catch (error) {
      // A network loss at COMMIT may be ambiguous. Reconnect to verify before
      // touching generated credentials or deleting the temporary DB.
      const outcome = await replacementState(target, adminUrl, archiveName, nextName, oldOid, candidateOid);
      if (outcome === 'original') throw error;
      if (outcome !== 'swapped') {
        preserve = true;
        throw new Error(`Chưa xác nhận được kết quả đổi tên DB. Giữ nguyên DB/credential đã chuẩn bị (${nextName}, ${archiveName}); không chạy reset lại trước khi kiểm tra.`);
      }
    }
    swapped = true;

    try { report.publish(); }
    catch (error) {
      // The new DB has committed but credentials could not be published.
      // Restore original names transactionally, preserving the old database.
      try {
        await renamePair(server, target.dbName, nextName, archiveName, candidateOid, oldOid);
        swapped = false;
      } catch {
        const outcome = await replacementState(target, adminUrl, archiveName, nextName, oldOid, candidateOid);
        if (outcome === 'original') swapped = false;
        else {
          preserve = true;
          throw new Error(`Không thể xuất tài khoản hoặc xác nhận hoàn tác. Giữ nguyên các DB và file tài khoản tạm; kiểm tra ${archiveName} trước khi chạy lại.`);
        }
      }
      throw error;
    }
    console.log(`DB cũ được giữ nguyên tại: ${archiveName}`);
    if (credentialBackup) console.log('File tài khoản cũ đã được lưu riêng (không commit).');
    return summary;
  } catch (error) {
    if (!swapped && !preserve) {
      report.discard();
      if (credentialBackup) rmSync(credentialBackup, { force:true });
      // Only remove our unique disposable candidate if this run created it.
      // Never FORCE and never touch the original production/archive database.
      if (created) {
        try {
          const { rows } = await server.query('SELECT oid::text AS oid FROM pg_database WHERE datname=$1', [nextName]);
          if (rows.length === 1 && candidateOid && rows[0].oid === candidateOid)
            await server.query(`DROP DATABASE ${quoteIdent(nextName)}`);
        } catch {
          console.warn(`Không dọn được DB chuẩn bị ${nextName}; DB cũ chưa bị xóa.`);
        }
      }
      if ((error as {code?:string}).code === '42501')
        throw new Error('Role thiếu quyền tạo/đổi tên DB. Cấu hình DATABASE_ADMIN_URL cùng host/port trỏ postgres. DB cũ không thay đổi.');
    }
    throw error;
  } finally {
    if (!oldClosed) await old.end().catch(() => undefined);
    await server.end().catch(() => undefined);
  }
}

// Run only the explicitly marked, allowlisted additive schema upgrade, never
// the full bootstrap DDL against a populated database.
function additiveColumnSql(ddl: string): string {
  const blocks = ddl.split('-- BEGIN PRODUCTION_ADDITIVE_COLUMNS');
  const ends = blocks[1]?.split('-- END PRODUCTION_ADDITIVE_COLUMNS');
  const statement = ends?.[0]?.trim();
  if (blocks.length !== 2 || ends?.length !== 2 ||
      statement !== 'ALTER TABLE "GroupOrder" ADD COLUMN IF NOT EXISTS "memberAllocationSnapshot" JSONB;')
    throw new Error('Khối nâng cấp cột production không hợp lệ; từ chối đồng bộ.');
  return statement;
}

// Use only the explicitly delimited, additive index section of the shared DDL.
function performanceIndexSql(ddl: string): string {
  const parts = ddl.split('-- BEGIN PRODUCTION_PERFORMANCE_INDEXES');
  const ends = parts[1]?.split('-- END PRODUCTION_PERFORMANCE_INDEXES');
  if (parts.length !== 2 || ends?.length !== 2) throw new Error('Sai ranh giới khối index production.');
  const block = ends[0].trim();
  const statements = block?.split(';').map(s => s.trim()).filter(Boolean) ?? [];
  if (statements.length !== 15 || statements.some(s => !/^CREATE INDEX IF NOT EXISTS "[A-Za-z0-9_]+" ON "[A-Za-z0-9_]+"\("[A-Za-z0-9_]+"(?:, "[A-Za-z0-9_]+")*\)$/.test(s)))
    throw new Error('Khối index production không hợp lệ; từ chối đồng bộ.');
  return statements.join(';\n') + ';';
}

function existingReportPasswords(file = loginReportFile()): Map<string, string> {
  if (!existsSync(file)) return new Map();
  if (!lstatSync(file).isFile()) throw new Error('File tài khoản không hợp lệ.');
  const result = new Map<string, string>();
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const cells = line.split('|').map(c => c.trim().replace(/^`|`$/g, ''));
    if (cells.length === 6 && cells[3]?.includes('@') && cells[4]) result.set(cells[3], cells[4]);
  }
  return result;
}

const planPrices = new Map([
  [100000, 100000],
  [200000, 190000],
  [300000, 280000],
  [500000, 470000],
  [1000000, 950000],
]);
const prepaidSeedId=(face:number)=>'prod-prepaid-'+face/1000+([500000,1000000].includes(face)?'-v2':'');
const admins = PRODUCTION_ACCOUNTS.filter((a) => a.kind === 'Admin');
type StaffRow = {
  id: string;
  email: string;
  name: string;
  role: string;
  active: boolean;
  passwordHash: string | null;
};
type PlanRow = { id: string; name: string; faceValue: number; price: number; active: boolean; created: string };

// The DML's JSON literal is the only source of campaign terms. Never rerun
// the full production seed against a live catalog, or overwrite an Admin edit.
type OpeningCombo = {
  id:string; code:string; name:string; desc:string|null; status:'paused'; quantityLimit:number;
  quantitySold:0; startDate:null; endDate:null; dailyHours:null; comboPrice:number; discountPct:number; isActive:true;
};
type OpeningItem = {id:string; comboId:string; productId:string; qty:number; discountPct:number|null};
type OpeningPromotion = {id:string; code:string; kind:'fixed'|'percent'; value:number; minimum:number;
  quantityLimit:number; active:false; startsAt:null; endsAt:null; dailyAccountGroup:string|null; accountLimit:number};
type OpeningAudit = {id:string; staffId:null; action:string};
type OpeningSeeds = {combos:OpeningCombo[];items:OpeningItem[];promotions:OpeningPromotion[]};
type OpeningPlan = OpeningSeeds & {audits:OpeningAudit[];skipped:string[]};

function openingManifest(dml:string): OpeningSeeds {
  const start='-- BEGIN OPENING_OFFERS_PRODUCTION_DML', end='-- END OPENING_OFFERS_PRODUCTION_DML';
  if (!dml.includes(start) && !dml.includes(end)) return {combos:[],items:[],promotions:[]};
  const segments=dml.split(start), parts=segments[1]?.split(end);
  const literals=parts?.[0].split('$opening_offers$');
  if (segments.length!==2 || parts?.length!==2 || literals?.length!==3)
    throw new Error('Khối manifest ưu đãi khai trương không hợp lệ.');
  const source:OpeningSeeds=JSON.parse(literals[1]);
  const {combos,items,promotions}=source;
  const keys=(record:object, expected:string[])=>Object.keys(record).sort().join(',')===expected.sort().join(',');
  const id=(v:unknown)=>typeof v==='string'&&/^prod-opening-[a-z0-9-]+$/.test(v);
  const code=(v:unknown)=>typeof v==='string'&&/^[A-Z0-9_-]{1,50}$/.test(v);
  const smallInt=(v:number,min:number,max:number)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
  const unique=(values:string[])=>new Set(values).size===values.length;
  if (!Array.isArray(combos)||!Array.isArray(items)||!Array.isArray(promotions)||
      !keys(source,['combos','items','promotions'])||
      !unique([...combos,...promotions].map(r=>r.id))||!unique(combos.map(r=>r.code))||!unique(promotions.map(r=>r.code))||
      !unique(items.map(r=>r.id))||
      combos.some(c=>!keys(c,['id','code','name','desc','status','quantityLimit','quantitySold','startDate','endDate','dailyHours','comboPrice','discountPct','isActive'])||
        !id(c.id)||!code(c.code)||typeof c.name!=='string'||!c.name.trim()||(c.desc!==null&&typeof c.desc!=='string')||
        c.status!=='paused'||c.isActive!==true||c.quantitySold!==0||c.startDate!==null||c.endDate!==null||c.dailyHours!==null||
        !smallInt(c.quantityLimit,1,100000000)||!smallInt(c.comboPrice,1,2147483647)||!smallInt(c.discountPct,0,100))||
      promotions.some(p=>!keys(p,['id','code','kind','value','minimum','quantityLimit','active','startsAt','endsAt','dailyAccountGroup','accountLimit'])||
        !id(p.id)||!code(p.code)||!['fixed','percent'].includes(p.kind)||p.active!==false||
        p.startsAt!==null||p.endsAt!==null||!smallInt(p.value,1,p.kind==='percent'?100:100000000)||
        p.accountLimit!==(p.dailyAccountGroup?0:1)||
        (p.dailyAccountGroup!==null&&!/^[a-z0-9-]{1,80}$/.test(p.dailyAccountGroup))||
        !smallInt(p.minimum,0,100000000)||!smallInt(p.quantityLimit,p.dailyAccountGroup===null?1:0,100000000))||
      items.some(i=>!keys(i,['id','comboId','productId','qty','discountPct'])||
        !combos.some(c=>c.id===i.comboId)||!/^sku-[a-z0-9-]+$/.test(i.productId)||
        i.id!=='ci-'+i.comboId+'-'+i.productId||!smallInt(i.qty,1,99)||(i.discountPct!==null&&!smallInt(i.discountPct,0,100)))||
      combos.some(c=>{const lines=items.filter(i=>i.comboId===c.id);
        return lines.length<2||lines.length>4||!unique(lines.map(i=>i.productId))||(!lines.every(i=>i.discountPct===null)&&lines.some(i=>i.discountPct!==c.discountPct))}))
    throw new Error('Manifest khai trương phải chứa bản nháp hợp lệ, không kích hoạt.');
  return source;
}

function openingAudit(id:string):OpeningAudit {
  return {id:'audit-opening-seed-'+id,staffId:null,action:'OPENING_OFFER_SEEDED:'+id};
}

// Reuse the sale-unit and current catalog price contract for both draft creation
// and optional activation. Drafts can exist without available stock.
async function priceOpeningCombo(db:Client, combo:OpeningCombo, lines:OpeningItem[]) {
  const {rows}=await db.query(`SELECT p.id,u.price,u.multiplier,coalesce(inv.quantity-inv."reservedQuantity",0) AS available
    FROM public."Product" p JOIN LATERAL (SELECT price,multiplier FROM public."ProductUnit" WHERE "productId"=p.id
      AND ("isDefault" OR multiplier=1) ORDER BY "isDefault" DESC,"sortOrder",id LIMIT 1) u ON true
    LEFT JOIN public."Inventory" inv ON inv."productId"=p.id
    WHERE p.id=ANY($1::text[]) AND p.active AND p.category<>'combo' AND p."partnerStoreId" IS NULL
    AND u.multiplier=1 AND u.price>0`,[lines.map(i=>i.productId)]);
  if(rows.length!==lines.length) return {error:'thiếu SKU hoặc quy cách cơ sở hợp lệ'} as const;
  const gross=lines.reduce((sum,line)=>sum+rows.find(r=>r.id===line.productId)!.price*line.qty,0);
  const fixed=lines.every(i=>i.discountPct===null);
  if(fixed&&gross<=combo.comboPrice) return {error:'giá lẻ hiện tại không cao hơn giá combo'} as const;
  const price=fixed?combo.comboPrice:lines.reduce((sum,line)=>sum+Math.round(rows.find(r=>r.id===line.productId)!.price*line.qty*(100-line.discountPct!)/100),0);
  if(!Number.isSafeInteger(price)||price<1||price>2000000000) return {error:'giá hiện tại ngoài phạm vi hợp lệ'} as const;
  return {price,stock:lines.every(line=>rows.find(r=>r.id===line.productId)!.available>=line.qty)};
}

async function planOpeningOffers(db:Client, seeds:OpeningSeeds):Promise<OpeningPlan> {
  const plan:OpeningPlan={combos:[],items:[],promotions:[],audits:[],skipped:[]};
  if(!seeds.combos.length&&!seeds.promotions.length)return plan;
  const all=[...seeds.combos,...seeds.promotions];
  const {rows:history}=await db.query(
    'SELECT id,action FROM public."AuditLog" WHERE id=ANY($1::text[]) OR action=ANY($2::text[])',
    [all.map(o=>openingAudit(o.id).id),[...all.map(o=>openingAudit(o.id).action),...seeds.promotions.map(p=>'PROMOTION:'+p.code)]]
  );
  const recorded=(id:string)=>history.some(r=>r.id===openingAudit(id).id||r.action===openingAudit(id).action);
  for (const combo of seeds.combos) {
    if(recorded(combo.id)||(await db.query('SELECT 1 FROM public."Combo" WHERE id=$1 OR upper(code)=$2',[combo.id,combo.code])).rowCount)continue;
    const lines=seeds.items.filter(i=>i.comboId===combo.id);
    const priced=await priceOpeningCombo(db,combo,lines);
    if ('error' in priced) { plan.skipped.push(combo.code+' ('+priced.error+')'); continue; }
    const comboPrice=priced.price;
    plan.combos.push({...combo,comboPrice}); plan.items.push(...lines); plan.audits.push(openingAudit(combo.id));
  }
  for(const promotion of seeds.promotions) {
    if(recorded(promotion.id)||history.some(r=>r.action==='PROMOTION:'+promotion.code)||
      (await db.query('SELECT 1 FROM public."Promotion" WHERE id=$1 OR upper(code)=$2',[promotion.id,promotion.code])).rowCount||
      (await db.query('SELECT 1 FROM public."Order" WHERE upper("promotionCode")=$1 LIMIT 1',[promotion.code])).rowCount)continue;
    plan.promotions.push(promotion); plan.audits.push(openingAudit(promotion.id));
  }
  return plan;
}

type ActivationRow = { table:'Combo'|'Promotion'; id:string; code:string; before:Record<string,unknown>;
  after:Record<string,unknown>; audit:OpeningAudit; newlyCreated:boolean };
type ActivationPlan = { rows:ActivationRow[]; skipped:string[] };
const activationRequested = () => process.argv.includes('--opening-offers');

function activationAudit(id:string):OpeningAudit {
  return {id:'audit-opening-activated-'+id,staffId:null,action:'OPENING_OFFER_ACTIVATED:'+id};
}
// An explicit run may activate untouched canonical drafts, not overwrite seller
// or Admin changes. Once activated, the audit mark prevents a later reactivation.
async function planOpeningActivation(db:Client,seeds:OpeningSeeds,drafts:OpeningPlan):Promise<ActivationPlan> {
  const result:ActivationPlan={rows:[],skipped:[]};
  if(!activationRequested()) return result;
  const {start,end,dailyQuota}=openingCampaign;
  if(Date.now()>=Date.parse(end+'Z')) throw new Error('Chiến dịch 28–30/12/2026 đã hết hạn; không kích hoạt lại.');
  const ids=[...seeds.combos,...seeds.promotions].map(o=>o.id);
  const {rows:history}=await db.query('SELECT id,action FROM public."AuditLog" WHERE id=ANY($1::text[]) OR action=ANY($2::text[])',
    [ids.flatMap(id=>[openingAudit(id).id,activationAudit(id).id]),
      [...ids.flatMap(id=>[openingAudit(id).action,activationAudit(id).action]),...seeds.promotions.map(p=>'PROMOTION:'+p.code)]]);
  const seeded=(id:string)=>history.some(r=>r.id===openingAudit(id).id&&r.action===openingAudit(id).action);
  const activated=(id:string)=>history.some(r=>r.id===activationAudit(id).id||r.action===activationAudit(id).action);
  for(const combo of seeds.combos) {
    if(activated(combo.id)) continue;
    const fresh=drafts.combos.find(c=>c.id===combo.id);
    const existing=(await db.query(`SELECT to_jsonb(t) - 'createdAt' AS row FROM public."Combo" t WHERE id=$1`,[combo.id])).rows[0]?.row;
    // Require an original seed and exact component identity, quantities and price.
    if(!fresh&&(!seeded(combo.id)||!existing)) {result.skipped.push(combo.code+' (không có bản nháp gốc)');continue;}
    const lines=seeds.items.filter(i=>i.comboId===combo.id);
    const priced=await priceOpeningCombo(db,combo,lines);
    if('error' in priced||!priced.stock) {result.skipped.push(combo.code+' (thiếu SKU, giá hoặc tồn kho khả dụng)');continue;}
    const expected={...combo,comboPrice:priced.price};
    const components=fresh?drafts.items.filter(i=>i.comboId===combo.id):(await db.query('SELECT to_jsonb(t) AS row FROM public."ComboItem" t WHERE "comboId"=$1',[combo.id])).rows.map(r=>r.row);
    if(!isDeepStrictEqual(fresh??existing,expected)||components.length!==lines.length||
      lines.some(l=>!isDeepStrictEqual(l,components.find(c=>c.id===l.id)))) {
      result.skipped.push(combo.code+' (bản nháp đã thay đổi; giữ nguyên)');continue;
    }
    result.rows.push({table:'Combo',id:combo.id,code:combo.code,before:expected,
      after:{...expected,status:'active',startDate:start,endDate:end},audit:activationAudit(combo.id),newlyCreated:!!fresh});
  }
  for(const promotion of seeds.promotions) {
    if(activated(promotion.id)) continue;
    const fresh=drafts.promotions.find(p=>p.id===promotion.id);
    const existing=(await db.query(`SELECT jsonb_build_object('dailyAccountGroup',null,'accountLimit',0)||to_jsonb(t) AS row
      FROM public."Promotion" t WHERE id=$1`,[promotion.id])).rows[0]?.row;
    if(!fresh&&(!seeded(promotion.id)||history.some(r=>r.action==='PROMOTION:'+promotion.code)||!isDeepStrictEqual(existing,promotion)&&!isDeepStrictEqual(existing,{...promotion,accountLimit:0}))) {
      result.skipped.push(promotion.code+' (không có bản nháp gốc hoặc đã chỉnh sửa; giữ nguyên)');continue;
    }
    if((await db.query('SELECT 1 FROM public."Order" WHERE upper("promotionCode")=$1 LIMIT 1',[promotion.code])).rowCount) {
      result.skipped.push(promotion.code+' (đã được sử dụng; giữ nguyên)');continue;
    }
    const terms=fresh??existing??promotion;
    result.rows.push({table:'Promotion',id:promotion.id,code:promotion.code,before:terms,
      after:{...terms,active:true,startsAt:start,endsAt:end,quantityLimit:promotion.dailyAccountGroup?dailyQuota:promotion.quantityLimit},
      audit:activationAudit(promotion.id),newlyCreated:!!fresh});
  }
  return result;
}
async function applyOpeningActivation(db:Client,plan:ActivationPlan) {
  if(plan.rows.length&&Date.now()>=Date.parse(openingCampaign.end+'Z')) throw new Error('Chiến dịch đã hết hạn trước COMMIT.');
  for(const r of plan.rows) {
    const keys=r.table==='Combo'?['status','startDate','endDate']:['active','startsAt','endsAt','quantityLimit'];
    await db.query('UPDATE public.'+quoteIdent(r.table)+' SET '+keys.map((k,i)=>quoteIdent(k)+'=$'+(i+1)).join(',')+' WHERE id=$'+(keys.length+1),
      [...keys.map(k=>r.after[k]),r.id]);
    await db.query('INSERT INTO public."AuditLog" (id,"staffId",action) VALUES ($1,$2,$3)',Object.values(r.audit));
  }
}
async function verifyOpeningActivation(db:Client,plan:ActivationPlan) {
  for(const r of plan.rows) {
    const {rows:[found]}=await db.query(`SELECT to_jsonb(t)-'createdAt' AS row FROM public.`+quoteIdent(r.table)+' t WHERE id=$1',[r.id]);
    const {rows:[audit]}=await db.query('SELECT id,"staffId",action FROM public."AuditLog" WHERE id=$1',[r.audit.id]);
    if(!isDeepStrictEqual(found?.row,r.after)||!isDeepStrictEqual(audit,r.audit))
      throw new Error('Kích hoạt ưu đãi khai trương không khớp kế hoạch: '+r.code);
  }
}

const openingTables=(plan:OpeningPlan)=>({Combo:plan.combos,ComboItem:plan.items,Promotion:plan.promotions,AuditLog:plan.audits});
function openingExclusions(plan:OpeningPlan) {
  return Object.fromEntries(Object.entries(openingTables(plan)).map(([table,rows])=>[table,rows.map(r=>r.id)]));
}
async function applyOpeningOffers(db:Client, plan:OpeningPlan) {
  for (const [table,rows] of Object.entries(openingTables(plan))) for (const row of rows) {
    // Validated, fixed keys from the manifest; values are parameters.
    const keys=Object.keys(row);
    await db.query('INSERT INTO public.'+quoteIdent(table)+' ('+keys.map(quoteIdent).join(',')+') VALUES ('+
      keys.map((_,i)=>'$'+(i+1)).join(',')+')',Object.values(row));
  }
}
async function verifyOpeningOffers(db:Client, plan:OpeningPlan) {
  for (const [table,expected] of Object.entries(openingTables(plan))) {
    if (!expected.length) continue;
    const {rows}=await db.query('SELECT to_jsonb(t)-\'createdAt\' AS row FROM public.'+quoteIdent(table)+' t WHERE id=ANY($1::text[])',[expected.map(r=>r.id)]);
    if(rows.length!==expected.length||expected.some(r=>!isDeepStrictEqual(r,rows.find(x=>x.row.id===r.id)?.row)))
      throw new Error('Bản nháp khai trương không khớp kế hoạch: '+table);
  }
}

async function planSync(db: Client, indexSql: string, oid: string, seeds:OpeningSeeds, upgradedLegacy = false, excludeIds:Record<string,string[]> = {}) {
  const state = await stateOf(db, TARGET_DB_NAME);
  if (state.marker !== PROD_MARKER || state.oid !== oid || !state.populated)
    throw new Error('Đích production đã thay đổi.');
  const {
    rows: [info],
  } = await db.query(`SELECT current_setting('server_version_num')::int AS version,
    current_setting('TimeZone') AS zone, pg_is_in_recovery() AS replica,
    EXISTS(SELECT FROM pg_prepared_xacts WHERE database=current_database()) AS pending`);
  if (info.version < 160000 || info.replica || info.pending || !['UTC', 'Etc/UTC'].includes(info.zone))
    throw new Error('Cần PostgreSQL 16+, UTC, máy chính và không có giao dịch đang chờ COMMIT PREPARED.');
  const shape = await inspectSchema(db, indexSql);
  await reconcile(db, shape.cards, shape.costAdjustments);
  const steps: string[] = [];
  if (shape.cards === 'legacy') steps.push('Nâng vòng đời thẻ cũ, tính lại hạn yêu cầu chờ và mốc link chưa nhận');
  if (shape.cards === 'absent') steps.push('Thêm các bảng thẻ và Order.prepaidAmount=0');
  if (shape.missing.includes('Promotion.column.dailyAccountGroup')) steps.push('Thêm chính sách voucher theo tài khoản/ngày và snapshot đơn hàng');
  if(shape.missing.includes('StorefrontSettings.table.StorefrontSettings'))steps.push('Thêm cài đặt giao diện V1, mặc định 404 Lạc quầy và DOP Break Club');
  else if(shape.missing.includes('StorefrontSettings.column.giftConcept'))steps.push('Thêm tùy chọn concept Gift V1, mặc định DOP Break Club');
  if(shape.missing.includes('CustomerPasskey.table.CustomerPasskey'))steps.push('Thêm bảng Passkey và challenge; không đổi tài khoản/phiên hiện có');
  if(shape.missing.includes('CartRebuy.table.CartRebuy'))steps.push('Thêm sổ chống ghi trùng Mua lại, không thay đổi giỏ cũ');
  if(shape.missing.includes('SavedPartnerVoucher.table.SavedPartnerVoucher'))steps.push('Thêm kho voucher gian hàng liên kết, không đổi mã đã lưu DOP');
  if(shape.missing.includes('Promotion.column.accountLimit'))steps.push('Thêm giới hạn voucher theo tài khoản (giữ điều kiện mã cũ)');
  if(shape.cards!=='absent'&&shape.missing.includes('PrepaidCard.column.fullPriceOnly'))steps.push('Lưu phạm vi áp dụng của thẻ Gift, giữ quyền lợi thẻ cũ');
  if (shape.costAdjustments === 'absent') steps.push('Thêm bảng OrderCostAdjustment và các ràng buộc/index giá vốn; không backfill đơn cũ');
  const addedIndexes = shape.missing.filter(
    (k) => k.includes('.index.') && indexSql.includes('"' + k.split('.')[2] + '"'),
  );
  if (shape.missing.includes('GroupOrder.column.memberAllocationSnapshot'))
    steps.push('Thêm thông tin chia món đơn nhóm');
  const bounds = shape.missing.filter((k) => k.startsWith('ProductUnit.constraint.'));
  if (bounds.length) steps.push('Bổ sung kiểm tra quy cách: ' + bounds.map((k) => k.split('.')[2]).join(', '));
  if (addedIndexes.length) steps.push('Thêm ' + addedIndexes.length + ' index còn thiếu');
  let staffChanged = false;
  const staff = (await db.query<StaffRow>('SELECT * FROM public."Staff" ORDER BY id')).rows;
  for (const a of admins) {
    const found = staff.filter((r) => r.id === a.id || r.email === a.email);
    if (!found.length) {
      staffChanged = true;
      steps.push('Tạo tài khoản ' + a.id);
      continue;
    }
    const [r] = found;
    if (
      found.length !== 1 ||
      r.id !== a.id ||
      r.email !== a.email ||
      r.role !== a.role ||
      !r.active ||
      !r.passwordHash
    )
      throw new Error('Xung đột tài khoản ' + a.id + '. Kiểm tra ID, email, vai trò, trạng thái và mật khẩu.');
    if (r.name !== a.name) {
      staffChanged = true;
      steps.push('Cập nhật tên ' + a.id);
    }
  }
  const plans: PlanRow[] =
    shape.cards === 'absent'
      ? []
      : (
          await db.query<PlanRow>(
            'SELECT id,name,"faceValue",price,active,"createdAt"::text AS created FROM public."PrepaidPlan" ORDER BY id',
          )
        ).rows;
  const enable: string[] = [];
  const create: number[] = [];
  for (const face of planPrices.keys()) {
    const id = prepaidSeedId(face);
    const seed = plans.find((p) => p.id === id);
    if (seed && seed.faceValue !== face) throw new Error('ID gói thẻ sai mệnh giá: ' + id);
    const same = plans.filter((p) => p.faceValue === face);
    if (!same.length) {
      create.push(face);
      steps.push('Thêm gói ' + face + 'đ, giá ' + planPrices.get(face) + 'đ');
    } else if (seed && [200000, 300000].includes(face) && !same.some((p) => p.active)) {
      const disabled = await db.query('SELECT 1 FROM public."AuditLog" WHERE action=$1 LIMIT 1', [
        'PREPAID_PLAN_ACTIVE:' + id + ':false',
      ]);
      if (!disabled.rowCount) {
        enable.push(id);
        steps.push('Mở lại gói nháp ' + id);
      }
    }
  }
  const offers=await planOpeningOffers(db,seeds);
  for (const row of offers.combos) steps.push('Tạo combo khai trương tạm dừng ' + row.code);
  for (const row of offers.promotions) steps.push('Tạo voucher khai trương chưa bật ' + row.code);
  const activation=await planOpeningActivation(db,seeds,offers);
  for(const row of activation.rows) steps.push('Kích hoạt ưu đãi 28–30/12/2026 (giờ VN): '+row.code);
  const plannedExclusions={...excludeIds};
  for(const r of activation.rows) if(!r.newlyCreated)
    plannedExclusions[r.table]=[...(plannedExclusions[r.table]??[]),r.id];
  const rows = await snapshot(db, shape.tables, upgradedLegacy || shape.cards === 'legacy', false, plannedExclusions);
  return {
    shape,
    steps,
    staff,
    staffChanged,
    plans,
    enable,
    create,
    offers,
    activation,
    rows,
    connections: state.other_connections as number,
  };
}

type SyncPlan = Awaited<ReturnType<typeof planSync>>;

async function verifySync(db: Client, before: SyncPlan, indexSql: string, oid: string, seeds:OpeningSeeds) {
  // Verify everything inserted, with activated rows compared to their final state.
  const activatedIds=new Set(before.activation.rows.map(r=>r.id));
  await verifyOpeningOffers(db,{...before.offers,combos:before.offers.combos.filter(c=>!activatedIds.has(c.id)),
    promotions:before.offers.promotions.filter(p=>!activatedIds.has(p.id))});
  await verifyOpeningActivation(db,before.activation);
  const excluded=openingExclusions(before.offers);
  for(const r of before.activation.rows) {
    if(!r.newlyCreated) excluded[r.table].push(r.id);
    excluded.AuditLog.push(r.audit.id);
  }
  const after = await planSync(db, indexSql, oid, seeds, before.shape.cards === 'legacy', excluded);
  if (after.shape.missing.length || after.steps.length || after.connections)
    throw new Error('Chưa hoàn tất schema, tài khoản, gói thẻ hoặc phát sinh kết nối khác.');
  if (before.shape.cards === 'legacy') await verifyLifecycle(db);
  const rows = after.rows;
  for (const [table, hash] of Object.entries(before.rows)) {
    if (rows[table] !== hash) throw new Error('Dữ liệu thay đổi ngoài kế hoạch: ' + table);
  }
  if (
    before.shape.cards === 'absent' &&
    ['PrepaidPurchase', 'PrepaidCard', 'PrepaidEntry'].some((t) => !rows[t].startsWith('0:'))
  )
    throw new Error('Phát sinh giao dịch thẻ khi khởi tạo.');
  if(before.shape.missing.includes('StorefrontSettings.table.StorefrontSettings')) {
    const { rows: settings } = await db.query('SELECT id, "notFoundDesign", "giftConcept", revision FROM public."StorefrontSettings"');
    if(settings.length!==1 || settings[0].id!==1 || settings[0].notFoundDesign!=='lac-quay' || settings[0].giftConcept!=='break-club' || settings[0].revision!==1)
      throw new Error('Sai cài đặt giao diện 404 mặc định.');
  }
  if(before.shape.missing.includes('CustomerPasskey.table.CustomerPasskey')&&['CustomerPasskey','CustomerAuthChallenge'].some(t=>!rows[t].startsWith('0:')))
    throw new Error('Phát sinh dữ liệu xác thực khi nâng cấp.');
  if(before.shape.missing.includes('CartRebuy.table.CartRebuy')&&!rows.CartRebuy.startsWith('0:'))
    throw new Error('Phát sinh yêu cầu mua lại khi nâng cấp.');
  if(before.shape.missing.includes('SavedPartnerVoucher.table.SavedPartnerVoucher')&&!rows.SavedPartnerVoucher.startsWith('0:'))
    throw new Error('Phát sinh mã đã lưu gian hàng khi nâng cấp.');
  if (before.shape.costAdjustments === 'absent' && !rows.OrderCostAdjustment.startsWith('0:'))
    throw new Error('Phát sinh bút toán giá vốn khi khởi tạo.');
  for (const s of before.staff) {
    const expected = { ...s, name: admins.find((a) => a.id === s.id)?.name ?? s.name };
    if (
      !isDeepStrictEqual(
        expected,
        after.staff.find((a) => a.id === s.id),
      )
    )
      throw new Error('Thay đổi Staff ngoài kế hoạch.');
  }
  const added = admins.filter((a) => !before.staff.some((s) => s.id === a.id));
  if (after.staff.length !== before.staff.length + added.length) throw new Error('Sai số tài khoản.');
  for (const p of before.plans) {
    const expected = { ...p, active: p.active || before.enable.includes(p.id) };
    if (
      !isDeepStrictEqual(
        expected,
        after.plans.find((a) => a.id === p.id),
      )
    )
      throw new Error('Gói thẻ cũ đã thay đổi ngoài kế hoạch.');
  }
  if (
    after.plans.length !== before.plans.length + before.create.length ||
    before.create.some(
      (face) =>
        !after.plans.some(
          (p) =>
            p.id === prepaidSeedId(face) &&
            p.active &&
            p.faceValue === face &&
            p.price === planPrices.get(face),
        ),
    )
  )
    throw new Error('Gói mới không khớp kế hoạch.');
}

async function confirmSync(initial = false) {
  const phrase = 'SYNC ' + TARGET_DB_NAME;
  if(activationRequested()) console.log('Chế độ khai trương: chỉ kích hoạt bản nháp gốc hợp lệ, không ghi đè chỉnh sửa Admin.');
  if (!process.stdin.isTTY || !process.stdout.isTTY)
    throw new Error('Chưa xác nhận. Chạy trong terminal tương tác để duyệt kế hoạch.');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    if ((await rl.question('Nhập "' + phrase + '" để ' + (initial ? 'khởi tạo DB trống' : 'sao lưu và nâng cấp') + ', Enter để hủy: ')).trim() !== phrase)
      throw new Error('Đã hủy. Chưa ghi DB.');
  } finally {
    rl.close();
  }
}

// These blocks contain multiple statements. Require the exact reviewed SQL,
// including transaction boundaries (none), before executing it in the shared transaction.
function block(source: string, name: string, checksum: string) {
  const parts = source.split('-- BEGIN ' + name);
  const ends = parts[1]?.split('-- END ' + name);
  if (parts.length !== 2 || ends?.length !== 2 || !ends[0].trim())
    throw new Error('Khối SQL không hợp lệ: ' + name);
  const sql = ends[0].trim().replaceAll('\r\n', '\n');
  if (createHash('sha256').update(sql).digest('hex') !== checksum)
    throw new Error('Khối SQL đã thay đổi. Cần rà soát trước khi sync: ' + name);
  return sql;
}

const safeguards = `SET LOCAL search_path=pg_catalog; SET LOCAL row_security=off;
  SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='90s'; SET LOCAL DateStyle='ISO, YMD'`;

// A lost COMMIT acknowledgement can leave several .tmp files. Trust neither
// their ordering nor their Markdown. Rebuild only from passwords verified by DB.
async function pendingReport(db: Client) {
  const file = loginReportFile();
  const candidates = readdirSync(dirname(file)).filter(name =>
    name.startsWith(basename(file)+'.') && /^[a-f0-9-]{36}\.tmp$/.test(name.slice(basename(file).length+1)));
  if (!candidates.length) return;
  const current = existingReportPasswords();
  const staged = candidates.map(name => existingReportPasswords(resolve(dirname(file),name)));
  const accounts: ReportAccount[] = [];
  let recovered = false;
  for (const account of PRODUCTION_ACCOUNTS) {
    const table = account.kind === 'Admin' ? 'Staff' : 'Customer';
    const {rows:[row]} = await db.query('SELECT "passwordHash" FROM public."'+table+'" WHERE email=$1',[account.email]);
    if (!row) continue;
    const previous = current.get(account.email);
    const valid = (value?:string) => value && row.passwordHash && verifyPassword(value,row.passwordHash);
    let password = valid(previous) ? previous : undefined;
    if (!password) {
      password = staged.map(values => values.get(account.email)).find(valid);
      if (password) recovered = true;
    }
    accounts.push({...account,password:password ?? null});
  }
  if (recovered) return accounts;
  console.warn('Có file tài khoản tạm nhưng không tìm thấy mật khẩu mới khớp DB. Giữ nguyên để đối chiếu.');
}

async function checkRestore(db:Client, indexes:string, plan:SyncPlan) {
  const saved = await verifyBackup();
  const stage = requiredDirectory('DOPMART_RESTORE_MEDIA_DIR');
  if (stage === realpathSync(resolve(requiredDirectory('DOPMART_ARCHIVE_DIR'),'media')))
    throw new Error('Cần bản media phục hồi riêng.');
  const parsed = parseConnection(process.env.DOPMART_RESTORE_URL || '', 'DOPMART_RESTORE_URL');
  const name = decodeURIComponent(parsed.pathname.slice(1));
  if (!name || name === TARGET_DB_NAME) throw new Error('Cần DB phục hồi riêng, khác dopmart-production.');
  const candidate = dbClient(parsed.href);
  try {
    await candidate.connect();
    await candidate.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await candidate.query(safeguards);
    const state = await stateOf(candidate,name);
    const zone = (await candidate.query('SHOW TimeZone')).rows[0].TimeZone;
    if (state.marker !== PROD_MARKER || state.other_connections || !['UTC','Etc/UTC'].includes(zone))
      throw new Error('Kiểm tra marker, UTC và kết nối khác trên DB phục hồi.');
    const shape = await inspectSchema(candidate,indexes);
    await compareBackup(candidate,shape,saved,'DB phục hồi');
    await reconcile(candidate,shape.cards,shape.costAdjustments);
    await verifyMedia(saved.media,stage);
    await compareBackup(db,plan.shape,saved,'DB nguồn');
    await verifyMedia(saved.media);
    for (const conn of [candidate,db]) {
      await conn.query('SELECT pg_stat_clear_snapshot()');
      const sessions = await conn.query('SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid()');
      if (sessions.rowCount) throw new Error('Có kết nối khác. Dừng chuyển DB.');
    }
    console.log('DB nguồn, DB phục hồi và media khớp mốc backup. Chỉ đối chiếu, chưa chuyển DB.');
  } finally { await candidate.end(); }
}

async function syncExistingProduction(db: Client, ddl: string, dml: string, target: ProductionTarget, oid: string) {
  const indexes = performanceIndexSql(ddl);
  const seeds=openingManifest(dml);
  additiveColumnSql(ddl);
  const cardDdl = block(ddl,'PREPAID_CARD_ADDITIVE_DDL',
    '60883d670e81f91a1f00f811bfcae9d8aaf12a55bd67f8b6d1d7f099656a9195');
  const storefrontSettingsDdl = block(ddl,'STOREFRONT_SETTINGS_DDL','95f130f641a509f79007e244f1546e7ffac1bac61c1995d7de48267f03237c9b');
  const customerAuthDdl = block(ddl,'CUSTOMER_AUTH_DDL','074ee1bf1ff2c45f48cd557d0960874d68452f87cb5914bfbb445bd50d6ac80f');
  const cartRebuyDdl = block(ddl,'CART_REBUY_DDL','a77dc1b94668dae8934da56408ee173dd0fde3017b3e88a294604e8bc9274837');
  const partnerWalletDdl = block(ddl,'PARTNER_VOUCHER_WALLET_DDL','05cd4e34f9bbbfa0f5dc4c0209df4a0da01d9845d186ba8f9ca3893856819908');
  const costAdjustmentDdl = block(ddl,'ORDER_COST_ADJUSTMENT_DDL',
    'cf5a9b856ec179d1de8ede3c86d7848e23980c29ab7e5cf5cad314a5bd7b5c8b');
  const planDml = block(dml,'PREPAID_CARD_PRODUCTION_DML',
    'cbf3dc15827cb04902da6630a9607bad8f414b6f21b5daaa7becf6ca6629ce9b');
  console.log('1/4 Kiểm tra chỉ đọc %s:%s/%s (OID %s)',target.host,target.port,target.dbName,oid);
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const backupOnly = process.argv.includes('--backup');
  const recover = process.argv.includes('--recover-report');
  let plan: SyncPlan;
  try {
    await db.query(safeguards);
    plan = await planSync(db,indexes,oid,seeds);
    const pending = await pendingReport(db);
    if (recover) {
      if (!pending || plan.staffChanged || plan.connections)
        throw new Error('Không có báo cáo phù hợp hoặc tài khoản/kết nối chưa sẵn sàng.');
    } else if (pending) {
      const warning = 'File tài khoản chưa cập nhật sau COMMIT. Chạy npm run db:production -- --recover-report để đối chiếu và xuất lại.';
      if (!backupOnly) throw new Error(warning);
      console.warn(warning);
    }
    if (process.argv.includes('--restore-check')) {
      if (plan.connections) throw new Error('Dừng API và đóng kết nối trước khi đối chiếu.');
      return await checkRestore(db,indexes,plan);
    }
  } finally { await db.query('ROLLBACK'); }
  console.log('Schema thẻ: %s; bảng giá vốn: %s. Đối soát kho, đơn hàng và thẻ đạt. Kết nối khác: %d.',plan.shape.cards,plan.shape.costAdjustments,plan.connections);
  for (const skipped of plan.offers.skipped) console.warn('Không tạo bản nháp khai trương: ' + skipped);
  for(const skipped of plan.activation.skipped) console.warn('Không kích hoạt: '+skipped);
  if (!backupOnly && !recover && !plan.steps.length) {
    console.log('DB đã khớp. Không cần nâng cấp, không ghi dữ liệu.');
    return;
  }
  for (const step of plan.steps) console.log('  • '+step);
  if (process.argv.includes('--check')) {
    console.log('Chi tiết schema còn thiếu:',plan.shape.missing.join(', ') || 'không');
    console.log('Chỉ kiểm tra. Chưa ghi DB.');
    return;
  }
  if (plan.connections) throw new Error('Dừng API, worker và đóng các kết nối khác trước khi nâng cấp.');
  if (!backupOnly && !recover) {
    await confirmSync();
    ensureSetupClient();
  }
  const priorPasswords = !backupOnly && plan.staffChanged ? existingReportPasswords() : new Map<string,string>();
  const accounts: ReportAccount[] = [];
  let report: LoginReport | undefined;
  let committed = false, commitAttempted = false;
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
  try {
    await db.query(safeguards);
    // Block concurrent DML while still allowing pg_dump's ACCESS SHARE locks.
    const tables=plan.shape.tables.map(t=>'public.'+quoteIdent(t)).join(',');
    await db.query('LOCK TABLE '+tables+' IN SHARE ROW EXCLUSIVE MODE NOWAIT');
    const locked = await planSync(db,indexes,oid,seeds);
    if (!isDeepStrictEqual(plan,locked)) throw new Error('Dữ liệu hoặc kết nối đã thay đổi trong khi chờ duyệt. Chạy lại để kiểm tra.');
    if (recover) {
      const verified = await pendingReport(db);
      if (!verified) throw new Error('Báo cáo tạm đã thay đổi.');
      const replacement = createProductionLoginReport(TARGET_DB_NAME, verified);
      replacement.stage();
      replacement.archiveExisting('recovery-' + randomUUID());
      replacement.publish();
      await db.query('ROLLBACK');
      return;
    }
    console.log('2/4 Sao lưu và kiểm tra archive');
    await backup(db,target.url,oid,plan.shape);
    if (backupOnly) {
      await db.query('ROLLBACK');
      return;
    }
    console.log('3/4 Nâng cấp trong một giao dịch');
    await db.query('SET LOCAL search_path=public');
    await migrate(db,plan.shape,cardDdl,costAdjustmentDdl,partnerWalletDdl,cartRebuyDdl,customerAuthDdl,storefrontSettingsDdl);
    if (plan.shape.missing.includes('GroupOrder.column.memberAllocationSnapshot'))
      await db.query(additiveColumnSql(ddl));
    // IF NOT EXISTS must not silently accept an incompatible pre-existing column.
    const { rows: [allocationColumn] } = await db.query(
      "SELECT data_type, is_nullable FROM information_schema.columns WHERE table_schema='public' AND table_name='GroupOrder' AND column_name='memberAllocationSnapshot'"
    );
    if (allocationColumn?.data_type !== 'jsonb' || allocationColumn?.is_nullable !== 'YES')
      throw new Error('Cột GroupOrder.memberAllocationSnapshot không đúng cấu trúc JSONB nullable; hủy đồng bộ.');
    if (plan.shape.missing.some(k => k.includes('.index.'))) await db.query(indexes);
    if (plan.create.length || plan.enable.length) await db.query(planDml);
    await applyOpeningOffers(db,plan.offers);
    await applyOpeningActivation(db,plan.activation);
    // Keep identities and passwords for existing accounts. Do not adopt other
    // staff with the same login or silently reactivate/upgrade their roles.
    for (const account of plan.staffChanged ? PRODUCTION_ACCOUNTS : []) {
      if (account.kind === 'Admin') {
        const { rows } = await db.query('SELECT id, email, role, active, "passwordHash" FROM "Staff" WHERE id=$1 OR email=$2 FOR UPDATE', [account.id, account.email]);
        if (rows.length) {
          const row = rows[0];
          if (rows.length !== 1 || row.id !== account.id || row.email !== account.email || row.role !== account.role || !row.active || !row.passwordHash)
            throw new Error(`Xung đột tài khoản ${account.email}; không thay đổi quyền hoặc mật khẩu. Hãy kiểm tra tài khoản trước khi đồng bộ.`);
          if (row.name !== account.name) await db.query('UPDATE "Staff" SET name=$1 WHERE id=$2', [account.name, account.id]);
          const previous = priorPasswords.get(account.email);
          accounts.push({...account, password: previous && verifyPassword(previous, row.passwordHash) ? previous : null});
        } else {
          const password = randomBytes(24).toString('base64url');
          await db.query('INSERT INTO "Staff" (id,email,name,role,"passwordHash",active) VALUES ($1,$2,$3,$4,$5,true)', [account.id, account.email, account.name, account.role, hashPassword(password)]);
          accounts.push({...account, password});
        }
      } else {
        const { rows: [row] } = await db.query('SELECT "passwordHash" FROM "Customer" WHERE email=$1', [account.email]);
        if (row) {
          const previous = priorPasswords.get(account.email);
          accounts.push({...account, password: previous && row.passwordHash && verifyPassword(previous, row.passwordHash) ? previous : null});
        }
      }
    }
    console.log('4/4 Đối soát lại trước COMMIT');
    await db.query('SET LOCAL search_path=pg_catalog; SET CONSTRAINTS ALL IMMEDIATE');
    await db.query('SELECT pg_stat_clear_snapshot()');
    await verifySync(db,plan,indexes,oid,seeds);
    if (plan.staffChanged) {
      report = createProductionLoginReport(TARGET_DB_NAME, accounts);
      report.stage();
      report.archiveExisting('sync-' + randomUUID());
    }
    commitAttempted = true;
    const result=await db.query('COMMIT');
    if (result.command!=='COMMIT') throw new Error('PostgreSQL không xác nhận COMMIT.');
    committed = true;
    report?.publish();
    console.log('Đã đồng bộ và đối soát thành công.');
  } catch (error) {
    if (!committed) {
      await db.query('ROLLBACK').catch(() => undefined);
      // If COMMIT failed ambiguously, retain the staged credentials for recovery.
      if (report && !commitAttempted) report.discard();
      if (!commitAttempted) console.warn('Chưa COMMIT. Dừng để kiểm tra nguyên nhân, không chạy reset.');
      if (commitAttempted) console.warn('Chưa xác nhận COMMIT. Giữ backup, kiểm tra DB trước khi chạy lại.');
      if (report && commitAttempted) console.warn(`File thông tin tài khoản chuẩn bị (kiểm tra kết quả DB trước khi dùng): ${report.temp}`);
    } else if (report) {
      throw new Error(`DB đã đồng bộ nhưng không xuất được báo cáo; thông tin tài khoản nằm tại ${report.temp}. Không reset lại DB.`);
    }
    throw error;
  }
}

async function main() {
  const args = process.argv.slice(2);
  // Root production entry includes --select-production. All maintenance modes remain read-only with respect to profiles.
  const verifyArgs=args.filter(a=>a!=='--select-production');
  if(new Set(args).size===args.length && (!args.includes('--select-production')||args.includes('--sync')) &&
      ((verifyArgs.length === 1 && verifyArgs[0] === '--verify-backup') ||
       (verifyArgs.length === 2 && verifyArgs.includes('--sync') && verifyArgs.includes('--verify-backup')))) {
    await verifyBackup();
    return;
  }
  if (args.some(a=>/^--(backup|restore-check|verify-backup|recover-report)/.test(a)) && !args.includes('--sync'))
    throw new Error('Tùy chọn backup/phục hồi không hợp lệ.');
  const explicit = validateResetConfirmation();
  const sync = process.argv.includes('--sync');
  if (sync && (explicit || process.argv.filter(a => a === '--sync').length > 1))
    throw new Error('Không kết hợp --sync với reset hoặc lặp --sync.');
  if (sync && (new Set(args).size!==args.length || args.some(a=>!['--sync','--check','--backup','--restore-check','--recover-report','--opening-offers','--select-production'].includes(a)) || args.filter(a=>!['--sync','--opening-offers','--select-production'].includes(a)).length>1 || (activationRequested()&&args.some(a=>['--backup','--restore-check','--recover-report'].includes(a)))))
    throw new Error('Tham số sync không hợp lệ. Không kết hợp nhiều chế độ.');
  if (!sync && args.some(a=>a.startsWith('--select-production') || a.startsWith('--opening-offers') || a.startsWith('--check') || a.startsWith('--confirm-sync') || a.startsWith('--sync')))
    throw new Error('Tùy chọn kiểm tra chỉ dùng với db:production.');
  if(activationRequested()&&Date.now()>=Date.parse(openingCampaign.end+'Z')) throw new Error('Chiến dịch 28–30/12/2026 đã hết hạn; không kích hoạt lại.');
  const file = existsSync(resolve('.env')) ? readDatabaseEnv() : readDatabaseEnv(resolve('..', '..'));
  const pinned = file[DB_PROFILE_KEY] && process.env[DB_PROFILE_KEY] !== 'environment';
  if (pinned && !['production','local'].includes(file[DB_PROFILE_KEY])) throw new Error('DOPMART_DB_PROFILE trong .env không hợp lệ.');
  const productionUrl = pinned ? file.DATABASE_URL_PRODUCTION?.trim() : (process.env.DATABASE_URL_PRODUCTION ?? file.DATABASE_URL_PRODUCTION)?.trim();
  const sourceUrl = productionUrl || (pinned ? file.DATABASE_URL : (process.env.DATABASE_URL ?? file.DATABASE_URL));
  if (sync && !productionUrl) throw new Error('--sync yêu cầu DATABASE_URL_PRODUCTION rõ ràng.');
  const target = buildProductionUrl(sourceUrl, !!productionUrl);
  if (sync && file.DATABASE_URL_PRODUCTION && process.env.DATABASE_URL_PRODUCTION &&
    file.DATABASE_URL_PRODUCTION.trim()!==process.env.DATABASE_URL_PRODUCTION.trim())
    throw new Error('DATABASE_URL_PRODUCTION khác nhau giữa terminal và .env. Kiểm tra lại đích.');
  // Maintenance credentials are only needed by a missing-DB bootstrap or the DBA reset.
  const adminUrl = sync ? file.DATABASE_ADMIN_URL : validateAdminUrl(getAdminUrlArg(file.DATABASE_ADMIN_URL), target);
  if (!sync) ensureSetupClient();

  const ddl = readFileSync(resolve('prisma/ddl.sql'), 'utf8');
  const dml = readFileSync(resolve('prisma/dml.production.sql'), 'utf8');
  const profile = sync ? undefined : prepareProfile('production', target.url);
  try {
    await runSetup(target, adminUrl, explicit, ddl, dml, profile);
  } finally { profile?.discard(); }
}

async function runSetup(target: ProductionTarget, adminUrl: string | undefined, explicit: boolean,
  ddl: string, dml: string, profile: ReturnType<typeof prepareProfile> | undefined) {
  const { dbName } = target;
  const sync = !profile;
  const check = sync && process.argv.includes('--check');
  const maintenance = sync && ['--backup','--restore-check','--recover-report'].some(a => process.argv.includes(a));
  let db = profile ? await ensureDatabaseExists(target, adminUrl) : dbClient(target.url);
  let handled = false;
  // Fresh sync uses the existing bootstrap path, never the replacement path.
  // The normal upgrade path remains independent of the API connection profile.
  let freshProfile: ReturnType<typeof prepareProfile> | undefined;
  let existingProfile: ReturnType<typeof prepareProfile> | undefined;
  const showInitialPlan = (exists: boolean) => {
    console.log(`Database đích: ${target.host}:${target.port}/${dbName}`);
    console.log(exists ? 'DB trống. Nạp DDL và DML production, xuất tài khoản và chọn profile production.' :
      'DB chưa tồn tại. Tạo DB, nạp DDL và DML production, xuất tài khoản và chọn profile production.');
    if(activationRequested()) console.log('Kích hoạt ưu đãi khai trương hợp lệ 28–30/12/2026 (giờ VN) ngay khi khởi tạo.');
  };
  const prepareInitial = async () => {
    await confirmSync(true);
    ensureSetupClient();
    freshProfile = prepareProfile('production', target.url);
  };
  try {
    if (sync) {
      try { await db.connect(); }
      catch (error) {
        if ((error as { code?: string }).code !== '3D000') throw error;
        await db.end().catch(() => undefined);
        if (maintenance) throw new Error('Chế độ này yêu cầu DB production DOP Mart đã khởi tạo.');
        showInitialPlan(false);
        if (check) { console.log('Chỉ kiểm tra. Chưa tạo DB, chưa ghi dữ liệu.'); return; }
        const bootstrapAdmin = validateAdminUrl(getAdminUrlArg(adminUrl), target);
        await prepareInitial();
        db = await ensureDatabaseExists(target, bootstrapAdmin);
      }
    }
    const { rows: [lock] } = await db.query('SELECT pg_try_advisory_lock(742019, 31) AS held');
    if (!lock.held) throw new Error('Một tiến trình khởi tạo dopmart-production khác đang chạy.');
    const state = await stateOf(db, dbName);
    if (sync && state.populated) {
      if (freshProfile) throw new Error('DB đã có dữ liệu trong khi chuẩn bị khởi tạo. Chạy lại để kiểm tra; không ghi DB.');
      if (state.marker !== PROD_MARKER) throw new Error('--sync yêu cầu DB production DOP Mart đã khởi tạo hoặc DB trống.');
      // Stage configuration first, and publish only after a successful sync or
      // validated no-op. Checks, backup, restore and report recovery never switch.
      if(process.argv.includes('--select-production')&&!check&&!maintenance)
        existingProfile=prepareProfile('production',target.url);
      await syncExistingProduction(db, ddl, dml, target, state.oid);
      if(existingProfile) {
        try { existingProfile.publish(); }
        catch { throw new Error('DB đã đối soát thành công nhưng chưa lưu được profile production. Kiểm tra .env và chạy lại npm run db:production; không reset DB.'); }
        console.log('Đã chọn profile dopmart-production. Khởi động lại API để áp dụng.');
      }
      return;
    }
    if (sync) {
      if (maintenance) throw new Error('Chế độ này yêu cầu DB production DOP Mart đã khởi tạo.');
      if (state.marker && state.marker !== 'standard public schema')
        throw new Error('DB trống có dấu nhận diện khác mặc định. Kiểm tra trước khi khởi tạo.');
      const { rows: [info] } = await db.query(`SELECT current_setting('server_version_num')::int AS version,
        pg_is_in_recovery() AS replica, EXISTS(SELECT FROM pg_prepared_xacts WHERE database=current_database()) AS pending`);
      if (info.version < 160000 || info.replica || info.pending)
        throw new Error('Cần PostgreSQL 16+, máy chính và không có giao dịch đang chờ COMMIT PREPARED.');
      if (!freshProfile) {
        showInitialPlan(true);
        if (check) { console.log('Chỉ kiểm tra. Chưa ghi DB.'); return; }
        if (state.other_connections) throw new Error('Dừng API và đóng các kết nối production trước khi khởi tạo.');
        await prepareInitial();
      }
      const confirmed = await stateOf(db, dbName);
      if (confirmed.oid !== state.oid || confirmed.populated || confirmed.marker !== state.marker || confirmed.other_connections)
        throw new Error('DB hoặc kết nối đã thay đổi trong khi chuẩn bị khởi tạo. Chưa nạp DDL/DML.');
    }
    const report = createProductionLoginReport(dbName);
    let summary;
    if (state.populated) {
      if (state.marker !== PROD_MARKER)
        throw new Error('DB có dữ liệu nhưng không có dấu nhận diện production DOP Mart; từ chối reset.');
      if (state.other_connections)
        throw new Error('Dừng API và đóng các kết nối production trước khi reset. DB cũ chưa thay đổi.');
      await confirmReplacement(explicit, target);
      handled = true;
      summary = await replaceProduction(target, adminUrl, db, state.oid, ddl, dml, report);
    } else {
      summary = await seedEmptyDatabase(db, ddl, dml, report, 'initial');
    }
    try { (profile ?? freshProfile)!.publish(); }
    catch {
      throw new Error('DB production đã commit và đã xuất tài khoản, nhưng chưa chuyển được profile. Kiểm tra cả hai file .env và URL đích trước khi chạy db:production. Không chạy reset lại.');
    }
    console.table(summary);
    console.log(`DOP Mart production DB đã sẵn sàng: ${dbName}. Khởi động lại API để áp dụng profile.`);
  } finally {
    freshProfile?.discard();
    existingProfile?.discard();
    if (!handled) await db.end().catch(() => undefined);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
