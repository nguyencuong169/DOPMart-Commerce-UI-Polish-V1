// Run as a non-root user with PostgreSQL 16+ binaries on PATH:
// node --experimental-strip-types --test apps/api/tests/production-reset.integration.mjs
// Never accept an existing DB, cluster, port, .env or login report as a fixture.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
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

function copyFixture(root) {
  const cwd = join(root, 'apps/api');
  for (const dir of ['src', 'prisma', 'node_modules/@prisma']) mkdirSync(join(cwd, dir), { recursive: true });
  for (const file of ['package.json', 'tsconfig.json', 'src/security.ts', 'src/database-profile.ts',
    'prisma/db-setup-production.ts', 'prisma/db-switch.ts', 'prisma/profile-update.ts', 'prisma/setup-client.ts',
    'prisma/db-smoke-check.ts', 'prisma/schema.prisma', 'prisma/ddl.sql', 'prisma/dml.production.sql']) {
    copyFileSync(join(api, file), join(cwd, file));
  }
  for (const pkg of ['dotenv', 'tsx', 'prisma', 'pg']) {
    symlinkSync(dirname(require.resolve(pkg + '/package.json')), join(cwd, 'node_modules', pkg), 'dir');
  }
  // Prisma generate must write to a private client, even during concurrent tests.
  cpSync(dirname(require.resolve('@prisma/client/package.json')), join(cwd, 'node_modules/@prisma/client'), { recursive: true });
  return cwd;
}

test('production reset on a throwaway PostgreSQL cluster', async t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'dop-reset-')));
  const data = join(root, 'data');
  const env = { PATH: process.env.PATH, HOME: root, TMPDIR: root, LC_ALL: 'C',
    PRISMA_GENERATE_SKIP_AUTOINSTALL: '1', CHECKPOINT_DISABLE: '1' };
  const run = (bin, ...args) => execFileSync(bin, args, { cwd: root, env, timeout: 45000, stdio: 'pipe' });
  let started = false, server;
  t.after(async () => {
    try {
      await server?.end();
    } finally {
      if (started) run('pg_ctl', '-D', data, '-m', 'fast', '-w', 'stop');
      rmSync(root, { recursive: true, force: true });
    }
  });
  const cwd = copyFixture(root);
  const adminPass = secret(), appPass = secret();
  writeFileSync(join(root, 'pw'), adminPass + '\n', { mode: 0o600 });
  run('initdb', '-D', data, '-U', 'fixture_admin', '--pwfile=pw', '--auth=scram-sha-256', '-E', 'UTF8', '--no-locale');
  const listener = createServer().listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const { port } = listener.address();
  await new Promise(resolve => listener.close(resolve));
  run('pg_ctl', '-D', data, '-l', join(root, 'postgres.log'), '-o',
    "-h 127.0.0.1 -p " + port + " -c unix_socket_directories=''", '-w', 'start');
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
  const sql = async (name, query) => {
    const db = await connect(url(name));
    try { return (await db.query(query)).rows; } finally { await db.end(); }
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
      orders: 0, promotions: 0, combos: 0, plans: 5, balanced: 16 });
    assert.match(cli(['prisma/db-switch.ts', 'status']), /Product.createdAt\s*:\s*OK/);
    assert.match(cli(['prisma/db-smoke-check.ts']), /all 43 models are queryable/);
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
  await t.test('first publication failure rolls back the schema and preserves prior credentials', async () => {
    writeFileSync(report, 'prior report', { mode: 0o600 });
    assert.match(setup([], 1, 'publish'), /simulated publish failure/);
    assert.equal((await sql(active, `SELECT to_regclass('public."Staff"') AS staff`))[0].staff, null);
    assert.ok(read(profile) === initial && read(report) === 'prior report');
    assert.deepEqual(readdirSync(root).filter(f => f.startsWith(login)), [login]);
    rmSync(report);
    assertNoStaging();
  });
  await t.test('second profile rename failure restores the first file after a successful bootstrap', async () => {
    writeFileSync(rootProfile, 'ROOT=keep\n', { mode: 0o600 });
    const log = setup([], 1, 'profile');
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
    } finally { await peer.end(); }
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
    setup(['--sync']);
    assert.deepEqual(await databases(), first);
    assert.ok(read(profile) === previous);
    await checkLogins(active, report);
    assertNoStaging();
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
});
