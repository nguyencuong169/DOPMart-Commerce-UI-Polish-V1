import type { Client } from 'pg';
import { realpath, stat } from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';

export async function verifyDemoCatalog(db: Client) {
  const { rows:[counts] } = await db.query(`SELECT
    (SELECT count(*)::int FROM "Category") AS categories,
    (SELECT count(*)::int FROM "Product" WHERE active AND category <> 'combo') AS products,
    (SELECT count(*)::int FROM "ProductUnit") AS units,
    (SELECT count(*)::int FROM "Combo" WHERE "isActive" AND status='active') AS combos,
    (SELECT count(*)::int FROM "Promotion" WHERE active AND kind <> 'shipping') AS vouchers,
    (SELECT count(*)::int FROM "Order" WHERE status='completed') AS orders`);
  for (const [name, count] of Object.entries(counts)) {
    if (!count) throw new Error('Incomplete demo baseline: no ' + name);
  }
  const { rows: malformed } = await db.query(`
    SELECT p.id FROM "Product" p WHERE p.active AND p.category <> 'combo' AND (
      NOT EXISTS (SELECT 1 FROM "Inventory" i WHERE i."productId"=p.id AND i.quantity >= 0)
      OR (SELECT count(*) FROM "ProductUnit" u WHERE u."productId"=p.id AND u.multiplier=1) < 1
      OR (SELECT count(*) FROM "ProductUnit" u WHERE u."productId"=p.id AND u."isDefault") <> 1
      OR EXISTS (SELECT 1 FROM "ProductUnit" u WHERE u."productId"=p.id AND (u.multiplier<1 OR u.price<0))
    ) LIMIT 10`);
  if (malformed.length) throw new Error('Missing inventory or valid sale units: '+malformed.map(p=>p.id).join(', '));
  const roots:Record<string,string> = {
    products: resolve(process.env.PRODUCT_IMAGES_ROOT || 'uploads/products'),
    categories: resolve(process.env.CATEGORY_IMAGES_ROOT || 'uploads/categories'),
  };
  const {rows: images} = await db.query(`
    SELECT DISTINCT path FROM (
      SELECT "imagePath" AS path FROM "Product" WHERE active
      UNION ALL SELECT u."imagePath" FROM "ProductUnit" u JOIN "Product" p ON p.id=u."productId" WHERE p.active
      UNION ALL SELECT icon FROM "Category"
    ) AS paths WHERE path LIKE 'uploads/%' OR path LIKE '/uploads/%'`);
  const missing: string[] = [];
  for (const {path} of images) {
    const [,group,file] = /^\/?uploads\/(products|categories)\/([\w./-]+)$/u.exec(path) ?? [];
    if (!group || file.split('/').some((part: string) => !part || part==='.' || part==='..')) {
      missing.push(path); continue;
    }
    try {
      const root=await realpath(roots[group]);
      const asset=await realpath(resolve(root,file));
      const local=relative(root,asset);
      if (!local || local.startsWith('..') || isAbsolute(local) || !(await stat(asset)).isFile()) missing.push(path);
    } catch { missing.push(path); }
  }
  if (missing.length) throw new Error('API image files missing/invalid (no files copied): ' + missing.join(', '));
  const {rows: noSingleImage} = await db.query(`
    SELECT p.id FROM "Product" p
    WHERE p.active AND p.category<>'combo' AND NOT EXISTS (
      SELECT 1 FROM "ProductUnit" u WHERE u."productId"=p.id AND u.multiplier=1
      AND (u."imagePath" ~ '^/?uploads/products/' OR (u."isDefault" AND p."imagePath" ~ '^/?uploads/products/'))
    ) LIMIT 10`);
  if (noSingleImage.length) throw new Error('Missing API single-unit image: '+noSingleImage.map(p=>p.id).join(', '));
  return {...counts, imageFiles: images.length};
}
