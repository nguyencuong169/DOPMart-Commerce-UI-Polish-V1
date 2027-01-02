// Run as a non-root user with PostgreSQL 16+ binaries on PATH:
// node --experimental-strip-types --test apps/api/tests/production-reset.integration.mjs
// Never accept an existing DB, cluster, port, .env or login report as a fixture.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';
import { verifyPassword } from '../src/security.ts';

const api = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const active = 'dopmart-production';
const login = 'PROD_LOGIN_ACCOUNTS.generated.md';
const reset = '--confirm-reset=' + active;
const read = path => readFileSync(path, 'utf8');
const secret = () => randomBytes(24).toString('hex');
const openingManifest=JSON.parse(read(join(api,'prisma/dml.production.sql')).split('$opening_offers$')[1] || '{"combos":[],"items":[],"promotions":[]}');

function copyFixture(root) {
  const cwd = join(root, 'apps/api');
  for (const dir of ['src', 'prisma', 'node_modules/@prisma']) mkdirSync(join(cwd, dir), { recursive: true });
  for (const file of ['package.json', 'tsconfig.json', 'src/security.ts', 'src/database-profile.ts', 'src/media-roots.ts', 'prisma/production-media.ts',
    'prisma/db-setup-production.ts', 'prisma/demo-opening-offers.ts', 'prisma/db-switch.ts', 'prisma/demo-target.ts', 'prisma/profile-update.ts', 'prisma/setup-client.ts',
    'prisma/production-schema.ts', 'prisma/production-schema.json',
    'prisma/production-backup.ts', 'prisma/production-reconcile.ts',
    'prisma/db-smoke-check.ts', 'prisma/schema.prisma', 'prisma/ddl.sql', 'prisma/dml.production.sql']) {
    copyFileSync(join(api, file), join(cwd, file));
  }
  for (const pkg of ['dotenv', 'tsx', 'prisma', 'pg']) {
    symlinkSync(dirname(require.resolve(pkg + '/package.json')), join(cwd, 'node_modules', pkg), 'dir');
  }
  for (const folder of ['products','categories']) {
    cpSync(join(api,'uploads',folder),join(cwd,'uploads',folder),{recursive:true,filter:src=>!src.endsWith('.thumbnails')});
  }
  // Prisma generate must write to a private client, even during concurrent tests.
  cpSync(dirname(require.resolve('@prisma/client/package.json')), join(cwd, 'node_modules/@prisma/client'), { recursive: true });
  return cwd;
}

test('production reset on a throwaway PostgreSQL cluster', async t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'dop-reset-')));
  const data = join(root, 'data');
  const privateBackup = realpathSync(mkdtempSync(join(tmpdir(), 'dop-backup-')));
  const env = { PATH: process.env.PATH, HOME: root, TMPDIR: root, LC_ALL: 'C',
    PRISMA_GENERATE_SKIP_AUTOINSTALL: '1', CHECKPOINT_DISABLE: '1', DOPMART_BACKUP_DIR: privateBackup };
  // Resolve npm-ci installed Prisma engines by default; explicit provisioned
  // offline paths are supported without inheriting database URLs or credentials.
  const platform = await require('@prisma/get-platform').getBinaryTargetForCurrentPlatform();
  const engines = require('@prisma/engines').getEnginesPath();
  env.PRISMA_QUERY_ENGINE_LIBRARY = process.env.PRISMA_QUERY_ENGINE_LIBRARY || join(engines, 'libquery_engine-' + platform + '.so.node');
  env.PRISMA_SCHEMA_ENGINE_BINARY = process.env.PRISMA_SCHEMA_ENGINE_BINARY || join(engines, 'schema-engine-' + platform);
  const run = (bin, ...args) => execFileSync(bin, args, { cwd: root, env, timeout: 45000, stdio: 'pipe' });
  let started = false, server;
  t.after(async () => {
    try {
      await server?.end();
    } finally {
      if (started) run('pg_ctl', '-D', data, '-m', 'fast', '-w', 'stop');
      rmSync(root, { recursive: true, force: true });
      rmSync(privateBackup, { recursive: true, force: true });
    }
  });
  const cwd = copyFixture(root);
  copyFileSync(join(api,'../..','package.json'),join(root,'package.json'));
  const adminPass = secret(), appPass = secret();
  writeFileSync(join(root, 'pw'), adminPass + '\n', { mode: 0o600 });
  run('initdb', '-D', data, '-U', 'fixture_admin', '--pwfile=pw', '--auth=scram-sha-256', '-E', 'UTF8', '--no-locale');
  const listener = createServer().listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const { port } = listener.address();
  await new Promise(resolve => listener.close(resolve));
  run('pg_ctl', '-D', data, '-l', join(root, 'postgres.log'), '-o',
    "-h 127.0.0.1 -p " + port + " -c timezone=Asia/Ho_Chi_Minh -c unix_socket_directories=''", '-w', 'start');
  started = true;

  const admin = 'postgresql://fixture_admin:' + adminPass + '@127.0.0.1:' + port + '/postgres';
  const url = name => 'postgresql://fixture_app:' + appPass + '@127.0.0.1:' + port + '/' + name + '?schema=public';
  const connect = async connectionString => {
    const client = new Client({ connectionString, connectionTimeoutMillis: 5000 });
    await client.connect();
    return client;
  };
  server = await connect(admin);
  const [identity] = (await server.query('SHOW data_directory')).rows;
  assert.equal(realpathSync(identity.data_directory), data);
  await server.query("CREATE ROLE fixture_app LOGIN NOCREATEDB PASSWORD '" + appPass + "'");
  const databases = async () => Object.fromEntries((await server.query(
    "SELECT datname, oid FROM pg_database WHERE datname LIKE 'dopmart-%'")).rows.map(r => [r.datname, r.oid]));
  // Client.end() closes the local socket; the server may still be removing the
  // matching backend. Observe teardown in this isolated fixture before the
  // next maintenance preflight. Never terminate a peer or weaken the guard.
  const waitForFixtureSessions = async (name, pid = null) => {
    const deadline = Date.now() + 3000;
    let sessions;
    do {
      ({ rows: sessions } = await server.query(
        'SELECT pid, state, application_name FROM pg_stat_activity WHERE datname=$1 AND ($2::integer IS NULL OR pid=$2)',
        [name, pid]));
      if (!sessions.length) return;
      await new Promise(resolve => setTimeout(resolve, 20));
    } while (Date.now() < deadline);
    assert.deepEqual(sessions, [], 'Fixture backend did not disconnect before maintenance: ' + name);
  };
  const closeFixtureClient = async (db, name) => {
    const pid = db.processID;
    await db.end();
    await waitForFixtureSessions(name, pid);
  };
  const sql = async (name, query) => {
    const db = await connect(url(name));
    try { return (await db.query(query)).rows; } finally { await closeFixtureClient(db, name); }
  };
  const profile = join(cwd, '.env'), report = join(root, login);
  const local = url('dopmart-local');
  const initial = 'DATABASE_URL=' + local + '\nDATABASE_URL_PRODUCTION=' + url(active) + '\nOTHER=keep\n';
  writeFileSync(profile, initial, { mode: 0o600 });
  const cli = (args, expected = 0, fault = '') => {
    const preload = fault ? ['--require', join(api, 'tests/production-reset-fault.cjs')] : [];
    const r = spawnSync(process.execPath, [...preload, '--import', 'tsx', ...args], {
      cwd, env: { ...env, DATABASE_ADMIN_URL: admin, DATABASE_URL: local, RESET_FIXTURE_FAULT: fault },
      encoding: 'utf8', timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'],
    });
    assert.ifError(r.error);
    const log = r.stdout + r.stderr;
    assert.ok(!log.includes(adminPass) && !log.includes(appPass), 'CLI exposed a connection password');
    assert.equal(r.status, expected, log);
    return log;
  };
  const setup = (args = [], code = 0, fault) => cli(['prisma/db-setup-production.ts', ...args], code, fault);
  const rootCommand = (...args) => execFileSync(process.platform==='win32'?'npm.cmd':'npm',
    ['run', ...args],{
      cwd:root,env:{...env,npm_config_cache:join(root,'.npm'),DATABASE_ADMIN_URL:admin,DATABASE_URL:local},
      encoding:'utf8',timeout:60000,stdio:['ignore','pipe','pipe'],
      ...(process.platform==='win32'?{shell:true}:{})
    });
  const checkRootSync = () => rootCommand('db:production','--','--check');
  const checkLogins = async (name, path) => {
    const accounts = await sql(name, 'SELECT email, "passwordHash" FROM "Staff" UNION ALL SELECT email, "passwordHash" FROM "Customer"');
    const pairs = new Map([...read(path).matchAll(/\x60([^\x60]+@dopmart\.vn)\x60 \| \x60([^\x60]+)\x60/g)].map(m => [m[1], m[2]]));
    assert.equal(pairs.size, 7);
    assert.equal(accounts.length, 7);
    for (const account of accounts) assert.ok(verifyPassword(pairs.get(account.email), account.passwordHash));
  };
  const baseline = async () => {
    await checkLogins(active, report);
    const [row] = await sql(active, `SELECT
      (SELECT count(*)::int FROM "Product" WHERE active AND "createdAt" IS NOT NULL) AS sku,
      (SELECT count(*)::int FROM "ProductUnit") AS units,
      (SELECT sum(quantity)::int FROM "Inventory") AS stock,
      (SELECT count(*)::int FROM "StockReceipt" WHERE reference='PN-PROD-OPENING-01' AND status='CONFIRMED') AS receipts,
      (SELECT count(*)::int FROM "Staff" WHERE active) AS staff,
      (SELECT count(*)::int FROM "Customer" WHERE "passwordHash" IS NOT NULL) AS customers,
      (SELECT count(*)::int FROM "Order") AS orders,
      (SELECT count(*)::int FROM "Promotion") AS promotions,
      (SELECT count(*)::int FROM "Combo") AS combos,
      (SELECT count(*)::int FROM "PrepaidPlan" WHERE active) AS plans,
      (SELECT count(*)::int FROM "Product" p JOIN "Inventory" i ON i."productId"=p.id
        JOIN "StockReceiptItem" l ON l."productId"=p.id AND l.quantity=i.quantity
        WHERE i.quantity=(SELECT sum(delta) FROM "StockMovement" WHERE "productId"=p.id)) AS balanced`);
    assert.deepEqual(row, { sku: 16, units: 17, stock: 66, receipts: 1, staff: 4, customers: 3,
      orders: 0, promotions: openingManifest.promotions.length, combos: openingManifest.combos.length, plans: 5, balanced: 16 });
    assert.deepEqual(await sql(active,'SELECT "faceValue",price FROM "PrepaidPlan" WHERE active ORDER BY "faceValue"'),[
      {faceValue:100000,price:100000},{faceValue:200000,price:190000},{faceValue:300000,price:280000},{faceValue:500000,price:470000},{faceValue:1000000,price:950000}
    ]);
    assert.match(cli(['prisma/db-switch.ts', 'status']), /Product.createdAt\s*:\s*OK/);
    assert.match(cli(['prisma/db-smoke-check.ts']), /all 49 models are queryable/);
  };

  const rootProfile = join(root, '.env');
  function assertNoStaging() {
    for (const dir of [root, cwd]) assert.deepEqual(readdirSync(dir).filter(f => f.startsWith('.dopmart-profile-')), []);
  }
  await t.test('invalid root profile blocks initial creation before touching the cluster', async () => {
    mkdirSync(rootProfile);
    try {
      assert.match(setup([], 1), /Đích profile/);
      assert.deepEqual(await databases(), {});
      assert.ok(read(profile) === initial);
    } finally { rmSync(rootProfile, { recursive: true }); }
    assertNoStaging();
  });
  await t.test('one root sync command checks missing production without creating it or requesting reset', async () => {
    assert.match(checkRootSync(), /DB chưa tồn tại.*Chỉ kiểm tra/s);
    assert.match(setup(['--sync'], 1), /Chưa xác nhận/);
    assert.match(setup(['--sync'], 1, 'sync-cancel'), /Đã hủy/);
    assert.match(setup(['--sync','--backup'], 1), /đã khởi tạo/);
    assert.deepEqual(await databases(), {});
    assert.ok(read(profile) === initial);
    assertNoStaging();
  });
  await t.test('first publication failure rolls back the schema and preserves prior credentials', async () => {
    writeFileSync(report, 'prior report', { mode: 0o600 });
    assert.match(setup(['--sync'], 1, 'sync-publish'), /simulated publish failure/);
    assert.equal((await sql(active, `SELECT to_regclass('public."Staff"') AS staff`))[0].staff, null);
    assert.ok(read(profile) === initial && read(report) === 'prior report');
    assert.deepEqual(readdirSync(root).filter(f => f.startsWith(login)), [login]);
    rmSync(report);
    assertNoStaging();
  });
  await t.test('sync check on trống remains read-only and busy bootstrap is rejected', async () => {
    assert.match(checkRootSync(), /DB trống.*Chỉ kiểm tra/s);
    assert.match(setup(['--sync'],1), /Chưa xác nhận/);
    const peer = await connect(url(active));
    try { assert.match(setup(['--sync'],1,'sync-accept'), /Dừng API/); }
    finally { await closeFixtureClient(peer, active); }
    assert.equal((await sql(active, `SELECT to_regclass('public."Staff"') AS staff`))[0].staff, null);
    assert.ok(read(profile) === initial);
    assertNoStaging();
  });
  await t.test('second profile rename failure restores the first file after a successful bootstrap', async () => {
    writeFileSync(rootProfile, 'ROOT=keep\n', { mode: 0o600 });
    const log = setup(['--sync'], 1, 'sync-profile');
    assert.match(log, /DB production đã commit.*Không chạy reset lại/);
    assert.ok(read(profile) === initial && read(rootProfile) === 'ROOT=keep\n');
    assertNoStaging();
    await checkLogins(active, report);
    cli(['prisma/db-switch.ts', 'production']);
    assert.ok(read(rootProfile).includes('ROOT=keep') && read(rootProfile).includes('DOPMART_DB_PROFILE=production'));
    assertNoStaging();
  });
  await baseline();
  await sql(active, 'CREATE TABLE sentinel AS SELECT 731 AS value');
  const original = await databases();
  assert.ok(original[active]);
  const oldLogin = read(report);
  cli(['prisma/db-switch.ts', 'local']);
  const before = read(profile);
  const unchanged = async () => {
    assert.deepEqual(await databases(), original);
    assert.deepEqual(await sql(active, 'SELECT * FROM sentinel'), [{ value: 731 }]);
    assert.ok(read(report) === oldLogin && read(profile) === before);
    assert.deepEqual(readdirSync(root).filter(f => f.startsWith(login)), [login]);
  };

  await t.test('refuses noninteractive replacement without confirmation and preserves another session', async () => {
    assert.match(setup([], 1), /terminal tương tác/);
    const peer = await connect(url(active));
    try {
      assert.match(setup([reset], 1), /Dừng API/);
      assert.equal((await peer.query('SELECT value FROM sentinel')).rows[0].value, 731);
    } finally { await closeFixtureClient(peer, active); }
    await unchanged();
  });
  await t.test('unrecognized marker blocks even an explicit reset', async () => {
    await sql(active, "COMMENT ON SCHEMA public IS 'unknown'");
    try {
      assert.match(setup([reset], 1), /không có dấu nhận diện/);
      await unchanged();
    } finally { await sql(active, "COMMENT ON SCHEMA public IS 'DOP Mart production pilot database'"); }
  });
  await t.test('failed reconciliation removes only the candidate', async () => {
    const file = join(cwd, 'prisma/dml.production.sql'), dml = read(file);
    try {
      writeFileSync(file, dml + '\nUPDATE "Inventory" SET quantity=quantity+1;');
      assert.match(setup([reset], 1), /Lệch tồn kho/);
    } finally { writeFileSync(file, dml); }
    await unchanged();
  });
  for (const [label, mutation, reason] of [
    ['missing inventory', `DELETE FROM "Inventory" WHERE "productId"='sku-07156';`, /Lệch tồn kho.*sku-07156/],
    ['missing receipt item', `DELETE FROM "StockReceiptItem" WHERE "productId"='sku-07156';`, /Lệch tồn kho.*sku-07156/],
    ['incomplete sale units', `DELETE FROM "ProductUnit" WHERE id='unit-07156-pack';`, /không khớp baseline/],
  ]) {
    await t.test(label + ' prevents activation', async () => {
      const file = join(cwd, 'prisma/dml.production.sql'), dml = read(file);
      try {
        writeFileSync(file, dml + '\n' + mutation);
        assert.match(setup([reset], 1), reason);
      } finally { writeFileSync(file, dml); }
      await unchanged();
    });
  }
  await t.test('busy candidate rejects the second ALTER and rolls back the first', async () => {
    assert.match(setup([reset], 1, 'busy-candidate'), /candidate rename SQLSTATE 55006/);
    await unchanged();
  });
  await t.test('failed report publication commits the reverse rename pair', async () => {
    const log = setup([reset], 1, 'publish');
    assert.match(log, /committed renames 2[\s\S]*committed renames 4[\s\S]*simulated publish failure/);
    await unchanged();
  });
  await t.test('successful swap preserves the old OID, data and credentials and selects production', async () => {
    setup([reset]);
    const after = await databases();
    const archive = Object.keys(after).find(name => name.startsWith(active + '-backup-'));
    assert.ok(archive && after[active] && after[active] !== original[active]);
    assert.deepEqual(after, { [active]: after[active], [archive]: original[active] });
    assert.deepEqual(await sql(archive, 'SELECT * FROM sentinel'), [{ value: 731 }]);
    assert.equal((await sql(active, "SELECT to_regclass('sentinel') AS value"))[0].value, null);
    const backup = report + '.' + archive + '.backup';
    assert.ok(read(backup) === oldLogin && read(report) !== oldLogin);
    await checkLogins(archive, backup);
    for (const path of [backup, report]) assert.equal(statSync(path).mode & 0o777, 0o600);
    const lines = read(profile).split('\n');
    for (const line of ['DATABASE_URL=' + url(active), 'DATABASE_URL_LOCAL=' + local, 'OTHER=keep',
      'DOPMART_DB_PROFILE=production']) assert.ok(lines.includes(line));
    await baseline();
  });
  await t.test('lost COMMIT acknowledgement is resolved by OID without dropping the prior archive', async () => {
    const first = await databases();
    assert.match(setup([reset], 0, 'lost-ack'), /committed renames 2/);
    const after = await databases();
    const added = Object.keys(after).filter(name => !(name in first));
    assert.equal(added.length, 1);
    assert.match(added[0], /^dopmart-production-backup-/);
    assert.equal(after[added[0]], first[active]);
    assert.ok(after[active] && after[active] !== first[active]);
    for (const name in first) if (name !== active) assert.equal(after[name], first[name]);
    await baseline();
  });
  await t.test('sync preserves OID, credentials and profile', async () => {
    const first = await databases();
    const previous = read(profile);
    assert.match(checkRootSync(), /DB đã khớp/);
    setup(['--sync']);
    assert.deepEqual(await databases(), first);
    assert.ok(read(profile) === previous);
    await checkLogins(active, report);
    assertNoStaging();
  });
  await t.test('root production command validates and selects existing profile; check, failure and local switch do not mutate database',async()=>{
    const initial=await sql(active,`SELECT count(*)::int AS n FROM "Product"`);
    const oid=(await databases())[active];
    rootCommand('db:local','--','--switch-only');
    const savedLocal=read(profile), savedRoot=read(rootProfile);
    assert.match(savedLocal,/DOPMART_DB_PROFILE=local/);
    assert.match(rootCommand('db:production','--','--check'),/DB đã khớp/);
    assert.equal(read(profile),savedLocal); assert.equal(read(rootProfile),savedRoot);
    await sql(active,`UPDATE "Inventory" SET quantity=quantity+1 WHERE "productId"='sku-07156'`);
    try {
      assert.match(setup(['--sync','--select-production'],1,'sync-accept'),/stock=1/);
      assert.equal(read(profile),savedLocal); assert.equal(read(rootProfile),savedRoot);
    } finally {await sql(active,`UPDATE "Inventory" SET quantity=quantity-1 WHERE "productId"='sku-07156'`);}
    assert.match(rootCommand('db:production'),/Đã chọn profile dopmart-production/);
    for(const file of [profile,rootProfile]){
      const content=read(file);
      assert.match(content,/DOPMART_DB_PROFILE=production/);
      assert.ok(content.includes('DATABASE_URL_LOCAL='+local));
      assert.ok(content.includes('DATABASE_URL='+url(active)));
    }
    assert.equal((await databases())[active],oid);
    assert.deepEqual(await sql(active,`SELECT count(*)::int AS n FROM "Product"`),initial);
    assert.match(rootCommand('db:status'),/Active DB name\s*:\s*dopmart-production/);
    const activeProfile=read(profile);
    assert.match(rootCommand('db:production'),/DB đã khớp/);
    assert.equal(read(profile),activeProfile);
  });
  const sync = (fault='sync-accept', code=0) => setup(['--sync'],code,fault);
  const syncReady = async (fault='sync-accept') => {
    await waitForFixtureSessions(active);
    return sync(fault);
  };
  const backupDir = privateBackup;
  const dumps = () => readdirSync(backupDir,{recursive:true}).filter(f => f.endsWith('.dump'));
  const query = text => sql(active,text);
  const count = async text => (await query(text))[0].n;

  // Compare the raw pre-sync rows, including Staff and PrepaidPlan. The migration
  // snapshot intentionally normalizes or excludes fields that sync may change.
  const backupState = async name => {
    const db = await connect(url(name));
    try {
      const { rows: tables } = await db.query(`
        SELECT table_name, quote_ident(table_name) AS identifier,
          array_agg(ARRAY[column_name,udt_name,is_nullable] ORDER BY ordinal_position) AS columns
        FROM information_schema.columns WHERE table_schema='public'
        GROUP BY table_name ORDER BY table_name`);
      assert.ok(tables.length > 0);
      const state = {};
      for (const { table_name, identifier, columns } of tables) {
        const { rows: [data] } = await db.query(`
          SELECT count(*) AS count, encode(sha256(string_agg(h,''::bytea ORDER BY h)),'hex') AS digest
          FROM (SELECT sha256(convert_to(to_jsonb(t)::text,'UTF8')) h FROM public.${identifier} t) q`);
        state[table_name] = { columns, ...data };
      }
      return state;
    } finally { await closeFixtureClient(db, name); }
  };
  const restoreArchive = async (target, archive) => {
    assert.match(target, /^fixture_restore[a-z_]*$/);
    await server.query(`CREATE DATABASE "${target}" OWNER fixture_app TEMPLATE template0`);
    // Restoring into an existing DB does not copy ALTER DATABASE settings.
    await server.query(`ALTER DATABASE "${target}" SET timezone TO 'UTC'`);
    execFileSync('pg_restore', ['-w', '-h', '127.0.0.1', '-p', String(port), '-U', 'fixture_admin', '-d', target, '-1', '-e', archive],
      { env: { ...env, PGPASSWORD: adminPass }, timeout: 30000 });
    assert.deepEqual(await sql(target, 'SHOW TimeZone'), [{ TimeZone: 'UTC' }]);
  };
  const syncAndRestore = async target => {
    const before = await backupState(active);
    const prior = dumps();
    const log = await syncReady();
    const fresh = dumps().filter(file => !prior.includes(file));
    assert.equal(fresh.length, 1);
    const archive = join(backupDir, fresh[0]);
    assert.equal(read(archive + '.sha256').split(' ')[0], createHash('sha256').update(readFileSync(archive)).digest('hex'));
    await restoreArchive(target,archive);
    assert.deepEqual(await backupState(target), before);
    t.diagnostic(`${target}: verified ${Object.keys(before).length} tables, UTC`);
    return log;
  };

  await t.test('preflight refuses drift, partial migration and invalid data without backup or credential writes',async () => {
    const credentials=read(report);
    for (const [damage,repair,pattern] of [
      ['ALTER TABLE "OrderCostAdjustment" DROP CONSTRAINT "OrderCostAdjustment_orderItemId_fkey"',
        'ALTER TABLE "OrderCostAdjustment" ADD CONSTRAINT "OrderCostAdjustment_orderItemId_fkey" FOREIGN KEY ("orderItemId") REFERENCES "OrderItem"(id) ON UPDATE CASCADE ON DELETE RESTRICT', /OrderCostAdjustment_orderItemId_fkey/],
      ['DROP INDEX "OrderCostAdjustment_orderItemId_idx"; CREATE INDEX "OrderCostAdjustment_orderItemId_idx" ON "OrderCostAdjustment"("receiptItemId")',
        'DROP INDEX "OrderCostAdjustment_orderItemId_idx"; CREATE INDEX "OrderCostAdjustment_orderItemId_idx" ON "OrderCostAdjustment"("orderItemId")', /OrderCostAdjustment_orderItemId_idx/],
      ['ALTER TABLE "OrderCostAdjustment" DROP CONSTRAINT "OrderCostAdjustment_check"; ALTER TABLE "OrderCostAdjustment" ADD CONSTRAINT "OrderCostAdjustment_check" CHECK(amount<>0)',
        'ALTER TABLE "OrderCostAdjustment" DROP CONSTRAINT "OrderCostAdjustment_check"; ALTER TABLE "OrderCostAdjustment" ADD CONSTRAINT "OrderCostAdjustment_check" CHECK(amount<>0 AND amount="correctedCost"-"previousCost")', /OrderCostAdjustment_check/],
      ['ALTER TABLE "PrepaidCard" DROP COLUMN revision','ALTER TABLE "PrepaidCard" ADD COLUMN revision integer NOT NULL DEFAULT 0', /nâng cấp dở/],
      ['DROP INDEX "Product_active_id_idx"; CREATE INDEX "Product_active_id_idx" ON "Product"(id)',
        'DROP INDEX "Product_active_id_idx"; CREATE INDEX "Product_active_id_idx" ON "Product"(active,id)', /Product_active_id_idx/],
      ['UPDATE "Inventory" SET quantity=quantity+1','UPDATE "Inventory" SET quantity=quantity-1',/stock=16/],
      ['UPDATE "Inventory" SET "reservedQuantity"=1','UPDATE "Inventory" SET "reservedQuantity"=0',/holds=/],
      ['UPDATE "Staff" SET active=false','UPDATE "Staff" SET active=true',/Xung đột tài khoản/],
    ]) {
      await query(damage);
      try { assert.match(sync('sync-accept',1),pattern); } finally { await query(repair); }
    }
    assert.equal(read(report),credentials);
    assert.deepEqual(readdirSync(privateBackup),[]);
  });
  await t.test('combo cart identity is not physical stock; real inventory drift still blocks with exact SKU',async()=>{
    const combo=openingManifest.combos[0], id='combo:'+combo.id;
    const hadCategory=await count(`SELECT count(*)::int n FROM "Category" WHERE id='combo'`);
    const backupCount=dumps().length;
    // Real helper used by cart/group/wishlist, using the private fixture DB.
    await query(`UPDATE "Combo" SET status='active' WHERE id='${combo.id}'`);
    const script=`const {PrismaClient}=require('@prisma/client'); const {ensureComboReference}=require('./src/combo-offers.ts');
      (async()=>{const db=new PrismaClient({datasourceUrl:process.env.DATABASE_URL});try{await ensureComboReference(db,${JSON.stringify(id)},1)}finally{await db.$disconnect()}})().catch(e=>{console.error(e.message);process.exitCode=1});`;
    try {
      const invoked=spawnSync(process.execPath,['--import','tsx','-e',script],{cwd:api,env:{...env,DATABASE_URL:url(active)},encoding:'utf8',timeout:30000});
      assert.equal(invoked.status,0,invoked.stderr);
      assert.deepEqual(await query(`SELECT active,category,(SELECT count(*)::int FROM "Inventory" WHERE "productId"=p.id) AS inventory FROM "Product" p WHERE id='${id}'`),
        [{active:false,category:'combo',inventory:0}]);
      const stable=await backupState(active);
      assert.match(checkRootSync(),/DB đã khớp/);
      assert.match(rootCommand('db:production'),/DB đã khớp/);
      assert.deepEqual(await backupState(active),stable);
      assert.equal(dumps().length,backupCount);
      // Exact same code must still reject a missing inventory on a real SKU.
      const sku='sku-07156';
      const [inv]=await query(`SELECT * FROM "Inventory" WHERE "productId"='${sku}'`);
      await query(`DELETE FROM "Inventory" WHERE "productId"='${sku}'`);
      try {
        const failure=setup(['--sync','--check'],1);
        assert.match(failure,/holds=1, stock=1/);
        assert.match(failure,/sku-07156.*tồn=thiếu.*giữ=thiếu.*đơn mở=0/);
        assert.doesNotMatch(failure,new RegExp(id));
      } finally {
        await query(`INSERT INTO "Inventory" ("productId",quantity,"reservedQuantity","updatedAt") VALUES ('${sku}',${inv.quantity},${inv.reservedQuantity},'${inv.updatedAt.toISOString()}')`);
      }
      // A synthetic identity with actual stock movement is not exempt.
      await query(`INSERT INTO "StockMovement" (id,"productId",delta,reason) VALUES ('fixture-invalid-combo-stock','${id}',1,'QA')`);
      try {
        const failure=setup(['--sync','--check'],1);
        assert.match(failure,/holds=1, stock=1/);
        assert.match(failure,new RegExp(id));
      } finally {await query(`DELETE FROM "StockMovement" WHERE id='fixture-invalid-combo-stock'`);}
    } finally {
      await query(`DELETE FROM "Product" WHERE id='${id}'; UPDATE "Combo" SET status='paused' WHERE id='${combo.id}'`);
      if(!hadCategory)await query(`DELETE FROM "Category" WHERE id='combo' AND NOT EXISTS(SELECT 1 FROM "Product" WHERE category='combo')`);
    }
    assert.equal(dumps().length,backupCount);
  });
  await t.test('dry run, missing confirmation, busy DB, cancellation and backup failures never migrate',async () => {
    await query('ALTER TABLE "GroupOrder" DROP COLUMN "memberAllocationSnapshot"');
    const missing = async () => assert.equal(await count(`SELECT count(*)::int n FROM information_schema.columns
      WHERE table_name='GroupOrder' AND column_name='memberAllocationSnapshot'`),0);
    assert.match(setup(['--sync','--check']),/Chỉ kiểm tra/);
    assert.match(setup(['--sync'],1),/Chưa xác nhận/);
    assert.match(sync('sync-cancel',1),/Đã hủy/);
    const peer=await connect(url(active));
    try { assert.match(sync('sync-accept',1),/Dừng API/); } finally {await closeFixtureClient(peer, active);}
    assert.deepEqual(readdirSync(privateBackup),[]);
    assert.match(sync('sync-backup-in-repo',1),/ngoài thư mục mã nguồn/);
    assert.ok(!readdirSync(root).includes('unexpected-backup'));
    await missing();
    for (const failure of ['sync-no-dump','sync-no-restore']) {
      assert.match(sync(failure,1),/Backup chưa đạt/);
      await missing();
      assert.equal(dumps().length,0);
    }
    const prices=await query('SELECT id,price FROM "Product" ORDER BY id');
    assert.match(sync('sync-drift',1),/ngoài kế hoạch: Product/);
    assert.deepEqual(await query('SELECT id,price FROM "Product" ORDER BY id'),prices);
    await missing();
    assert.equal(dumps().length,1);
  });
  await t.test('legacy migration, financial checks, verified restore and repeat sync',async () => {
    const original=await databases(), profileBefore=read(profile);
    await query(`ALTER TABLE "ProductUnit" DROP CONSTRAINT "ProductUnit_price_nonnegative", DROP CONSTRAINT "ProductUnit_multiplier_positive";
      ALTER TABLE "PrepaidCard" DROP COLUMN revision, DROP COLUMN suspended, DROP COLUMN reversed, DROP COLUMN "linkIssuedAt";
      ALTER TABLE "PrepaidPurchase" DROP COLUMN "recipientId", DROP COLUMN "expiresAt", DROP CONSTRAINT "PrepaidPurchase_confirmation",
        ADD CONSTRAINT "PrepaidPurchase_confirmation" CHECK (
        (status='PENDING' AND "paymentReference" IS NULL AND "confirmedAt" IS NULL AND "confirmedByStaffId" IS NULL)
        OR (status='CONFIRMED' AND "paymentReference" IS NOT NULL AND "confirmedAt" IS NOT NULL AND "confirmedByStaffId" IS NOT NULL));
      ALTER TABLE "PrepaidEntry" DROP CONSTRAINT "PrepaidEntry_kind_amount",
        ADD CONSTRAINT "PrepaidEntry_kind_amount" CHECK (
        (kind='ISSUE' AND "orderId" IS NULL AND amount>0)
        OR (kind='DEBIT' AND "orderId" IS NOT NULL AND amount<0)
        OR (kind='REFUND' AND "orderId" IS NOT NULL AND amount>0));
      UPDATE "PrepaidPlan" SET active=false WHERE "faceValue" IN (200000,300000);
      INSERT INTO "AuditLog"(id,action) VALUES ('audit','PREPAID_PLAN_ACTIVE:prod-prepaid-300:false');
      DELETE FROM "PrepaidPlan" WHERE "faceValue"=500000;
      DELETE FROM "Staff" WHERE id='prod-staff-anhltn';
      UPDATE "Staff" SET name='old' WHERE id='prod-staff-cuongnh';
      INSERT INTO "PrepaidPurchase"(id,"planId","buyerCustomerId",key,name,"faceValue",price,mode,status,"paymentReference","confirmedAt","confirmedByStaffId") VALUES
       ('paid','prod-prepaid-100','prod-user-cuongnh','1','gift',100000,100000,'gift','CONFIRMED','pay',now(),'prod-staff-super'),
       ('pending','prod-prepaid-100','prod-user-cuongnh','2','gift',100000,100000,'gift','PENDING',null,null,null);
      INSERT INTO "PrepaidCard"(id,"purchaseId","faceValue",balance) VALUES ('gift','paid',100000,99999);
      INSERT INTO "PrepaidEntry"(id,"cardId",kind,amount) VALUES ('entry','gift','ISSUE',100000)`);
    assert.match(setup(['--sync','--check'],1),/card_balance=1/);
    await query('UPDATE "PrepaidCard" SET balance=100000');
    const log = await syncAndRestore('fixture_restore');
    assert.match(log,/legacy/);
    assert.match(log,/đối soát thành công/);
    assert.deepEqual(await databases(),original);
    assert.equal(read(profile),profileBefore);
    assert.equal(await count(`SELECT count(*)::int n FROM "PrepaidPurchase" p,"PrepaidCard" c
      WHERE status='PENDING' AND p."expiresAt"=c."linkIssuedAt"+interval '24 hours' AND c.balance=100000`),1);
    assert.equal(await count('SELECT count(*)::int n FROM "PrepaidPlan" WHERE NOT active AND "faceValue"=300000'),1);
    assert.equal(await count('SELECT count(*)::int n FROM "PrepaidPlan" WHERE active'),4);
    await checkLogins(active,report);
    const loginBefore=read(report), afterSync=dumps();
    assert.match(setup(['--sync']),/DB đã khớp/);
    assert.equal(read(report),loginBefore);
    assert.deepEqual(dumps(),afterSync);
    assert.deepEqual(await sql('fixture_restore',`SELECT balance FROM "PrepaidCard"`),[{balance:100000}]);
    assert.equal((await sql('fixture_restore',`SELECT count(*)::int n FROM information_schema.columns WHERE table_name='PrepaidCard' AND column_name='revision'`))[0].n,0);
    assert.equal((await sql('fixture_restore','SELECT count(*)::int n FROM "Staff"'))[0].n,3);
  });

  await t.test('missing cost-adjustment table: root preflight, verified restore, exact schema and no-op with history',async () => {
    const original=await databases(), profileBefore=read(profile), loginBefore=read(report);
    // Simulate the pre-feature production schema. No historical adjustments exist here.
    await query('DROP TABLE "OrderCostAdjustment"');
    const exists=async()=>(await query(`SELECT to_regclass('public."OrderCostAdjustment"')::text AS name`))[0].name!==null;
    assert.match(checkRootSync(),/Thêm bảng OrderCostAdjustment/);
    assert.equal(await exists(),false);
    assert.match(await syncAndRestore('fixture_restore_cost'),/đối soát thành công/);
    assert.equal(await exists(),true);
    assert.equal(await count('SELECT count(*)::int n FROM "OrderCostAdjustment"'),0);
    assert.deepEqual(await databases(),original);
    assert.equal(read(profile),profileBefore);
    assert.equal(read(report),loginBefore);
    assert.equal((await sql('fixture_restore_cost',`SELECT to_regclass('public."OrderCostAdjustment"') AS name`))[0].name,null);

    // The standard completed-sale, stock movement and immutable adjustment fixture.
    await query(`INSERT INTO "Order"(id,"customerId",status,subtotal,total)
      VALUES ('cost-order','prod-user-cuongnh','completed',12500,12500);
      INSERT INTO "OrderItem"(id,"orderId","productId",quantity,"unitPrice","unitCostAtSale","unitMultiplier")
      VALUES ('cost-line','cost-order','sku-54590',1,12500,10900,1);
      UPDATE "Inventory" SET quantity=quantity-1 WHERE "productId"='sku-54590';
      INSERT INTO "StockMovement"(id,"productId",delta,reason) VALUES ('cost-movement','sku-54590',-1,'ORDER_DELIVERED:cost-order');
      INSERT INTO "AuditLog"(id,action) VALUES ('cost-audit','RECEIPT_COST_CORRECTION');
      INSERT INTO "OrderCostAdjustment"(id,"receiptItemId","orderItemId","auditId","previousCost","correctedCost",amount)
      VALUES ('cost-adjustment','sri-prod-sku-54590','cost-line','cost-audit',10900,11000,100)`);
    const entry=await query('SELECT *,xmin::text AS revision FROM "OrderCostAdjustment"');
    const accountRevisions=await query('SELECT id,xmin::text AS revision FROM "Staff" ORDER BY id');
    const planRevisions=await query('SELECT id,xmin::text AS revision FROM "PrepaidPlan" ORDER BY id');
    const noOpBaseline=dumps();
    assert.match(checkRootSync(), /DB đã khớp/);
    assert.match(setup(['--sync']), /DB đã khớp/);
    assert.deepEqual(await query('SELECT *,xmin::text AS revision FROM "OrderCostAdjustment"'),entry);
    assert.deepEqual(await query('SELECT id,xmin::text AS revision FROM "Staff" ORDER BY id'),accountRevisions);
    assert.deepEqual(await query('SELECT id,xmin::text AS revision FROM "PrepaidPlan" ORDER BY id'),planRevisions);
    assert.deepEqual(dumps(),noOpBaseline);
    assert.equal(read(report),loginBefore);
    // Deliberate row/link corruption must stop without rewriting this audit history.
    await query(`UPDATE "OrderCostAdjustment" SET "receiptItemId"='sri-prod-sku-44171' WHERE id='cost-adjustment'`);
    assert.match(setup(['--sync','--check'],1),/cost_adjustment_links=1/);
    await query(`UPDATE "OrderCostAdjustment" SET "receiptItemId"='sri-prod-sku-54590' WHERE id='cost-adjustment'`);
    // A receipt referenced by a cost adjustment must already have been posted.
    const [receipt] = await query(`SELECT id,status,\"confirmedAt\" FROM \"StockReceipt\" WHERE id='rcpt-prod-opening-01'`);
    await query(`UPDATE \"StockReceipt\" SET status='DRAFT',\"confirmedAt\"=NULL WHERE id='rcpt-prod-opening-01'`);
    try { assert.match(setup(['--sync','--check'],1),/cost_adjustment_links=1/); }
    finally { await query(`UPDATE \"StockReceipt\" SET status='CONFIRMED',\"confirmedAt\"='${receipt.confirmedAt.toISOString()}' WHERE id='rcpt-prod-opening-01'`); }
    // Other additive migrations must not reset existing adjustments, either.
    await query('ALTER TABLE "GroupOrder" DROP COLUMN "memberAllocationSnapshot"');
    const history=await query('SELECT *,xmin::text AS revision FROM "OrderCostAdjustment"');
    assert.match(await syncAndRestore('fixture_restore_history'), /đối soát thành công/);
    assert.deepEqual(await query('SELECT *,xmin::text AS revision FROM "OrderCostAdjustment"'),history);
    // Keep the shared fixture's later cases independent.
    await query(`DELETE FROM "OrderCostAdjustment" WHERE id='cost-adjustment';
      DELETE FROM "AuditLog" WHERE id='cost-audit';
      DELETE FROM "StockMovement" WHERE id='cost-movement';
      UPDATE "Inventory" SET quantity=quantity+1 WHERE "productId"='sku-54590';
      DELETE FROM "OrderItem" WHERE id='cost-line';
      DELETE FROM "Order" WHERE id='cost-order'`);
  });
  await t.test('versioned backup checks media, restore target and new writes on source', async () => {
    const path = 'classifieds/' + 'a'.repeat(32) + '/' + 'b'.repeat(36) + '.webp';
    const image = join(cwd, 'uploads', path);
    mkdirSync(dirname(image), {recursive:true});
    const bytes = readFileSync(join(cwd,'uploads/categories/drinks.webp'));
    writeFileSync(image,bytes);
    await query(`INSERT INTO "ClassifiedPost"(id,"ownerId","requestId",type,title,body,contact,"updatedAt","expiresAt")
      VALUES ('restore-post','prod-user-cuongnh',repeat('x',32),'Chia sẻ','QA','QA','QA',now(),now()+interval '1 day');
      INSERT INTO "ClassifiedImage"(id,"postId",path) VALUES ('photo','restore-post','uploads/${path}')`);
    const before = await backupState(active);
    const prior = dumps();
    assert.match(rootCommand('db:production','--','--backup'),/Backup đã kiểm tra/);
    assert.deepEqual(await backupState(active),before);
    const [fresh] = dumps().filter(name => !prior.includes(name));
    const archive = join(privateBackup,fresh);
    const dir = dirname(archive);
    const saved = join(dir,'media',path);
    assert.deepEqual(readFileSync(saved),bytes);
    const stage = join(root,'restored-media');
    cpSync(join(dir,'media'),stage,{recursive:true});
    env.DOPMART_ARCHIVE_DIR = dir;
    env.DOPMART_RESTORE_MEDIA_DIR = stage;
    env.DOPMART_RESTORE_URL = url(active);
    // A completed CLI/client can exit before PostgreSQL removes its backend from
    // pg_stat_activity. Wait for this disposable fixture's own sessions to close
    // before asserting a different guard; never terminate or ignore sessions.
    const waitForFixtureIdle = async () => {
      const target = decodeURIComponent(new URL(env.DOPMART_RESTORE_URL).pathname.slice(1));
      assert.ok(target === active || /^fixture_restore[a-z_]*$/.test(target));
      const deadline = Date.now() + 10000;
      let waited = false;
      for (;;) {
        const {rows} = await server.query(
          'SELECT datname, count(*)::int AS sessions FROM pg_stat_activity WHERE datname=ANY($1::text[]) GROUP BY datname',
          [[active,target]]);
        if (!rows.length) {
          if (waited) t.diagnostic('Waited for closed fixture PostgreSQL sessions to disappear');
          return;
        }
        assert.ok(Date.now() < deadline, 'Fixture sessions did not close: '+JSON.stringify(rows));
        waited = true;
        await new Promise(resolve => setTimeout(resolve,50));
      }
    };
    const check = async (code=0) => {
      await waitForFixtureIdle();
      return setup(['--sync','--restore-check'],code);
    };
    assert.match(await check(1),/DB phục hồi riêng/);
    assert.match(rootCommand('db:production','--','--verify-backup'),/khớp SHA-256/);
    writeFileSync(saved,'other');
    assert.match(setup(['--verify-backup'],1),/Ảnh sai SHA-256/);
    writeFileSync(saved,bytes);
    const manifest = join(dir,'manifest.json');
    const json = readFileSync(manifest);
    writeFileSync(manifest,'{}');
    assert.match(setup(['--verify-backup'],1),/SHA-256 manifest/);
    writeFileSync(manifest,json);
    const dump = readFileSync(archive);
    writeFileSync(archive,dump.subarray(0,128));
    assert.match(setup(['--verify-backup'],1),/SHA-256 dump/);
    writeFileSync(archive,dump);
    const name = 'fixture_restore_check';
    env.DOPMART_RESTORE_URL = url(name);
    await restoreArchive(name,archive);
    await waitForFixtureIdle();
    const busyRestore = await connect(url(name));
    try {
      await busyRestore.query('SELECT 1');
      // Intentionally bypass the fixture wait to prove the production guard
      // still rejects a genuinely connected restore database.
      assert.match(setup(['--sync','--restore-check'],1),/Kiểm tra marker, UTC và kết nối khác/);
    } finally { await closeFixtureClient(busyRestore, name); }
    await waitForFixtureIdle();
    assert.match(rootCommand('db:production','--','--restore-check'),/Chỉ đối chiếu/);
    writeFileSync(join(stage,path),'newer bytes');
    assert.match(await check(1),/Ảnh sai SHA-256/);
    writeFileSync(join(stage,path),bytes);
    writeFileSync(image,'different bytes');
    assert.match(await check(1),/Ảnh sai SHA-256/);
    writeFileSync(image,bytes);
    await sql(name, 'UPDATE "Product" SET price=price+1');
    assert.match(await check(1),/DB phục hồi lệch.*Product/);
    await sql(name, 'UPDATE "Product" SET price=price-1');
    await query(`INSERT INTO "Order"(id,"customerId",status,subtotal,total)
      VALUES ('after','prod-user-cuongnh','pending',12500,12500);
      INSERT INTO "OrderItem"(id,"orderId","productId",quantity,"unitPrice") VALUES ('new-line','after','sku-54590',1,12500);
      UPDATE "Inventory" SET "reservedQuantity"=1 WHERE "productId"='sku-54590'`);
    const changed = await backupState(active);
    const refused = await check(1);
    for (const table of ['Order','OrderItem','Inventory']) assert.ok(refused.includes(table),refused);
    assert.deepEqual(await backupState(active),changed);
    await query(`DELETE FROM "OrderItem" WHERE id='new-line'; DELETE FROM "Order" WHERE id='after';
      UPDATE "Inventory" SET "reservedQuantity"=0 WHERE "productId"='sku-54590'`);
    await query(`UPDATE "PrepaidEntry" SET "createdAt"="createdAt"+interval '1 second' WHERE id='entry'`);
    assert.match(await check(1),/DB nguồn lệch.*PrepaidEntry/);
    await query(`UPDATE "PrepaidEntry" SET "createdAt"="createdAt"-interval '1 second' WHERE id='entry'`);
    assert.match(await check(),/Chỉ đối chiếu/);
    rmSync(image);
    assert.match(setup(['--sync','--backup'],1),/Thiếu ảnh/);
    assert.equal(dumps().length,prior.length+1);
    await query(`DELETE FROM "ClassifiedImage" WHERE id='photo'; DELETE FROM "ClassifiedPost" WHERE id='restore-post'`);
  });

  await t.test('recover only DB-matching credentials after lost sync acknowledgement or failed publication', async () => {
    const staged = () => readdirSync(root).filter(name=>name.startsWith(login+'.') && name.endsWith('.tmp'));
    const recover = (code=0) => setup(['--sync','--recover-report'],code);
    const published = read(report);
    await query(`DELETE FROM "Staff" WHERE id='prod-staff-anhltn'`);
    const incomplete = await backupState(active);
    assert.match(sync('sync-rejected',1),/Chưa xác nhận COMMIT/);
    assert.match(recover(1),/Không có báo cáo/);
    assert.deepEqual(await backupState(active),incomplete);
    assert.equal(read(report),published);
    for (const fault of ['sync-lost','sync-publish']) {
      const old = read(report);
      await query(`DELETE FROM "Staff" WHERE id='prod-staff-anhltn'`);
      assert.match(sync(fault,1), /Chưa xác nhận COMMIT|không xuất được báo cáo/);
      const state = await backupState(active);
      const prior = dumps();
      assert.equal(read(report),old);
      assert.match(setup(['--sync','--check'],1),/--recover-report/);
      assert.match(setup(['--sync'],1),/--recover-report/);
      assert.equal(read(report),old);
      assert.match(rootCommand('db:production','--','--recover-report'),/Đã xuất/);
      assert.notEqual(read(report),old);
      await checkLogins(active,report);
      assert.match(recover(1),/Không có báo cáo/);
      assert.match(setup(['--sync','--check']),/DB đã khớp/);
      assert.deepEqual(await backupState(active),state);
      assert.deepEqual(dumps(),prior);
    }
    assert.equal(staged().length,3);
    for(const file of staged()) rmSync(join(root,file));
  });

  await t.test('cancelled DOP portion requires an exact refund while the partner still holds stock',async () => {
    await query(`INSERT INTO "PartnerStore"(id,name) VALUES ('ps','partner');
      INSERT INTO "Order"(id,"customerId",status,subtotal,total,"prepaidAmount")
        VALUES ('split','prod-user-cuongnh','pending',11000,11000,5000);
      INSERT INTO "SellerOrder"(id,"orderId","sellerKey","partnerStoreId","sellerName",status,subtotal,total) VALUES
        ('dop','split','DOP',NULL,'DOP','cancelled',5000,5000),('other','split','STORE:ps','ps','partner','pending',6000,6000);
      INSERT INTO "OrderItem"(id,"orderId","productId",quantity,"unitPrice","unitMultiplier","sellerOrderId") VALUES
        ('a','split','sku-54590',1,5000,1,'dop'),('b','split','sku-44171',1,6000,4,'other');
      UPDATE "Inventory" SET "reservedQuantity"=4 WHERE "productId"='sku-44171';
      UPDATE "PrepaidCard" SET balance=95000,"claimedAt"=now(),"ownerCustomerId"='prod-user-cuongnh' WHERE id='gift';
      INSERT INTO "PrepaidEntry"(id,"cardId",kind,amount,"orderId") VALUES ('debit','gift','DEBIT',-5000,'split')`);
    assert.match(setup(['--sync','--check'],1),/card_order_refund=1/);
    await query(`UPDATE "PrepaidCard" SET balance=100000;
      INSERT INTO "PrepaidEntry"(id,"cardId",kind,amount,"orderId") VALUES ('refund','gift','REFUND',5000,'split')`);
    assert.match(setup(['--sync','--check']),/DB đã khớp/);
    await query('UPDATE "Order" SET total=11001');
    assert.match(setup(['--sync','--check'],1),/orders=1/);
    await query('UPDATE "Order" SET total=11000,"prepaidAmount"=0');
    assert.match(setup(['--sync','--check'],1),/order_debit=1/);
  });
  await t.test('missing card and cost schema initializes empty ledgers and preserves existing order totals',async () => {
    await query(`DROP TABLE "PrepaidEntry","PrepaidCard","PrepaidPurchase","PrepaidPlan","OrderCostAdjustment";
      ALTER TABLE "Order" DROP COLUMN "prepaidAmount";
      INSERT INTO "Order"(id,"customerId",status,subtotal,total) VALUES ('old','prod-user-cuongnh','cancelled',12000,12000);
      INSERT INTO "OrderItem"(id,"orderId","productId",quantity,"unitPrice","unitMultiplier") VALUES ('line','old','sku-54590',1,12000,4)`);
    assert.match(await syncAndRestore('fixture_restore_absent'),/absent/);
    assert.deepEqual(await query('SELECT id,total,"prepaidAmount" FROM "Order" ORDER BY id'),[
      {id:"old",total:12000,prepaidAmount:0},{id:"split",total:11000,prepaidAmount:0}
    ]);
    assert.equal(await count('SELECT count(*)::int n FROM "PrepaidEntry"'),0);
    assert.equal(await count('SELECT count(*)::int n FROM "OrderCostAdjustment"'),0);
    assert.match(await syncReady(),/DB đã khớp/);
  });
  await t.test('opening drafts: only missing offers, live price, disabled and deleted intent preserved, exact rows and idempotent', async () => {
    const [combo,archived,removed,unavailable]=openingManifest.combos;
    const [promotion,editedPromotion]=openingManifest.promotions;
    assert.equal(openingManifest.combos.length,5);
    assert.equal(openingManifest.items.length,14);
    assert.equal(openingManifest.promotions.length,5);
    // Simulate a pre-campaign populated installation: some seeds genuinely absent,
    // others edited/archived/removed by an operator and one SKU no longer eligible.
    await query(`DELETE FROM "Combo" WHERE id IN ('${combo.id}','${removed.id}','${unavailable.id}');
      DELETE FROM "Promotion" WHERE id='${promotion.id}';
      DELETE FROM "AuditLog" WHERE id IN ('audit-opening-seed-${combo.id}','audit-opening-seed-${unavailable.id}','audit-opening-seed-${promotion.id}');
      UPDATE "Combo" SET name='Operator archive', "isActive"=false WHERE id='${archived.id}';
      UPDATE "Promotion" SET value=2500,active=true WHERE id='${editedPromotion.id}';
      UPDATE "ProductUnit" SET price=price+100 WHERE id='unit-07156-box';
      UPDATE "Product" SET active=false WHERE id='sku-21761';`);
    const offerTables=['Combo','ComboItem','Promotion','AuditLog'];
    const existingOffers=Object.fromEntries(await Promise.all(offerTables.map(async table=>[table,
      await query('SELECT to_jsonb(t) AS row FROM "'+table+'" t ORDER BY id')])));
    const before=await backupState(active), previousReport=read(report), previousProfile=read(profile), previousOid=(await databases())[active];
    const plan=setup(['--sync','--check']);
    assert.match(plan,new RegExp('Tạo combo khai trương tạm dừng '+combo.code));
    assert.match(plan,new RegExp('Tạo voucher khai trương chưa bật '+promotion.code));
    assert.match(plan,new RegExp('Không tạo bản nháp khai trương: '+unavailable.code));
    assert.doesNotMatch(plan,new RegExp('Tạo combo khai trương tạm dừng '+removed.code));
    assert.deepEqual(await backupState(active),before);
    assert.match(sync('sync-opening-drift',1),/Bản nháp khai trương không khớp kế hoạch/);
    assert.deepEqual(await backupState(active),before);
    const backupCount=dumps().length;
    assert.match(await syncReady(),/Đã đồng bộ và đối soát thành công/);
    assert.equal(dumps().length,backupCount+1);
    const after=await backupState(active);
    for (const table of Object.keys(before)) if(!offerTables.includes(table)) assert.deepEqual(after[table],before[table],table);
    for (const table of offerTables) {
      const rows=await query('SELECT to_jsonb(t) AS row FROM "'+table+'" t ORDER BY id');
      for (const prior of existingOffers[table]) assert.deepEqual(rows.find(r=>r.row.id===prior.row.id),prior,table);
    }
    assert.deepEqual(await query(`SELECT "comboPrice",status,"isActive","quantitySold" FROM "Combo" WHERE id='${combo.id}'`),
      [{comboPrice:combo.comboPrice+95,status:'paused',isActive:true,quantitySold:0}]);
    assert.deepEqual(await query(`SELECT value,active FROM "Promotion" WHERE id='${promotion.id}'`),[{value:promotion.value,active:false}]);
    assert.equal(await count(`SELECT count(*)::int n FROM "Combo" WHERE id IN ('${removed.id}','${unavailable.id}')`),0);
    assert.equal(read(report),previousReport);
    assert.equal(read(profile),previousProfile);
    assert.equal((await databases())[active],previousOid);
    assert.match(await syncReady(),/DB đã khớp/);
    assert.deepEqual(await backupState(active),after);
    assert.equal(dumps().length,backupCount+1);
  });

  await t.test('missing campaign policy schema upgrades exactly and adds only inactive drafts',async()=>{
    const restricted=openingManifest.promotions.filter(p=>p.dailyAccountGroup);
    const fixed=openingManifest.combos.find(c=>c.code==='CB-KT-NHAI-MOI-MIENG');
    assert.equal(restricted.length,3);
    const quoted=ids=>ids.map(id=>"'"+id+"'").join(',');
    await query(`DELETE FROM "Promotion" WHERE id IN (${quoted(restricted.map(p=>p.id))});
      DELETE FROM "Combo" WHERE id='${fixed.id}';
      DELETE FROM "AuditLog" WHERE id IN (${quoted([...restricted,fixed].map(p=>'audit-opening-seed-'+p.id))});
      ALTER TABLE "Promotion" DROP COLUMN "dailyAccountGroup";
      ALTER TABLE "Order" DROP COLUMN "promotionDailyAccountGroup";`);
    const before=await backupState(active), previousOid=(await databases())[active];
    const expectedPromos=await query('SELECT to_jsonb(p) AS row FROM "Promotion" p ORDER BY id');
    const expectedOrders=await query('SELECT to_jsonb(o) AS row FROM "Order" o ORDER BY id');
    const preflight=setup(['--sync','--check']);
    assert.match(preflight,/Thêm chính sách voucher theo tài khoản\/ngày/);
    assert.deepEqual(await backupState(active),before);
    const backupCount=dumps().length;
    assert.match(await syncReady(),/Đã đồng bộ và đối soát thành công/);
    assert.equal(dumps().length,backupCount+1);
    assert.equal((await databases())[active],previousOid);
    const after=await backupState(active);
    for(const table of Object.keys(before))if(!['Combo','ComboItem','AuditLog','Promotion','Order'].includes(table))assert.deepEqual(after[table],before[table],table);
    for(const {row} of expectedPromos)assert.deepEqual((await query(`SELECT to_jsonb(t)-'dailyAccountGroup' AS row FROM "Promotion" t WHERE id='${row.id}'`))[0].row,row);
    assert.deepEqual(await query('SELECT to_jsonb(o)-\'promotionDailyAccountGroup\' AS row FROM "Order" o ORDER BY id'),expectedOrders);
    assert.equal(await count(`SELECT count(*)::int n FROM "Promotion" WHERE "dailyAccountGroup"='dop-opening-3day' AND NOT active AND "quantityLimit"=0 AND "startsAt" IS NULL AND "endsAt" IS NULL`),3);
    assert.equal(await count(`SELECT count(*)::int n FROM "ComboItem" WHERE "comboId"='${fixed.id}' AND "discountPct" IS NULL`),3);
    assert.deepEqual(await query(`SELECT "comboPrice",status FROM "Combo" WHERE id='${fixed.id}'`),[{comboPrice:28000,status:'paused'}]);
    assert.match(await syncReady(),/DB đã khớp/);
    assert.deepEqual(await backupState(active),after);
  });

  await t.test('voucher-account and Gift scope migration preserves old terms, ledger and OID',async()=>{
    await query(`INSERT INTO "PrepaidPurchase"(id,"planId","buyerCustomerId",key,name,"faceValue",price,mode,status,"paymentReference","confirmedAt","confirmedByStaffId")
      VALUES ('voucher-policy-legacy-buy','prod-prepaid-200','prod-user-cuongnh','voucher-policy-legacy','Legacy Gift',200000,190000,'self','CONFIRMED','fixture-policy-legacy',NOW(),(SELECT id FROM "Staff" WHERE role='SUPER_ADMIN' LIMIT 1));
      INSERT INTO "PrepaidCard"(id,"purchaseId","ownerCustomerId","faceValue",balance,"claimedAt")
      VALUES ('voucher-policy-legacy-card','voucher-policy-legacy-buy','prod-user-cuongnh',200000,200000,NOW());
      INSERT INTO "PrepaidEntry"(id,"cardId",kind,amount) VALUES ('voucher-policy-legacy-entry','voucher-policy-legacy-card','ISSUE',200000);
      ALTER TABLE "Promotion" DROP COLUMN "accountLimit";
      ALTER TABLE "PartnerVoucher" DROP COLUMN "accountLimit";
      ALTER TABLE "PrepaidCard" DROP COLUMN "fullPriceOnly";`);
    const before=await backupState(active),oid=(await databases())[active], backupCount=dumps().length;
    const check=setup(['--sync','--check']);
    assert.match(check,/Thêm giới hạn voucher theo tài khoản/);
    assert.match(check,/Lưu phạm vi áp dụng của thẻ Gift/);
    assert.deepEqual(await backupState(active),before);
    assert.match(await syncReady(),/Đã đồng bộ và đối soát thành công/);
    assert.equal((await databases())[active],oid);
    assert.equal(dumps().length,backupCount+1);
    assert.equal(await count('SELECT count(*)::int n FROM "Promotion" WHERE "accountLimit"<>0'),0);
    assert.equal(await count('SELECT count(*)::int n FROM "PrepaidCard" WHERE "fullPriceOnly"'),0);
    assert.deepEqual(await query(`SELECT balance,"fullPriceOnly" FROM "PrepaidCard" WHERE id='voucher-policy-legacy-card'`),[{balance:200000,fullPriceOnly:false}]);
    for(const table of Object.keys(before))if(!['Promotion','PartnerVoucher','PrepaidCard'].includes(table))
      assert.deepEqual((await backupState(active))[table],before[table],table);
    assert.match(await syncReady(),/DB đã khớp/);
    assert.equal(dumps().length,backupCount+1);
  });
  await t.test('missing GHLK wallet table is additive; preserves DOP wallet and existing history',async()=>{
    await query(`INSERT INTO "SavedVoucher"("customerId","promotionCode") SELECT 'prod-user-cuongnh',code FROM "Promotion" LIMIT 1 ON CONFLICT DO NOTHING;
      DROP TABLE "SavedPartnerVoucher";`);
    const before=await backupState(active),oid=(await databases())[active],n=dumps().length;
    assert.match(setup(['--sync','--check']),/Thêm kho voucher gian hàng liên kết/);
    assert.deepEqual(await backupState(active),before);
    assert.match(await syncReady(),/Đã đồng bộ và đối soát thành công/);
    const after=await backupState(active);
    for(const table of Object.keys(before))assert.deepEqual(after[table],before[table],table);
    assert.equal(after.SavedPartnerVoucher.count,'0');
    assert.equal((await databases())[active],oid);
    assert.equal(dumps().length,n+1);
    assert.match(await syncReady(),/DB đã khớp/);
    assert.equal(dumps().length,n+1);
  });
  await t.test('Passkey migration requires both tables absent and preserves existing sessions and carts', async () => {
    await query(`INSERT INTO "CustomerSession"(hash,"customerId","expiresAt")
        VALUES ('fixture-passkey-session','prod-user-cuongnh',now()+interval '1 day');
      INSERT INTO "CartItem"("customerId","productId","unitId",quantity)
        SELECT 'prod-user-cuongnh',"productId",id,1 FROM "ProductUnit" WHERE "isDefault" LIMIT 1;
      DROP TABLE "CustomerAuthChallenge"`);
    const partial = await backupState(active), prior = dumps().length;
    assert.ok(Number(partial.CartItem.count) > 0 && Number(partial.CustomerSession.count) > 0);
    assert.match(sync('sync-accept', 1), /nâng cấp dở.*CustomerAuthChallenge/);
    assert.deepEqual(await backupState(active), partial);
    assert.equal(dumps().length, prior);

    await query('DROP TABLE "CustomerPasskey"');
    const before = await backupState(active), oid = (await databases())[active];
    assert.match(setup(['--sync','--check']), /Thêm bảng Passkey và challenge/);
    assert.deepEqual(await backupState(active), before);
    assert.match(await syncAndRestore('fixture_restore_passkey'), /Đã đồng bộ và đối soát thành công/);
    const after = await backupState(active);
    assert.equal(after.CustomerPasskey.count, '0');
    assert.equal(after.CustomerAuthChallenge.count, '0');
    for (const table of Object.keys(before)) assert.deepEqual(after[table], before[table], table);
    assert.equal((await databases())[active], oid);
    assert.match(await syncReady(), /DB đã khớp/);
    assert.deepEqual(await backupState(active), after);
    assert.equal(dumps().length, prior + 1);
  });
  await t.test('missing CartRebuy ledger is additive and preserves every existing row',async()=>{
    await query('DROP TABLE "CartRebuy"');
    const before=await backupState(active),oid=(await databases())[active],n=dumps().length;
    assert.match(setup(['--sync','--check']),/Thêm sổ chống ghi trùng Mua lại/);
    assert.deepEqual(await backupState(active),before);
    // The CartRebuy migration must still refuse a real competing connection.
    const peer = await connect(url(active));
    try {
      assert.match(sync('sync-accept',1),/Dừng API, worker và đóng các kết nối khác/);
      assert.equal(dumps().length,n);
    } finally { await closeFixtureClient(peer, active); }
    assert.deepEqual(await backupState(active),before);
    // A genuinely new worker during archive verification still aborts before
    // publishing a dump or migrating. Only this dump's own teardown may wait.
    await waitForFixtureSessions(active);
    const blocked = sync('sync-backup-unrelated-peer',1);
    assert.match(blocked,/fixture backup peer observed: unrelated worker/);
    assert.match(blocked,/Có kết nối mới khi sao lưu/);
    assert.deepEqual(await backupState(active),before);
    assert.equal(dumps().length,n);
    const completed = await syncReady('sync-backup-owned-peer');
    assert.match(completed,/fixture backup peer observed: owned dump/);
    assert.match(completed,/Đã đồng bộ và đối soát thành công/);
    const after=await backupState(active);
    for(const table of Object.keys(before))assert.deepEqual(after[table],before[table],table);
    assert.equal(after.CartRebuy.count,'0');
    assert.equal((await databases())[active],oid);
    assert.equal(dumps().length,n+1);
    assert.match(await syncReady(),/DB đã khớp/);
    assert.equal(dumps().length,n+1);
  });
  await t.test('missing StorefrontSettings is additive; repeat sync preserves administrator choice',async()=>{
    await query('DROP TABLE "StorefrontSettings"');
    const before=await backupState(active),oid=(await databases())[active],n=dumps().length;
    assert.match(setup(['--sync','--check']),/mặc định 404 Lạc quầy/);
    assert.deepEqual(await backupState(active),before);
    assert.match(await syncReady(),/Đã đồng bộ và đối soát thành công/);
    const after=await backupState(active);
    for(const table of Object.keys(before))assert.deepEqual(after[table],before[table],table);
    assert.equal(after.StorefrontSettings.count,'1');
    assert.equal((await databases())[active],oid);
    assert.equal(dumps().length,n+1);
    await query(`UPDATE "StorefrontSettings" SET "notFoundDesign"='smart-recovery',revision=2 WHERE id=1`);
    const selected=await backupState(active);
    assert.match(await syncReady(),/DB đã khớp/);
    assert.deepEqual(await backupState(active),selected);
    await query(`ALTER TABLE "StorefrontSettings" DROP CONSTRAINT "StorefrontSettings_gift_concept"; ALTER TABLE "StorefrontSettings" DROP COLUMN "giftConcept"`);
    assert.match(setup(['--sync','--check']),/DOP Break Club/);
    assert.match(await syncReady(),/Đã đồng bộ và đối soát thành công/);
    const settings=await query(`SELECT "notFoundDesign", "giftConcept", revision FROM "StorefrontSettings"`);
    assert.equal(settings[0].notFoundDesign,'smart-recovery');
    assert.equal(settings[0].giftConcept,'break-club');
    assert.equal(settings[0].revision,2);
    await query(`UPDATE "StorefrontSettings" SET "giftConcept"='hero-arena' WHERE id=1`);
    const saved=await backupState(active);
    assert.match(await syncReady(),/DB đã khớp/);
    assert.deepEqual(await backupState(active),saved);
    await query(`UPDATE "StorefrontSettings" SET "notFoundDesign"='lac-quay',"giftConcept"='break-club',revision=3 WHERE id=1`);
  });
  await t.test('explicit opening sync: activate only untouched valid offers, audit, preserve ledger, and never reactivate',async()=>{
    const before=await backupState(active), previousOid=(await databases())[active], loginBefore=read(report), profileBefore=read(profile);
    const [fresh,edited]=openingManifest.promotions;
    const fixed=openingManifest.combos.find(c=>c.code==='CB-KT-NHAI-MOI-MIENG');
    // Restore one absent voucher (no seed record) to exercise creation and activation in one run.
    await query(`DELETE FROM "Promotion" WHERE id='${fresh.id}'; DELETE FROM "AuditLog" WHERE id='audit-opening-seed-${fresh.id}';`);
    const initial=await backupState(active);
    const backupCount=dumps().length;
    // Explicit expiry check precedes connection or writes.
    assert.match(setup(['--sync','--opening-offers'],1,'sync-opening-expired'),/đã hết hạn/);
    const preflight=setup(['--sync','--opening-offers','--check'],0,'sync-opening-window-check');
    assert.match(preflight,/Kích hoạt ưu đãi 28–30\/12\/2026/);
    assert.match(preflight,new RegExp('Tạo voucher khai trương chưa bật '+fresh.code));
    assert.deepEqual(await backupState(active),initial);
    assert.match(setup(['--sync','--opening-offers'],0,'sync-opening-window-accept'),/Đã đồng bộ và đối soát thành công/);
    assert.equal(dumps().length,backupCount+1);
    const after=await backupState(active);
    for(const table of Object.keys(before))if(!['Combo','Promotion','AuditLog'].includes(table))assert.deepEqual(after[table],initial[table],table);
    assert.equal((await databases())[active],previousOid);
    assert.equal(read(report),loginBefore);assert.equal(read(profile),profileBefore);
    assert.deepEqual(await query(`SELECT active,"quantityLimit","startsAt"::text AS start,"endsAt"::text AS end FROM "Promotion" WHERE id='${fresh.id}'`),
      [{active:true,quantityLimit:fresh.quantityLimit,start:'2026-12-27 17:00:00',end:'2026-12-30 17:00:00'}]);
    assert.deepEqual(await query(`SELECT value,active FROM "Promotion" WHERE id='${edited.id}'`),[{value:2500,active:true}]);
    assert.equal(await count(`SELECT count(*)::int AS n FROM "Promotion" WHERE "dailyAccountGroup"='dop-opening-3day' AND active AND "quantityLimit"=10`),3);
    assert.deepEqual(await query(`SELECT status,"comboPrice","startDate"::text AS start,"endDate"::text AS end FROM "Combo" WHERE id='${fixed.id}'`),
      [{status:'active',comboPrice:28000,start:'2026-12-27 17:00:00',end:'2026-12-30 17:00:00'}]);
    assert.match(setup(['--sync','--opening-offers'],0,'sync-opening-window-accept'),/DB đã khớp/);
    assert.deepEqual(await backupState(active),after);
    assert.equal(dumps().length,backupCount+1);
    // Admin pauses after activation; even a subsequent explicit sync leaves it paused.
    await query(`UPDATE "Combo" SET status='paused',"startDate"=NULL,"endDate"=NULL WHERE id='${fixed.id}'`);
    assert.match(setup(['--sync','--opening-offers'],0,'sync-opening-window-accept'),/DB đã khớp/);
    assert.equal(await count(`SELECT count(*)::int n FROM "Combo" WHERE id='${fixed.id}' AND status='paused'`),1);
  });

  await t.test('inconclusive probe retains both DBs and both sets of credentials for recovery', async () => {
    const first = await databases();
    const previous = read(report);
    cli(['prisma/db-switch.ts', 'local']);
    const localProfile = read(profile);
    assert.match(setup([reset], 1, 'unknown'), /Chưa xác nhận được kết quả đổi tên/);
    const after = await databases();
    const added = Object.keys(after).filter(name => !(name in first));
    assert.equal(added.length, 1);
    assert.match(added[0], /^dopmart-production-backup-/);
    assert.equal(after[added[0]], first[active]);
    assert.ok(after[active] && after[active] !== first[active]);
    assert.ok(read(profile) === localProfile && read(report) === previous);
    assert.ok(read(report + '.' + added[0] + '.backup') === previous);
    const staged = readdirSync(root).filter(f => f.startsWith(login + '.') && f.endsWith('.tmp'));
    assert.equal(staged.length, 1);
    await checkLogins(active, join(root, staged[0]));
    await checkLogins(added[0], report);
  });
  await t.test('fresh explicit opening sync uses existing bootstrap and activates 5+5',async()=>{
    // This cluster is private and created by this test. Rename, do not discard,
    // the previous fixture database to exercise the missing-DB entry point.
    await server.query(`ALTER DATABASE "${active}" RENAME TO "fixture_before_opening"`);
    const offersCheck=setup(['--sync','--opening-offers','--check'],0,'sync-opening-window-check');
    assert.match(offersCheck,/DB chưa tồn tại/);
    assert.match(offersCheck,/Kích hoạt ưu đãi khai trương hợp lệ/);
    assert.match(setup(['--sync','--opening-offers'],0,'sync-opening-window-accept'),/production DB đã sẵn sàng/);
    await baseline();
    const row=(await query(`SELECT
      (SELECT count(*)::int FROM "Combo" WHERE status='active' AND "startDate"='2026-12-27 17:00:00' AND "endDate"='2026-12-30 17:00:00') AS combos,
      (SELECT count(*)::int FROM "Promotion" WHERE active AND "startsAt"='2026-12-27 17:00:00' AND "endsAt"='2026-12-30 17:00:00') AS vouchers,
      (SELECT count(*)::int FROM "AuditLog" WHERE action LIKE 'OPENING_OFFER_ACTIVATED:%') AS markers`))[0];
    assert.deepEqual(row,{combos:5,vouchers:5,markers:10});
    assert.match(setup(['--sync','--opening-offers'],0,'sync-opening-window-accept'),/DB đã khớp/);
    // Verify the actual root npm alias, including forwarding --check.
    if(Date.now()<Date.parse('2026-12-30T17:00:00Z')) {
      assert.match(rootCommand('db:production','--','--opening-offers','--check'),/DB đã khớp/);
      rootCommand('db:local','--','--switch-only');
      assert.match(rootCommand('db:production','--','--opening-offers'),/Đã chọn profile dopmart-production/);
      assert.match(read(profile),/DOPMART_DB_PROFILE=production/);
    }
  });

});
