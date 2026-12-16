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
  const {rows: unbalanced} = await db.query(`
    WITH sold AS (
      SELECT o.id AS order_id,l."productId",sum(l.quantity::bigint*l."unitMultiplier") AS qty
      FROM "OrderItem" l JOIN "Order" o ON o.id=l."orderId"
      WHERE o.status='completed' GROUP BY o.id,l."productId"
    ), held AS (
      SELECT l."productId",sum(l.quantity::bigint*l."unitMultiplier") AS qty
      FROM "OrderItem" l JOIN "Order" o ON o.id=l."orderId"
      WHERE o.status IN ('pending','confirmed','shipping') GROUP BY l."productId"
    ), moved AS (SELECT "productId",sum(delta) AS qty FROM "StockMovement" GROUP BY "productId"),
    receipts AS (
      SELECT r."productId",sum(r.quantity::bigint*r.multiplier) AS qty
      FROM "StockReceiptItem" r JOIN "StockReceipt" h ON h.id=r."receiptId"
      WHERE h.status='CONFIRMED' GROUP BY r."productId"
    ), opening AS (
      SELECT "productId",sum(delta) AS qty FROM "StockMovement"
      WHERE reason='OPENING_STOCK_RECEIPT' GROUP BY "productId"
    ), combo_usage AS (
      SELECT l."comboId",sum(l.quantity) AS qty FROM "OrderCombo" l
      JOIN "Order" o ON o.id=l."orderId" WHERE o.status<>'cancelled' GROUP BY l."comboId"
    ), order_totals AS (
      SELECT "orderId",sum(quantity::bigint*"unitPrice") AS subtotal FROM "OrderItem" GROUP BY "orderId"
    ), voucher_usage AS (
      SELECT "promotionCode",count(*) AS used FROM "Order"
      WHERE status<>'cancelled' AND discount>0 GROUP BY "promotionCode"
    )
    SELECT 'inventory '||i."productId" AS problem FROM "Inventory" i
    LEFT JOIN held h ON h."productId"=i."productId" LEFT JOIN moved m ON m."productId"=i."productId"
    WHERE i.quantity<>COALESCE(m.qty,0) OR i."reservedQuantity"<>COALESCE(h.qty,0)
       OR i."reservedQuantity">i.quantity
    UNION ALL SELECT 'receipt '||COALESCE(r."productId",m."productId") FROM receipts r
    FULL JOIN opening m ON m."productId"=r."productId" WHERE r.qty IS DISTINCT FROM m.qty
    UNION ALL SELECT 'sold '||s.order_id||'/'||s."productId" FROM sold s
    WHERE NOT EXISTS (SELECT 1 FROM "StockMovement" m WHERE m."productId"=s."productId"
      AND m.reason='ORDER_DELIVERED:'||s.order_id AND m.delta=-s.qty)
    UNION ALL SELECT 'combo '||c.id FROM "Combo" c LEFT JOIN combo_usage u ON u."comboId"=c.id
    WHERE c."quantitySold"<>COALESCE(u.qty,0) OR (c."quantityLimit">0 AND c."quantitySold">c."quantityLimit")
    UNION ALL SELECT 'order '||o.id FROM "Order" o LEFT JOIN order_totals t ON t."orderId"=o.id
    WHERE o.subtotal IS DISTINCT FROM t.subtotal OR o.total<>o.subtotal+o."shippingFee"-o.discount
       OR o.discount<>o."shippingDiscount"+o."merchandiseDiscount"
    UNION ALL SELECT 'voucher '||p.code FROM "Promotion" p JOIN voucher_usage u ON u."promotionCode"=p.code
    WHERE p."quantityLimit">0 AND u.used>p."quantityLimit"`);
  if (unbalanced.length) throw new Error('Unbalanced demo data: '+unbalanced.map(row=>row.problem).join(', '));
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
