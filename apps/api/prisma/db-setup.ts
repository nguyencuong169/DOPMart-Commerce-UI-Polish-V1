import 'dotenv/config';
import { applyDatabaseProfile } from '../src/database-profile';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { assertDemoTarget, assertExperienceTarget } from './demo-target';
import { verifyDemoCatalog } from './demo-catalog-check';
import { createDemoLoginReport, ensureLocalMirrorAccounts } from './demo-login-report';
import { ensureSetupClient } from './setup-client';
import { syncDemoOpeningOffers } from './demo-opening-offers';
import { seedExperience, verifyExperience, experienceMarker } from './demo-experience';

const marker = 'DOP Mart disposable demo database';
const loopback = `inet_server_addr() IN ('127.0.0.1'::inet, '::1'::inet)`;
const dbClient = (connectionString: string) => new Client({ connectionString, connectionTimeoutMillis: 5000 });

async function connectDemo(url: string, name: string) {
  const db = dbClient(url);
  try {
    await db.connect();
    return db;
  } catch (error) {
    await db.end().catch(() => undefined);
    if ((error as {code?: string}).code !== '3D000') throw error;
    if (name === 'dopmart') throw new Error('The confirmed local dopmart DB does not exist. Check the PostgreSQL port and database name.');
  }
  const admin = new URL(url);
  admin.pathname = '/postgres'; // Maintenance connection is used only to CREATE the validated demo name.
  const server = dbClient(admin.href);
  try {
    await server.connect();
    const { rows: [check] } = await server.query(`SELECT ${loopback} AS local`);
    if (check.local !== true) throw new Error('PostgreSQL is not listening on a loopback interface.');
    try {
      await server.query(`CREATE DATABASE "${name}" ENCODING 'UTF8' TEMPLATE template0`);
    } catch (error) {
      const code = (error as {code?: string}).code;
      if (code === '42501') throw new Error(`Role lacks CREATEDB. Create the empty DB ${name} once in pgAdmin and assign this role as owner.`);
      if (code !== '42P04') throw error;
    }
  } finally {
    await server.end();
  }
  const created = dbClient(url);
  await created.connect();
  return created;
}

async function prepareReset(db: Client, name: string, explicitlyConfirmed: boolean) {
  const { rows: [target] } = await db.query(`SELECT current_database() AS name, ${loopback} AS local,
    pg_get_userbyid(d.datdba)=current_user AS owned,
    pg_encoding_to_char(d.encoding)='UTF8' AS utf8,
    obj_description(to_regnamespace('public'), 'pg_namespace') AS marker,
    EXISTS (SELECT 1 FROM pg_namespace WHERE nspname NOT IN ('public','information_schema')
      AND nspname !~ '^pg_') AS custom_schemas,
    EXISTS (SELECT 1 FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace WHERE n.nspname='public') AS extensions,
    EXISTS (SELECT 1 FROM pg_depend p JOIN pg_namespace n ON n.oid=p.refobjid
      WHERE p.refclassid='pg_namespace'::regclass AND n.nspname='public') AS populated,
    (to_regclass('public."Staff"') IS NOT NULL AND to_regclass('public."Order"') IS NOT NULL
      AND to_regclass('public."Promotion"') IS NOT NULL) AS legacy_tables
    FROM pg_database d WHERE d.datname=current_database()`);
  if (target.name !== name || target.local !== true || !target.owned || !target.utf8)
    throw new Error('Use a UTF-8 demo DB on loopback owned by the role in DATABASE_URL. Nothing was reset.');
  if (target.marker===experienceMarker) throw new Error('DB experience được bảo vệ. Dùng db:setup -- --experience để kiểm tra đồng bộ, không reset.');
  if (target.custom_schemas || target.extensions)
    throw new Error('Unexpected schemas or public extensions. Use a separate demo database; nothing was reset.');

  // A direct dopmart reset is explicitly confirmed in local configuration.
  // Every other populated DB still needs our marker or verified legacy fixtures.
  if (target.populated && target.marker !== marker && !explicitlyConfirmed) {
    // Adopt only a canonical demo from the former one-time setup, not an arbitrary DB named *_demo.
    if (!target.legacy_tables || target.marker !== null && target.marker !== 'standard public schema')
      throw new Error('This DB is not a recognized DOP Mart demo. Nothing was reset.');
    const { rows: [legacy] } = await db.query(`SELECT
      (SELECT count(*) FROM public."Staff" WHERE (id,email) IN (
        ('seed-staff-1','tu.anh.admin@dopmart.vn'),
        ('seed-staff-2','hung.cuong.admin@dopmart.vn'),
        ('seed-staff-3','ngoc.anh.admin@dopmart.vn'))) = 3
      AND EXISTS (SELECT 1 FROM public."Order" WHERE id='demo-order-combo' AND "customerId"='seed-customer-2')
      AND EXISTS (SELECT 1 FROM public."Promotion" WHERE id='promo-demo-used' AND code='DEMOHETLUOT') AS safe`);
    if (!legacy.safe) throw new Error('This populated DB is not a recognized DOP Mart demo. Nothing was reset.');
  }
  await db.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
  await db.query(`COMMENT ON SCHEMA public IS '${marker}'`);
}

async function main() {
  applyDatabaseProfile();
  if (process.env.NODE_ENV === 'production') throw new Error('db:setup is disabled in production.');
  const databaseUrl = process.env.DATABASE_URL;
  const args = process.argv.slice(2);
  if (args.length && (args.length!==1 || !['--opening-offers','--experience'].includes(args[0]!))) throw new Error('Tham số db:setup không hợp lệ; không reset DB.');
  const openingOnly = args[0]==='--opening-offers';
  if (openingOnly) {
    const name = assertDemoTarget(databaseUrl); // No reset confirmation accepted in sync-only mode.
    const db = dbClient(databaseUrl!);
    try {
      await db.connect();
      await db.query('BEGIN');
      await db.query("SET LOCAL search_path TO public; SET LOCAL lock_timeout = '5s'; SET LOCAL TIME ZONE 'UTC'");
      const {rows:[lock]}=await db.query('SELECT pg_try_advisory_xact_lock(742019,30) AS held');
      if (!lock.held) throw new Error('Đang có thao tác setup DB.');
      const result=await syncDemoOpeningOffers(db,name,readFileSync(resolve('prisma/ddl.sql'),'utf8'),readFileSync(resolve('prisma/dml.production.sql'),'utf8'));
      await db.query('COMMIT');
      console.log(JSON.stringify(result,null,2));
    } catch(error) { await db.query('ROLLBACK').catch(()=>undefined); throw error; }
    finally { await db.end(); }
    return;
  }
  const experience = args[0]==='--experience';
  const name = experience ? assertExperienceTarget(databaseUrl) : assertDemoTarget(databaseUrl, process.env.DOPMART_CONFIRM_LOCAL_RESET);
  if (experience) {
    ensureSetupClient();
    const db=await connectDemo(databaseUrl!,name);
    try {
      await db.query('BEGIN');
      await db.query("SET LOCAL search_path TO public; SET LOCAL lock_timeout='5s'; SET LOCAL TIME ZONE 'UTC'");
      const {rows:[target]}=await db.query(`SELECT current_database() name, ${loopback} AS local,
        pg_get_userbyid(d.datdba)=current_user AS owned, pg_encoding_to_char(d.encoding)='UTF8' AS utf8,
        obj_description(to_regnamespace('public'),'pg_namespace') AS marker,
        EXISTS(SELECT FROM pg_class c WHERE c.relnamespace=to_regnamespace('public')) AS populated,
        pg_try_advisory_xact_lock(742019,30) AS locked FROM pg_database d WHERE d.datname=current_database()`);
      if(target.name!==name || !target.local || !target.owned || !target.utf8 || !target.locked)
        throw new Error('Sai DB test/local hoặc đang setup. Không ghi dữ liệu.');
      if(target.marker===experienceMarker) {
        // Rerun is intentionally non-destructive: keep purchases, edited data and credentials,
        // and ensure the 7 production-parity local accounts exist.
        const mirror=await ensureLocalMirrorAccounts(db,name);
        try {
          console.table(await verifyExperience(db,false));
          mirror.stage();
          await db.query('COMMIT');
        } catch(error) { mirror.discard(); throw error; }
        mirror.publish();
        console.log('Experience dataset already initialized; existing data preserved.');
        return;
      }
      if(target.populated || (target.marker!==null && target.marker!=='standard public schema'))
        throw new Error('DB đã có dữ liệu; không reset. Chọn DB experience mới, giữ DB cũ nguyên vẹn.');
      const report=createDemoLoginReport(name);
      let mirror:Awaited<ReturnType<typeof ensureLocalMirrorAccounts>>|undefined;
      try {
        await db.query(readFileSync(resolve('prisma/ddl.sql'),'utf8'));
        await db.query("COMMENT ON SCHEMA public IS 'DOP Mart disposable experience database v1'");
        await db.query("SELECT set_config('dopmart.demo_password_hashes',$1,true)",[JSON.stringify(report.hashes)]);
        await db.query("SELECT set_config('dopmart.experience_seed','v1',true)");
        await seedExperience(db);
        mirror=await ensureLocalMirrorAccounts(db,name);
        console.table(await verifyExperience(db,true));
        report.stage();
        mirror.stage();
        await db.query('COMMIT');
      } catch(error) { report.discard(); mirror?.discard(); throw error; }
      report.publish();
      mirror.publish();
      console.log('Experience DB ready: '+name);
      execFileSync(process.execPath,['--import','tsx','prisma/db-smoke-check.ts'],{cwd:process.cwd(),stdio:'inherit'});
    } catch(error) { await db.query('ROLLBACK').catch(()=>undefined); throw error; }
    finally { await db.end(); }
    return;
  }
  ensureSetupClient();
  const explicitlyConfirmed = name === 'dopmart';
  const root = process.cwd();
  const ddl = readFileSync(resolve('prisma/ddl.sql'), 'utf8');
  const dml = readFileSync(resolve('prisma/dml.sql'), 'utf8');
  const db = await connectDemo(databaseUrl!, name);
  try {
    const { rows: [lock] } = await db.query('SELECT pg_try_advisory_lock(742019, 30) AS held');
    if (!lock.held) throw new Error('A demo reset is already running.');
    await db.query('BEGIN');
    const credentials = await (async () => {
      try {
        await db.query("SET LOCAL search_path TO pg_catalog; SET LOCAL lock_timeout = '5s'; SET LOCAL TIME ZONE 'UTC'");
        await prepareReset(db, name, explicitlyConfirmed);
        await db.query('SET LOCAL search_path TO public');
        await db.query(ddl);
        const report = createDemoLoginReport(name);
        await db.query("SELECT set_config('dopmart.demo_password_hashes', $1, true)", [JSON.stringify(report.hashes)]);
        await db.query(dml);
        if (name!=='dopmart') {
          const opening=await syncDemoOpeningOffers(db,name,ddl,readFileSync(resolve('prisma/dml.production.sql'),'utf8'),true);
          if(opening.missingCombos.length||opening.missingPromotions.length) throw new Error('Thiếu ưu đãi khai trương trong seed demo: '+JSON.stringify(opening));
        }
        const inventory = await verifyDemoCatalog(db);
        console.table(inventory);
        report.stage();
        try {
          await db.query('COMMIT');
        } catch (error) {
          report.discard();
          throw error;
        }
        return report;
      } catch (error) {
        await db.query('ROLLBACK').catch(() => undefined);
        throw error;
      }
    })();
    credentials.publish();
    console.log(`DOP Mart demo DB ready: ${name}`);
    // Separate Prisma connection can only see the rebuilt schema after commit.
    try {
      execFileSync(process.execPath, ['--import', 'tsx', 'prisma/db-smoke-check.ts'], { cwd: root, stdio: 'inherit' });
    } catch {
      throw new Error('Demo reset already committed. Prisma smoke failed; inspect the error above instead of blindly resetting again.');
    }
  } finally {
    await db.end(); // Releases the advisory lock, including after report/smoke failure.
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
