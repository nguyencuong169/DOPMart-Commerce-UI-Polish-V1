import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { ProductImageStorage } from '../src/product-image-storage.ts';

test('product image storage validates signatures, writes atomically and deletes only owned paths', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dop-product-images-'));
  const previous = process.env.PRODUCT_IMAGES_ROOT;
  process.env.PRODUCT_IMAGES_ROOT = root;
  try {
    const storage = new ProductImageStorage();
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/1WQAAAAASUVORK5CYII=', 'base64');
    const path = await storage.save('SKU-ID01', png);
    assert.match(path, /^\/uploads\/products\/[0-9a-f]{32}\/[0-9a-f-]+\.png$/i);
    const file = resolve(root, path.slice('/uploads/products/'.length));
    assert.deepEqual(await readFile(file), png);
    await storage.remove('/uploads/products/../../outside.txt');
    assert.deepEqual(await readFile(file), png);
    await storage.remove(path);
    await assert.rejects(stat(file), { code: 'ENOENT' });
    const safePathForUnusualId = await storage.save('../escape', png);
    assert.match(safePathForUnusualId, /^\/uploads\/products\/[0-9a-f]{32}\//);
    await storage.remove(safePathForUnusualId);
    await assert.rejects(storage.save('SKU-ID02', Buffer.from('not an image')));
    await assert.rejects(storage.save('SKU-ID03', Buffer.alloc(5 * 1024 * 1024 + 1)));
  } finally {
    if (previous === undefined) delete process.env.PRODUCT_IMAGES_ROOT;
    else process.env.PRODUCT_IMAGES_ROOT = previous;
    await rm(root, { recursive: true, force: true });
  }
});
