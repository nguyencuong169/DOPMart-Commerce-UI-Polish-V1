import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CategoryImageStorage } from '../src/category-image-storage.ts';

const apiRoot = fileURLToPath(new URL('..', import.meta.url));

test('category image storage validates signatures, saves atomically and never unlinks seeded assets', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dop-category-images-'));
  const previous = process.env.CATEGORY_IMAGES_ROOT;
  process.env.CATEGORY_IMAGES_ROOT = root;
  try {
    const storage = new CategoryImageStorage();
    const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010804000000b51c0c020000000b4944415478da63fcff1f0003030200efbfd5640000000049454e44ae426082', 'hex');
    const path = await storage.save('drinks', png);
    assert.match(path, /^uploads\/categories\/[0-9a-f]{32}\/[0-9a-f-]+\.png$/i);
    const file = resolve(root, path.slice('uploads/categories/'.length));
    assert.deepEqual(await readFile(file), png);
    assert.equal(await storage.exists(path), true);
    assert.equal(await storage.exists('/' + path), true);
    assert.equal(await storage.exists('uploads/categories/../../outside.txt'), false);

    await storage.removeUploaded(path);
    await assert.rejects(stat(file), { code: 'ENOENT' });
    assert.equal(await storage.exists(path), false);
    await assert.rejects(storage.save('drinks', Buffer.from('not an image')));
  } finally {
    if (previous === undefined) delete process.env.CATEGORY_IMAGES_ROOT;
    else process.env.CATEGORY_IMAGES_ROOT = previous;
    await rm(root, { recursive: true, force: true });
  }
});

test('every canonical catalog category path in dml.sql exists as a valid image on disk', async () => {
  const dmlPath = resolve(apiRoot, 'prisma/dml.sql');
  const dml = await readFile(dmlPath, 'utf8');
  const matches = [...dml.matchAll(/'(uploads\/categories\/[a-z0-9_-]+\.webp)'/gi)].map(m => m[1]);
  assert.ok(matches.length >= 7, 'expected at least 7 canonical category image paths in dml.sql');

  const previous = process.env.CATEGORY_IMAGES_ROOT;
  process.env.CATEGORY_IMAGES_ROOT = resolve(apiRoot, 'uploads/categories');
  try {
    const storage = new CategoryImageStorage();
    for (const imagePath of matches) {
      assert.equal(await storage.exists(imagePath), true, `missing or invalid category image: ${imagePath}`);
      // Ensure removeUploaded refuses to delete canonical seeded artwork.
      await storage.removeUploaded(imagePath);
      assert.equal(await storage.exists(imagePath), true, `canonical asset must be protected: ${imagePath}`);
    }
  } finally {
    if (previous === undefined) delete process.env.CATEGORY_IMAGES_ROOT;
    else process.env.CATEGORY_IMAGES_ROOT = previous;
  }
});
