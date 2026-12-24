import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { constants, copyFileSync, existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { hashPassword } from '../src/security';
import { ensureSetupClient } from './setup-client';
import { readDatabaseEnv, DB_PROFILE_KEY } from '../src/database-profile';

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
          `Role PostgreSQL chưa có quyền CREATEDB. Thêm DATABASE_ADMIN_URL (tài khoản quản trị cùng host/port, database postgres) vào apps/api/.env rồi chạy lại npm run db:seed:production, ` +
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
    throw new Error('Không hỗ trợ reset bằng cờ cũ hoặc biến môi trường; chạy db:seed:production và xác nhận tại terminal.');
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
async function seedEmptyDatabase(db: Client, ddl: string, dml: string, report: LoginReport) {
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
        (SELECT count(*)::int FROM "Order") AS orders,
        (SELECT count(*)::int FROM "ClassifiedPost") AS classifieds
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
      summary = await seedEmptyDatabase(candidate, ddl, dml, report);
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

function selectProductionProfile(target: ProductionTarget) {
  try {
    execFileSync(process.execPath, ['--import', 'tsx', 'prisma/db-switch.ts', 'production'], {
      cwd: process.cwd(), env: { ...process.env, [DB_PROFILE_KEY]: 'environment', DATABASE_URL_PRODUCTION: target.url }, stdio:'inherit',
    });
  } catch {
    throw new Error('DB production đã khởi tạo thành công, nhưng chưa chuyển được profile .env. Chạy npm run db:prod; không chạy reset lại.');
  }
}

async function main() {
  const explicit = validateResetConfirmation();
  const file = existsSync(resolve('.env')) ? readDatabaseEnv() : readDatabaseEnv(resolve('..', '..'));
  const pinned = file[DB_PROFILE_KEY] && process.env[DB_PROFILE_KEY] !== 'environment';
  if (pinned && !['production','local'].includes(file[DB_PROFILE_KEY])) throw new Error('DOPMART_DB_PROFILE trong .env không hợp lệ.');
  const productionUrl = pinned ? file.DATABASE_URL_PRODUCTION?.trim() : (process.env.DATABASE_URL_PRODUCTION ?? file.DATABASE_URL_PRODUCTION)?.trim();
  const sourceUrl = productionUrl || (pinned ? file.DATABASE_URL : (process.env.DATABASE_URL ?? file.DATABASE_URL));
  const target = buildProductionUrl(sourceUrl, !!productionUrl);
  const { dbName } = target;
  const adminUrl = validateAdminUrl(getAdminUrlArg(file.DATABASE_ADMIN_URL), target);
  ensureSetupClient();

  const ddl = readFileSync(resolve('prisma/ddl.sql'), 'utf8');
  const dml = readFileSync(resolve('prisma/dml.production.sql'), 'utf8');
  const report = createProductionLoginReport(dbName);
  const db = await ensureDatabaseExists(target, adminUrl);
  let handled = false;
  try {
    const { rows: [lock] } = await db.query('SELECT pg_try_advisory_lock(742019, 31) AS held');
    if (!lock.held) throw new Error('Một tiến trình khởi tạo dopmart-production khác đang chạy.');
    const state = await stateOf(db, dbName);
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
      summary = await seedEmptyDatabase(db, ddl, dml, report);
      report.publish();
    }
    console.table(summary);
    console.log(`DOP Mart production DB đã sẵn sàng: ${dbName}`);
    selectProductionProfile(target);
  } finally {
    if (!handled) await db.end().catch(() => undefined);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
