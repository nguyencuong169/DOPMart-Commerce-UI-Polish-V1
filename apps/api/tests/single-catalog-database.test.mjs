import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = file => new URL(`../../../${file}`, import.meta.url);

test('root startup delegates to the API workspace without SQL maintenance', () => {
  const scripts = JSON.parse(readFileSync(root('package.json'), 'utf8')).scripts;
  assert.equal(scripts.start, 'npm run start -w @dopmart/api -- --serve-storefront');
  for (const name of ['start', 'dev', 'dev:all', 'dev:all:v43']) {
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
