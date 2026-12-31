import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises';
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

test('rejects symlink targets and external URLs without touching outside files', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dop-product-images-symlink-'));
  const previous = process.env.PRODUCT_IMAGES_ROOT;
  process.env.PRODUCT_IMAGES_ROOT = root;
  const outsideDir = await mkdtemp(join(tmpdir(), 'dop-product-image-outside-'));
  const outside = join(outsideDir, 'link.webp');
  try {
    const storage = new ProductImageStorage();
    await writeFile(outside, Buffer.from('outside-safe'));
    // Windows file symlinks require a privilege not needed for directory junctions.
    // Both fixtures resolve the requested raster outside the storage root.
    if (process.platform === 'win32') await symlink(outsideDir, join(root, 'folder'), 'junction');
    else {
      await mkdir(join(root, 'folder'), { recursive: true });
      await symlink(outside, join(root, 'folder', 'link.webp'));
    }
    assert.equal(await storage.exists('uploads/products/folder/link.webp'), false);
    await storage.remove('uploads/products/folder/link.webp');
    assert.deepEqual(await readFile(outside), Buffer.from('outside-safe'));
    assert.equal(await storage.exists('https://example.com/image.webp'), false);
    await storage.remove('https://example.com/image.webp');
    assert.deepEqual(await readFile(outside), Buffer.from('outside-safe'));
  } finally {
    if (previous === undefined) delete process.env.PRODUCT_IMAGES_ROOT;
    else process.env.PRODUCT_IMAGES_ROOT = previous;
    await rm(root, { recursive: true, force: true });
    await rm(outsideDir, { recursive: true, force: true });
  }
});

test('legacy configuration separates new media from the bundled files and preserves old URLs', async () => {
  const sandbox = await mkdtemp(join(tmpdir(), 'dop-product-root-'));
  const bundled = join(sandbox, 'products');
  const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010804000000b51c0c020000000b4944415478da63fcff1f0003030200efbfd5640000000049454e44ae426082', 'hex');
  const legacyPath = 'uploads/products/legacy/old.png';
  try {
    await mkdir(join(bundled, 'legacy'), {recursive:true});
    await writeFile(join(bundled, 'legacy/old.png'), png);
    const storage = new ProductImageStorage(bundled,bundled);
    assert.equal(storage.root,join(sandbox,'runtime-products'));
    assert.deepEqual(storage.readRoots,[storage.root,bundled]);
    assert.equal(await storage.exists(legacyPath),true);
    const path=await storage.save('new-product',png);
    assert.deepEqual(await readFile(join(storage.root,path.slice('uploads/products/'.length))),png);
    await assert.rejects(stat(join(bundled,path.slice('uploads/products/'.length))),{code:'ENOENT'});
    await storage.remove(legacyPath);
    assert.deepEqual(await readFile(join(bundled,'legacy/old.png')),png);
    await storage.remove(path);
    assert.equal(await storage.exists(path),false);
    const explicit = new ProductImageStorage(join(sandbox,'durable'),bundled);
    assert.equal(await explicit.exists(legacyPath),true);
    const persistent = await explicit.save('new-product',png);
    assert.equal(await new ProductImageStorage(explicit.root,bundled).exists(persistent),true);
    const nested = new ProductImageStorage(join(bundled,'custom'),bundled);
    await assert.rejects(nested.save('new-product',png),/outside bundled artwork/);
    await assert.rejects(stat(join(bundled,'custom')),{code:'ENOENT'});
    const alias=join(sandbox,'alias');
    await symlink(bundled,alias,process.platform==='win32'?'junction':'dir');
    const linked=new ProductImageStorage(alias,bundled);
    await assert.rejects(linked.save('new-product',png),/outside bundled artwork/);
    await linked.remove(legacyPath);
    assert.equal(await storage.exists(legacyPath),true);
  } finally {await rm(sandbox,{recursive:true,force:true});}
});


test('SKU cover overwrites the same filename, preserves the bundled artwork and rolls back failed updates', async () => {
  const sandbox=await mkdtemp(join(tmpdir(),'dop-cover-'));
  const bundled=join(sandbox,'products');
  const root=join(sandbox,'runtime-products');
  const png=Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010804000000b51c0c020000000b4944415478da63fcff1f0003030200efbfd5640000000049454e44ae426082','hex');
  const png2=Buffer.from(png);png2[25]=2;
  try {
    await mkdir(join(bundled,'sku-75708'),{recursive:true});
    await writeFile(join(bundled,'sku-75708/packshot.png'),png);
    const storage=new ProductImageStorage(root,bundled);
    const replace=(bytes)=>storage.replaceProduct('sku-75708',bytes,async(path,publish)=>{await publish();return path;});
    const first=await replace(png);
    assert.equal(first,'uploads/products/sku-75708/cover.png');
    assert.equal(await replace(png2),first);
    const file=join(root,'sku-75708/cover.png');
    assert.deepEqual(await readFile(file),png2);
    assert.deepEqual(await readdir(join(root,'sku-75708')),['cover.png']);
    await assert.rejects(storage.replaceProduct('sku-75708',png,async(_path,publish)=>{
      await publish();throw new Error('transaction rollback');
    }),/transaction rollback/);
    assert.deepEqual(await readFile(file),png2);
    await assert.rejects(storage.replaceProduct('sku-75708',png,async()=>{throw new Error('ownership rejected');}),/ownership rejected/);
    assert.deepEqual(await readFile(file),png2);
    assert.deepEqual(await readFile(join(bundled,'sku-75708/packshot.png')),png);
    await Promise.all([replace(png),replace(png2)]);
    assert.deepEqual(await readFile(file),png2);
    assert.deepEqual(await readdir(join(root,'sku-75708')),['cover.png']);
    const second=await storage.replaceProduct('../escape',png,async(path,publish)=>{await publish();return path;});
    assert.match(second,/^uploads\/products\/product-[0-9a-f]{32}\/cover\.png$/);
    assert.equal(await storage.exists(second),true);
  } finally {await rm(sandbox,{recursive:true,force:true});}
});
