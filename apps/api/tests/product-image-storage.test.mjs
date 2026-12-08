import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { ProductImageStorage } from '../src/product-image-storage.ts';

test('product image storage validates signatures, writes atomically and deletes only owned paths', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dop-product-images-'));
  const previous = process.env.PRODUCT_IMAGES_ROOT;
  process.env.PRODUCT_IMAGES_ROOT = root;
  try {
    const storage = new ProductImageStorage();
    const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010804000000b51c0c020000000b4944415478da63fcff1f0003030200efbfd5640000000049454e44ae426082', 'hex');
    const path = await storage.save('SKU-ID01', png);
    assert.match(path, /^uploads\/products\/[0-9a-f]{32}\/[0-9a-f-]+\.png$/i);
    const file = resolve(root, path.slice('uploads/products/'.length));
    assert.deepEqual(await readFile(file), png);
    assert.equal(await storage.exists('/' + path), true);
    assert.equal(await storage.exists(path), true);
    assert.equal(await storage.exists('uploads/products/../../outside.txt'), false);
    await storage.remove('uploads/products/../../outside.txt');
    assert.deepEqual(await readFile(file), png);
    await storage.remove(path);
    await assert.rejects(stat(file), { code: 'ENOENT' });
    assert.equal(await storage.exists(path), false);
    const safePathForUnusualId = await storage.save('../escape', png);
    assert.match(safePathForUnusualId, /^uploads\/products\/[0-9a-f]{32}\//);
    await storage.remove(safePathForUnusualId);
    await assert.rejects(storage.save('SKU-ID02', Buffer.from('not an image')));
    await assert.rejects(storage.save('SKU-ID03', Buffer.alloc(5 * 1024 * 1024 + 1)));
  } finally {
    if (previous === undefined) delete process.env.PRODUCT_IMAGES_ROOT;
    else process.env.PRODUCT_IMAGES_ROOT = previous;
    await rm(root, { recursive: true, force: true });
  }
});

test('does not treat a corrupted stored file as a valid product image', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dop-product-images-corrupt-'));
  const previous = process.env.PRODUCT_IMAGES_ROOT;
  process.env.PRODUCT_IMAGES_ROOT = root;
  try {
    const storage = new ProductImageStorage();
    const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010804000000b51c0c020000000b4944415478da63fcff1f0003030200efbfd5640000000049454e44ae426082', 'hex');
    const path = await storage.save('SKU-CORRUPT', png);
    const file = resolve(root, path.slice('uploads/products/'.length));
    await writeFile(file, Buffer.from('not an image'));
    assert.equal(await storage.exists(path), false);
    await storage.remove(path);
  } finally {
    if (previous === undefined) delete process.env.PRODUCT_IMAGES_ROOT;
    else process.env.PRODUCT_IMAGES_ROOT = previous;
    await rm(root, { recursive: true, force: true });
  }
});

test('rejects symlink targets, external URLs and data URLs without touching outside files', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dop-product-images-symlink-'));
  const previous = process.env.PRODUCT_IMAGES_ROOT;
  process.env.PRODUCT_IMAGES_ROOT = root;
  const outside = join(root, '..', 'dop-product-image-outside-' + Date.now() + '.webp');
  try {
    const storage = new ProductImageStorage();
    await writeFile(outside, Buffer.from('outside-safe'));
    await mkdir(join(root, 'folder'), { recursive: true });
    await symlink(outside, join(root, 'folder', 'link.webp'));
    assert.equal(await storage.exists('uploads/products/folder/link.webp'), false);
    await storage.remove('uploads/products/folder/link.webp');
    assert.deepEqual(await readFile(outside), Buffer.from('outside-safe'));
    assert.equal(await storage.exists('https://example.com/image.webp'), false);
    assert.equal(await storage.exists('data:image/webp;base64,AAAA'), false);
    await storage.remove('https://example.com/image.webp');
    await storage.remove('data:image/webp;base64,AAAA');
    assert.deepEqual(await readFile(outside), Buffer.from('outside-safe'));
  } finally {
    if (previous === undefined) delete process.env.PRODUCT_IMAGES_ROOT;
    else process.env.PRODUCT_IMAGES_ROOT = previous;
    await rm(root, { recursive: true, force: true });
    await rm(outside, { force: true });
  }
});
