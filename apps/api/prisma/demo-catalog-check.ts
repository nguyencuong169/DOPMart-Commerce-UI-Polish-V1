import type { Client } from 'pg';
import { realpath, stat } from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';
import { ProductImageStorage } from '../src/product-image-storage';
import { catalogShelf } from '../src/catalog-shelves';

export async function verifyDemoCatalog(db: Client) {
  const { rows:[counts] } = await db.query(`SELECT
    (SELECT count(*)::int FROM "Category") AS categories,
    (SELECT count(*)::int FROM "PartnerStore") AS "partnerStores",
    (SELECT count(*)::int FROM "Product" WHERE active AND category <> 'combo') AS products,
    (SELECT count(*)::int FROM "ProductUnit") AS units,
    (SELECT count(*)::int FROM "Combo") AS combos,
    (SELECT count(*)::int FROM "Promotion") AS vouchers,
    (SELECT count(*)::int FROM "Order") AS orders,
    (SELECT count(DISTINCT status)::int FROM "Order" WHERE status IN ('pending','confirmed','shipping','completed','cancelled')) AS "orderStates",
    (SELECT count(*)::int FROM "Staff" WHERE active AND "passwordHash" IS NOT NULL) AS "staffLogins",
    (SELECT count(*)::int FROM "Customer" WHERE "passwordHash" IS NOT NULL) AS customers,
    (SELECT count(*)::int FROM "CustomerAddress") AS addresses,
    (SELECT count(*)::int FROM "SavedVoucher") AS "savedVouchers",
    (SELECT count(*)::int FROM "GroupOrder" WHERE status='OPEN') AS "openGroups",
    (SELECT count(*)::int FROM "GroupOrder" WHERE status='LOCKED') AS "lockedGroups",
    (SELECT count(*)::int FROM "GroupOrder" g JOIN "Order" o ON g."orderId"=o.id
      WHERE g.status='ORDERED' AND o.status='completed' AND g."ownerId"=o."customerId"
      AND NOT EXISTS (SELECT 1 FROM "GroupOrderItem" l WHERE l."groupId"=g.id)) AS "orderedGroups",
    (SELECT count(*)::int FROM "GroupOrderItem") AS "groupCartLines",
    (SELECT count(*)::int FROM "Inventory" WHERE quantity=0) AS "outOfStock"`);
  const minimums: Record<string, number> = {
    categories:7, partnerStores:3, products:29, units:29, combos:11, vouchers:13, orders:11, orderStates:5,
    staffLogins:6, customers:3, addresses:3, savedVouchers:3, openGroups:1, lockedGroups:1, orderedGroups:1, groupCartLines:5,outOfStock:1,
  };
  for (const [name, minimum] of Object.entries(minimums)) {
    if (counts[name] < minimum) throw new Error(`Incomplete demo baseline: ${name}=${counts[name]}, expected at least ${minimum}`);
  }
  const {rows:[coverage]} = await db.query(`
    WITH live AS (
      SELECT c.id, count(ci.id) AS size FROM "Combo" c JOIN "ComboItem" ci ON ci."comboId"=c.id
      WHERE c."isActive" AND c.status='active'
        AND (c."startDate" IS NULL OR c."startDate"<=NOW())
        AND (c."endDate" IS NULL OR c."endDate">NOW()) GROUP BY c.id
    )
    SELECT
      (SELECT count(DISTINCT role)=6 FROM "Staff" WHERE active AND "passwordHash" IS NOT NULL) AS "staffRoles",
      EXISTS (SELECT FROM "Staff" WHERE NOT active) AS "disabledStaff",
      EXISTS (SELECT FROM "Inventory" i JOIN "Product" p ON p.id=i."productId"
        WHERE p.active AND i.quantity>0 AND i.quantity<p.target) AS "lowStock",
      (SELECT count(DISTINCT CASE WHEN delivered>=10 THEN 'vip' WHEN delivered>=3 THEN 'regular' ELSE 'new' END)=3
       FROM (SELECT c.id,count(o.id) AS delivered FROM "Customer" c LEFT JOIN "Order" o
         ON o."customerId"=c.id AND o.status='completed' GROUP BY c.id) t) AS "customerTiers",
      EXISTS (SELECT FROM "CartItem" c JOIN "ProductUnit" u ON (u.id,u."productId")=(c."unitId",c."productId")
        GROUP BY c."customerId",c."productId" HAVING count(DISTINCT u.multiplier)>1) AS "personalCartUnits",
      (SELECT count(DISTINCT status)=5 FROM "GroupOrder" WHERE status IN ('OPEN','LOCKED','ORDERED','CANCELLED','EXPIRED')) AS "groupStates",
      EXISTS (SELECT FROM "StockReceipt" r JOIN "StockReceiptItem" l ON l."receiptId"=r.id
        JOIN "AuditLog" a ON a.action='STOCK_RECEIPT_DRAFT:'||r.id AND a."staffId"=r."createdBy"
        WHERE r.status='DRAFT' AND r."confirmedAt" IS NULL AND NOT EXISTS (SELECT FROM "StockMovement" m WHERE m."receiptId"=r.id)) AS "draftReceipt",
      EXISTS (SELECT FROM "Order" WHERE "sourceChannel"='dop_app') AND EXISTS (SELECT FROM "Order" o
        WHERE o."sourceChannel" IS NULL AND NOT EXISTS (SELECT FROM "GroupOrder" g WHERE g."orderId"=o.id)) AS "orderSources",
      EXISTS (SELECT FROM "CustomerNotificationPreference" WHERE NOT news AND NOT promotions) AS "optedOut",
      EXISTS (SELECT FROM "StaffNotificationRead") AND EXISTS (SELECT FROM "CustomerNotification" WHERE "readAt" IS NULL) AS "inboxStates",
      EXISTS (SELECT FROM "AnnouncementCampaign" WHERE "publishedAt" IS NULL) AND EXISTS (
        SELECT FROM "AnnouncementCampaign" c JOIN "CustomerNotification" n ON n."campaignId"=c.id
        WHERE c."publishedAt" IS NOT NULL GROUP BY c.id HAVING count(*)=c."recipientCount" AND count(n."readAt")>0) AS "campaignHistory",
      (SELECT count(DISTINCT size)=3 FROM live WHERE size IN(2,3,4)) AS "comboSizes",
      EXISTS (SELECT FROM "Combo" WHERE "quantityLimit">0 AND "quantitySold">0) AS "limitedCombo",
      EXISTS (SELECT FROM "Combo" WHERE "dailyHours" IS NOT NULL) AS "scheduledCombo",
      (SELECT count(DISTINCT status)=2 FROM "Combo" WHERE status IN('active','paused')) AS "comboStates",
      (SELECT count(DISTINCT kind)=2 FROM "Promotion" WHERE active AND kind IN('fixed','percent') AND "startsAt"<=NOW() AND "endsAt">NOW()) AS "usableVoucherTypes",
      EXISTS (SELECT FROM "Promotion" WHERE active AND "quantityLimit"=0) AS "unlimitedVoucher",
      EXISTS (SELECT FROM "Promotion" WHERE active AND "quantityLimit">0) AS "limitedVoucher",
      EXISTS (SELECT FROM "Promotion" WHERE active AND "endsAt"<NOW()) AS "expiredVoucher",
      EXISTS (SELECT FROM "Promotion" WHERE active AND "startsAt">NOW()) AS "futureVoucher",
      EXISTS (SELECT FROM "Promotion" WHERE NOT active AND kind<>'shipping') AS "pausedVoucher",
      EXISTS (SELECT FROM "Promotion" p JOIN "Order" o ON o."promotionCode"=p.code AND o.status<>'cancelled' AND o.discount>0
        WHERE p."quantityLimit">0 GROUP BY p.id HAVING count(*)=p."quantityLimit") AS "exhaustedVoucher"`);
  const missingCases=Object.entries(coverage).filter(([,ok])=>ok!==true).map(([name])=>name);
  if (missingCases.length) throw new Error('Missing demo scenarios: '+missingCases.join(', '));

  // Use exactly the same shelf classifier and physical-sales ranking as the API.
  const {rows: ranks}=await db.query(`SELECT i."productId" AS id FROM "OrderItem" i JOIN "Order" o ON o.id=i."orderId"
    WHERE o.status='completed' AND COALESCE(o."completedAt",o."createdAt") BETWEEN
    (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')-INTERVAL '30 days' AND (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
    GROUP BY i."productId" HAVING sum(i.quantity::bigint*i."unitMultiplier")>0
    ORDER BY sum(i.quantity::bigint*i."unitMultiplier") DESC,i."productId"`);
  const ranked=new Map<string,number>(ranks.map((r,i)=>[r.id,i+1]));
  const {rows: shelfProducts}=await db.query(`SELECT p.id,p."createdAt",p.price,p."oldPrice",
    json_build_object('quantity',i.quantity,'reservedQuantity',i."reservedQuantity") AS inventory,
    (SELECT json_agg(u) FROM "ProductUnit" u WHERE u."productId"=p.id) AS units
    FROM "Product" p JOIN "Inventory" i ON i."productId"=p.id WHERE p.active AND p.category<>'combo'`);
  const shelves={saleProducts:0,newProducts:0,bestSellers:0,hotProducts:0};
  for (const p of shelfProducts) {
    const {homeShelf,isFeatured}=catalogShelf({...p,units:p.units??[]},ranked);
    if (homeShelf==='sale') shelves.saleProducts++;
    if (homeShelf==='new') shelves.newProducts++;
    if (homeShelf==='best') shelves.bestSellers++;
    if (isFeatured) shelves.hotProducts++; // top sellers of the last 30 days, never hand-set
  }
  if (Object.values(shelves).some(n=>n===0)) throw new Error('Missing populated demo shelf: '+JSON.stringify(shelves));
  const { rows: malformed } = await db.query(`
    SELECT p.id FROM "Product" p WHERE p.active AND p.category <> 'combo' AND (
      NOT EXISTS (SELECT 1 FROM "Inventory" i WHERE i."productId"=p.id AND i.quantity >= 0)
      OR (SELECT count(*) FROM "ProductUnit" u WHERE u."productId"=p.id AND u.multiplier=1) < 1
      OR NOT EXISTS (SELECT FROM "ProductUnit" u WHERE u."productId"=p.id AND u.multiplier=1 AND u.name=p.unit
        AND u.name=p."baseUnit" AND u.price=p.price AND u."oldPrice" IS NOT DISTINCT FROM p."oldPrice")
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
  const productImages = new ProductImageStorage();
  const roots:Record<string,readonly string[]> = {
    products: productImages.readRoots,
    categories: [resolve(process.env.CATEGORY_IMAGES_ROOT || 'uploads/categories')],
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
    let found=false;
    for (const candidate of roots[group]) {
      try {
        const root=await realpath(candidate);
        const asset=await realpath(resolve(root,file));
        const local=relative(root,asset);
        if (local && !local.startsWith('..') && !isAbsolute(local) && (await stat(asset)).isFile()) { found=true; break; }
      } catch { /* legacy/bundled artwork remains readable */ }
    }
    if(!found)missing.push(path);
  }
  if (missing.length) throw new Error('API image files missing/invalid (no files copied): ' + missing.join(', '));
  const {rows: noSingleImage} = await db.query(`
    SELECT p.id FROM "Product" p
    WHERE p.active AND p.category<>'combo' AND NOT EXISTS (
      SELECT 1 FROM "ProductUnit" u WHERE u."productId"=p.id AND u.multiplier=1
      AND (u."imagePath" ~ '^/?uploads/products/' OR (u."isDefault" AND p."imagePath" ~ '^/?uploads/products/'))
    ) LIMIT 10`);
  if (noSingleImage.length) throw new Error('Missing API single-unit image: '+noSingleImage.map(p=>p.id).join(', '));
  return {...counts, ...shelves, imageFiles: images.length};
}
