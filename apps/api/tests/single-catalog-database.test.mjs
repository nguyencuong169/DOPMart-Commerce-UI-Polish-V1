import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = file => new URL(`../../../${file}`, import.meta.url);

test('root startup delegates to the API workspace without SQL maintenance', () => {
  const scripts = JSON.parse(readFileSync(root('package.json'), 'utf8')).scripts;
  assert.equal(scripts.start, 'npm run start -w @dopmart/api -- --serve-storefront');
  // Selected database profile persists; duplicate start-and-switch aliases are unnecessary.
  assert.equal(scripts['dev:local'], undefined);
  assert.equal(scripts['dev:prod'], undefined);
  for (const name of ['start', 'dev', 'dev:api', 'dev:admin', 'dev:storefront', 'dev:v43', 'dev:all:v43']) {
    assert.doesNotMatch(scripts[name], /db:(?:setup|seed|sync-catalog|update)/, name);
  }
});

test('API catalog and commerce stay on the one configured Prisma datasource', () => {
  const schema = readFileSync(root('apps/api/prisma/schema.prisma'), 'utf8');
  const sources = [...schema.matchAll(/^datasource\s+\w+\s*\{/gm)];
  assert.equal(sources.length, 1);
  assert.match(schema, /url\s*=\s*env\("DATABASE_URL"\)/);
  const entry = readFileSync(root('apps/api/src/main.ts'), 'utf8');
  assert.match(entry, /if \(!process\.env\.DATABASE_URL\?\.trim\(\)\) throw/);
});

test('setup is the only public demo seed command and does not use psql', () => {
  const main = JSON.parse(readFileSync(root('package.json'), 'utf8')).scripts;
  const api = JSON.parse(readFileSync(root('apps/api/package.json'), 'utf8')).scripts;
  assert.equal(main['db:setup'], 'npm run db:setup -w @dopmart/api --');
  assert.equal(api['db:setup'], 'node --import tsx prisma/db-setup.ts');
  for (const scripts of [main, api]) {
    assert.deepEqual(Object.keys(scripts).filter(name => /^db:(?:seed|upgrade|update)(?::|$)/.test(name)), scripts===api ? ['db:seed:production'] : []);
    assert.equal(scripts['db:setup:production'], undefined);
  }
  assert.equal(main['db:seed:production'], undefined, 'destructive reset is intentionally API-only');
  for (const scripts of [main, api]) for (const alias of ['db:backup','db:backup:verify','db:restore:check','db:accounts:recover'])
    assert.equal(scripts[alias], undefined, 'maintenance options belong to db:sync:production');
  assert.equal(main['db:sync:production'], 'npm run db:sync:production -w @dopmart/api --');
  assert.equal(api['db:sync:production'], 'node --import tsx prisma/db-setup-production.ts --sync');
  assert.equal(api['db:seed:production'], 'node --import tsx prisma/db-setup-production.ts');
  const entry = readFileSync(root('apps/api/prisma/db-setup.ts'), 'utf8');
  const target = entry.indexOf('assertDemoTarget(databaseUrl, process.env.DOPMART_CONFIRM_LOCAL_RESET)');
  const client = entry.indexOf('ensureSetupClient()');
  assert.ok(target >= 0 && target < client && client < entry.indexOf('await connectDemo('),
    'Check the target and prepare Prisma Client before opening or creating the demo database');
  assert.match(entry, /recognized DOP Mart demo/);
  assert.match(entry, /DROP SCHEMA IF EXISTS public CASCADE/);
  assert.match(entry, /prisma\/ddl\.sql/);
  assert.match(entry, /prisma\/dml\.sql/);
  assert.doesNotMatch(entry, /catalog-baseline\.generated|dml-demo-/);
  assert.match(entry, /verifyDemoCatalog\(db\)/);
  assert.doesNotMatch(entry, /\bpsql(?:\.exe)?\b/);
});
