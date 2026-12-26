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

function copyFixture(root) {
  const cwd = join(root, 'apps/api');
  for (const dir of ['src', 'prisma', 'node_modules/@prisma']) mkdirSync(join(cwd, dir), { recursive: true });
  for (const file of ['package.json', 'tsconfig.json', 'src/security.ts', 'src/database-profile.ts',
    'prisma/db-setup-production.ts', 'prisma/db-switch.ts', 'prisma/profile-update.ts', 'prisma/setup-client.ts',
    'prisma/production-schema.ts', 'prisma/production-schema.json',
    'prisma/production-backup.ts', 'prisma/production-reconcile.ts',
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
  // Resolve the engines installed by npm ci, not binaries from the invoking HOME.
  // The isolated fixture must not depend on Prisma's remote download or host cache.
  const platform = await require('@prisma/get-platform').getBinaryTargetForCurrentPlatform();
  const engines = require('@prisma/engines').getEnginesPath();
  const env = { PATH: process.env.PATH, HOME: root, TMPDIR: root, LC_ALL: 'C',
    PRISMA_GENERATE_SKIP_AUTOINSTALL: '1', CHECKPOINT_DISABLE: '1',
    PRISMA_SCHEMA_ENGINE_BINARY: join(engines, 'schema-engine-' + platform),
    PRISMA_QUERY_ENGINE_LIBRARY: join(engines, 'libquery_engine-' + platform + '.so.node') };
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
    assert.match(cli(['prisma/db-smoke-check.ts']), /all 44 models are queryable/);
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
  const sync = (fault='sync-accept', code=0) => setup(['--sync'],code,fault);
  const backupDir = join(root,'DOPMart-backups');
  const dumps = () => readdirSync(backupDir,{recursive:true}).filter(f => f.endsWith('.dump'));
  const query = text => sql(active,text);
  const count = async text => (await query(text))[0].n;
  await t.test('preflight refuses drift, partial migration and invalid data without backup or credential writes',async () => {
    const credentials=read(report);
    for (const [damage,repair,pattern] of [
      ['DROP INDEX "OrderCostAdjustment_orderItemId_idx"', 'CREATE INDEX "OrderCostAdjustment_orderItemId_idx" ON "OrderCostAdjustment" ("orderItemId")', /OrderCostAdjustment_orderItemId_idx/],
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
    assert.ok(!readdirSync(root).includes('DOPMart-backups'));
  });
  await t.test('dry run, missing confirmation, busy DB, cancellation and backup failures never migrate',async () => {
    await query('ALTER TABLE "GroupOrder" DROP COLUMN "memberAllocationSnapshot"');
    const missing = async () => assert.equal(await count(`SELECT count(*)::int n FROM information_schema.columns
      WHERE table_name='GroupOrder' AND column_name='memberAllocationSnapshot'`),0);
    assert.match(setup(['--sync','--check']),/Chỉ kiểm tra/);
    assert.match(setup(['--sync'],1),/Chưa xác nhận/);
    assert.match(sync('sync-cancel',1),/Đã hủy/);
    const peer=await connect(url(active));
    try { assert.match(sync('sync-accept',1),/Dừng API/); } finally {await peer.end();}
    assert.ok(!readdirSync(root).includes('DOPMart-backups'));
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
    await query(`DROP TABLE "OrderCostAdjustment";
      ALTER TABLE "ProductUnit" DROP CONSTRAINT "ProductUnit_price_nonnegative", DROP CONSTRAINT "ProductUnit_multiplier_positive";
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
    const prior=dumps();
    assert.match(setup(['--sync','--check']),/Thêm sổ điều chỉnh giá vốn OrderCostAdjustment/);
    const log=sync();
    assert.match(log,/legacy/);
    assert.equal(await count('SELECT count(*)::int n FROM "OrderCostAdjustment"'),0);
    assert.match(log,/đối soát thành công/);
    assert.deepEqual(await databases(),original);
    assert.equal(read(profile),profileBefore);
    assert.equal(await count(`SELECT count(*)::int n FROM "PrepaidPurchase" p,"PrepaidCard" c
      WHERE status='PENDING' AND p."expiresAt"=c."linkIssuedAt"+interval '24 hours' AND c.balance=100000`),1);
    assert.equal(await count('SELECT count(*)::int n FROM "PrepaidPlan" WHERE NOT active AND "faceValue"=300000'),1);
    assert.equal(await count('SELECT count(*)::int n FROM "PrepaidPlan" WHERE active'),4);
    await checkLogins(active,report);
    const loginBefore=read(report);
    assert.match(setup(['--sync']),/DB đã khớp/);
    assert.equal(read(report),loginBefore);
    const fresh=dumps().filter(d=>!prior.includes(d));
    assert.equal(fresh.length,1);
    const archive=join(backupDir,fresh[0]);
    assert.equal(read(archive+'.sha256').split(' ')[0],createHash('sha256').update(readFileSync(archive)).digest('hex'));
    await server.query('CREATE DATABASE fixture_restore OWNER fixture_app TEMPLATE template0');
    execFileSync('pg_restore',['-w','-h','127.0.0.1','-p',String(port),'-U','fixture_admin','-d','fixture_restore','-1','-e',archive],
      {env:{...env,PGPASSWORD:adminPass},timeout:30000});
    assert.deepEqual(await sql('fixture_restore',`SELECT balance FROM "PrepaidCard"`),[{balance:100000}]);
    assert.equal((await sql('fixture_restore',`SELECT count(*)::int n FROM information_schema.columns WHERE table_name='PrepaidCard' AND column_name='revision'`))[0].n,0);
    assert.equal((await sql('fixture_restore','SELECT count(*)::int n FROM "Staff"'))[0].n,3);
    assert.equal((await sql('fixture_restore', `SELECT to_regclass('public."OrderCostAdjustment"') AS t`))[0].t,null);
  });
  await t.test('existing cost adjustment ledger survives migration; invalid cross-product link blocks preflight',async () => {
    await query(`INSERT INTO "Order"(id,"customerId",status,subtotal,total,"completedAt")
      VALUES ('cost-order','prod-user-cuongnh','completed',5000,5000,now());
      INSERT INTO "OrderItem"(id,"orderId","productId",quantity,"unitPrice","unitCostAtSale")
      VALUES ('cost-line','cost-order','sku-54590',1,5000,3000);
      UPDATE "Inventory" SET quantity=quantity-1 WHERE "productId"='sku-54590';
      INSERT INTO "StockMovement"(id,"productId",delta,reason) VALUES ('cost-delivery','sku-54590',-1,'ORDER_DELIVERED:cost-order');
      INSERT INTO "AuditLog"(id,action) VALUES ('cost-audit','RECEIPT_COST_CORRECTION');
      INSERT INTO "OrderCostAdjustment"(id,"receiptItemId","orderItemId","auditId","previousCost","correctedCost",amount)
      SELECT 'cost-entry',id,'cost-line','cost-audit',3000,3200,200 FROM "StockReceiptItem" WHERE "productId"='sku-44171'`);
    try {
      assert.match(setup(['--sync','--check'],1),/cost_adjustment_links=1/);
      await query(`UPDATE "OrderCostAdjustment" SET "receiptItemId"=(SELECT id FROM "StockReceiptItem" WHERE "productId"='sku-54590')`);
      assert.match(setup(['--sync','--check']),/DB đã khớp/);
      const before=await query('SELECT * FROM "OrderCostAdjustment"');
      assert.equal(before.length,1);
      await query('ALTER TABLE "GroupOrder" DROP COLUMN "memberAllocationSnapshot"');
      assert.match(sync(),/đối soát thành công/);
      assert.deepEqual(await query('SELECT * FROM "OrderCostAdjustment"'),before);
      assert.match(sync(),/DB đã khớp/);
    } finally {
      await query(`DELETE FROM "OrderCostAdjustment" WHERE id='cost-entry'; DELETE FROM "AuditLog" WHERE id='cost-audit';
        DELETE FROM "OrderItem" WHERE id='cost-line'; DELETE FROM "Order" WHERE id='cost-order';
        DELETE FROM "StockMovement" WHERE id='cost-delivery'; UPDATE "Inventory" SET quantity=quantity+1 WHERE "productId"='sku-54590'`);
    }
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
  await t.test('missing card schema initializes empty ledgers and preserves existing order totals',async () => {
    await query(`DROP TABLE "PrepaidEntry","PrepaidCard","PrepaidPurchase","PrepaidPlan";
      ALTER TABLE "Order" DROP COLUMN "prepaidAmount";
      INSERT INTO "Order"(id,"customerId",status,subtotal,total) VALUES ('old','prod-user-cuongnh','cancelled',12000,12000);
      INSERT INTO "OrderItem"(id,"orderId","productId",quantity,"unitPrice","unitMultiplier") VALUES ('line','old','sku-54590',1,12000,4)`);
    assert.match(sync(),/absent/);
    assert.deepEqual(await query('SELECT id,total,"prepaidAmount" FROM "Order" ORDER BY id'),[
      {id:"old",total:12000,prepaidAmount:0},{id:"split",total:11000,prepaidAmount:0}
    ]);
    assert.equal(await count('SELECT count(*)::int n FROM "PrepaidEntry"'),0);
    assert.match(sync(),/DB đã khớp/);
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
