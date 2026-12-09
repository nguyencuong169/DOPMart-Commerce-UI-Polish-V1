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
  'apps/api/prisma/mockData.ts',
  'apps/storefront/src/types/index.ts',
  'apps/storefront/src/data/mockData.ts',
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
      [/\\bimageData\\b/, 'legacy image payload field'],
      [/\\bartType\\b/, 'generated artwork metadata'],
      [/data:image\\/(?:jpeg|png|webp);base64,/i, 'embedded Base64 image'],
      [/readAsDataURL\\s*\\(/, 'Base64 file reader'],
    ]) {
      if (pattern.test(source)) violations.push(file + ': ' + label);
    }
  }
  assert.deepEqual(violations, [], 'Legacy image implementation found:\\n' + violations.join('\\n'));
});
