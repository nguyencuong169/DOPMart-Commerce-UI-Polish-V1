import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { resolve, extname } from 'node:path';

const repoRoot = resolve(process.cwd(), '../..');
const sourceRoots = [
  resolve(repoRoot, 'apps/api/src'),
  resolve(repoRoot, 'apps/admin/src'),
  resolve(repoRoot, 'apps/storefront/src'),
];
const contractFiles = [
  'apps/api/prisma/schema.prisma',
  'apps/api/prisma/types.ts',
  'apps/storefront/src/types/index.ts',
  'apps/admin/vite.config.ts',
  'apps/storefront/vite.config.ts',
  'apps/admin/src/auth.ts',
  'apps/storefront/src/services/catalog.ts',
  'apps/storefront/src/services/customer.ts',
];

async function sourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) files.push(...await sourceFiles(path));
    else if (['.ts', '.js', '.vue', '.prisma'].includes(extname(entry.name))) files.push(path);
  }
  return files;
}

test('runtime and product fixtures use API image paths only', async () => {
  const files = [
    ...contractFiles.map(path => resolve(repoRoot, path)),
    ...(await Promise.all(sourceRoots.map(sourceFiles))).flat(),
  ];
  const violations = [];
  for (const file of [...new Set(files)]) {
    const source = await readFile(file, 'utf8');
    for (const [pattern, label] of [
      [/\bimageData\b/, 'legacy image payload field'],
      [/\bartType\b/, 'generated artwork metadata'],
      [/data:image\/(?:jpeg|png|webp);base64,/i, 'embedded Base64 image'],
      [/readAsDataURL\s*\(/, 'Base64 file reader'],
      [/VITE_API_MODE|mockApi|mockCatalog|signInDemo|PACK_FALLBACKS|buildPackDataURI/, 'mock runtime or generated artwork fallback'],
    ]) {
      if (pattern.test(source)) violations.push(file + ': ' + label);
    }
  }
  assert.deepEqual(violations, [], 'Legacy image implementation found:\n' + violations.join('\n'));
});

test('product artwork components have no generated or embedded image fallback', async () => {
  const files = [
    'apps/storefront/src/components/common/ProductArtworkImage.vue',
    'apps/storefront/src/components/common/ComboArtwork.vue',
    'apps/storefront/src/components/common/CatalogProductArtwork.vue',
    'apps/storefront/src/utils/productArtwork.ts',
  ];
  for (const path of files) {
    const source = await readFile(resolve(repoRoot, path), 'utf8');
    assert.doesNotMatch(source, /data:image\/(?:svg\+xml|jpeg|png|webp)/i, path);
    assert.doesNotMatch(source, /buildPackDataURI|PACK_FALLBACKS|stockImage|placeholderImage/i, path);
  }
});

test('automatic image sync never invokes the legacy name migration', async () => {
  const script = await readFile(resolve(repoRoot, 'apps/api/prisma/db-sync-catalog-images.ts'), 'utf8');
  const list = /const upgrades = \[([\s\S]*?)\]/.exec(script)?.[1];
  assert.ok(list);
  const updates = [...list.matchAll(/'([^']+\.sql)'/g)].map(([, path]) => path);
  assert.ok(updates.length > 0);
  assert.ok(!updates.includes('20261215_short_catalog_names.sql'));
  for (const path of updates) {
    const sql = await readFile(resolve(repoRoot, 'apps/api/prisma/updates', path), 'utf8');
    assert.doesNotMatch(sql, /\bSET\s+"?name"?\s*=/i, path);
  }
});
