import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { assertDemoTarget } from './demo-target';
import { verifyDemoCatalog } from './demo-catalog-check';
import { seedTestAccounts } from './db-seed-test-accounts';

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  const name = assertDemoTarget(databaseUrl);
  const root = process.cwd();
  const snapshot = resolve('prisma/catalog-baseline.generated');
  const hasSnapshot = existsSync(snapshot);
  const files = hasSnapshot
    ? [resolve(snapshot, 'ddl.sql'), resolve('prisma/dml-demo-accounts.sql'), resolve(snapshot, 'dml-catalog.sql')]
    : ['ddl.sql', 'dml.sql', 'dml-products.sql', 'dml-combos-promotions.sql', 'dml-demo-sales.sql'].map(file => resolve('prisma', file));
  const db = new Client({ connectionString: databaseUrl });
  await db.connect();
  try {
    await db.query('BEGIN');
    await db.query('SELECT pg_advisory_xact_lock(742019, 30)');
    const { rows: [target] } = await db.query(`SELECT current_database() AS name, EXISTS (
      SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm', 'f', 'S')
    ) AS populated`);
    if (target.name !== name || target.populated)
      throw new Error('db:setup only initializes an empty demo DB. Existing databases are never reset.');
    await db.query("SET LOCAL search_path TO public; SET LOCAL TIME ZONE 'UTC'");
    for (const file of [...files, resolve('prisma/dml-demo-orders.sql')])
      await db.query(readFileSync(file, 'utf8'));
    const inventory = await verifyDemoCatalog(db);
    // All database writes, including credential hashes, commit together.
    const credentials = await seedTestAccounts(db);
    await db.query('COMMIT');
    credentials.publish();
    console.log('DOP Mart demo DB ready:', inventory, hasSnapshot ? '(exported API catalog)' : '(tracked fallback catalog; not a live export)');
  } catch (error) {
    await db.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    await db.end();
  }

  execFileSync(process.execPath, ['--import', 'tsx', 'prisma/db-smoke-check.ts'], { cwd: root, stdio: 'inherit' });
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
