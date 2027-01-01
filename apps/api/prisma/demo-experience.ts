import type { Client } from 'pg';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { reconcile } from './production-reconcile';

export const experienceMarker='DOP Mart disposable experience database v1';
function slice(sql:string, start:string, end:string) {
  const a=sql.indexOf(start), b=sql.indexOf(end,a+start.length);
  if(a<0 || b<=a) throw new Error('Missing catalog seed section: '+start);
  return sql.slice(a,b);
}

/** Import catalog only. Never import production identity, password, order or stock
 * history from a live DB. The production pilot SQL is authoritative for overlaps. */
export async function seedExperience(db:Client) {
  const local=readFileSync(resolve('prisma/dml.sql'),'utf8');
  const prod=readFileSync(resolve('prisma/dml.production.sql'),'utf8');
  await db.query(slice(local,'INSERT INTO "Category"','INSERT INTO "PartnerStore"'));
  await db.query(slice(local,'INSERT INTO "Staff"','-- Catalog, units and opening inventory'));
  await db.query(slice(prod,'-- 4. Active Production Products','-- BEGIN OPENING_OFFERS_PRODUCTION_DML'));
  // Additional established local SKUs, with their existing product images.
  // Keep current production SKU records and their units/price unchanged.
  const extra=slice(local,'INSERT INTO "Product" (','UPDATE "Product" SET "partnerStoreId"');
  const conflict=extra.indexOf('ON CONFLICT ("id") DO UPDATE SET');
  if(conflict<0) throw new Error('Missing local catalog conflict boundary');
  await db.query(extra.slice(0,conflict)+'ON CONFLICT ("id") DO NOTHING;');
  await db.query(slice(local,'-- Synchronized multi-unit packaging','-- Every fallback SKU'));
  await db.query(`INSERT INTO "ProductUnit"(id,"productId",name,multiplier,price,"oldPrice","imagePath","isDefault")
    SELECT 'unit-'||p.id||'-single',p.id,p.unit,1,p.price,p."oldPrice",p."imagePath",true FROM "Product" p
    WHERE NOT EXISTS(SELECT FROM "ProductUnit" u WHERE u."productId"=p.id);
    UPDATE "Product" p SET "baseUnit"=u.name,unit=u.name,price=u.price,"oldPrice"=u."oldPrice"
    FROM "ProductUnit" u WHERE u."productId"=p.id AND u."isDefault" AND u.multiplier=1;`);
  await db.query(slice(prod,'-- BEGIN OPENING_OFFERS_PRODUCTION_DML','-- END OPENING_OFFERS_PRODUCTION_DML'));
  await db.query(slice(prod,'-- BEGIN PREPAID_CARD_PRODUCTION_DML','-- END PREPAID_CARD_PRODUCTION_DML'));
  await db.query(readFileSync(resolve('prisma/dml.local.sql'),'utf8'));
}

export async function verifyExperience(db:Client,initial:boolean) {
  await reconcile(db,'current','current');
  const {rows:[counts]}=await db.query(`WITH ranked AS (
     SELECT i."productId",sum(i.quantity*i."unitMultiplier") AS sold FROM "OrderItem" i
     JOIN "Order" o ON o.id=i."orderId" JOIN "SellerOrder" s ON s.id=i."sellerOrderId"
     WHERE s.status='completed' AND s."completedAt">now()-interval '30 days' GROUP BY 1
   ), shelves AS (
     SELECT p.*,u."oldPrice" > u.price AS sale, COALESCE(r.sold,0) sold,
      p."createdAt">now()-interval '14 days' AS recent
     FROM "Product" p JOIN "ProductUnit" u ON u."productId"=p.id AND u."isDefault"
     JOIN "Inventory" i ON i."productId"=p.id LEFT JOIN ranked r ON r."productId"=p.id
     WHERE p.active AND p."partnerStoreId" IS NULL AND i.quantity-i."reservedQuantity">=u.multiplier
   )
   SELECT (SELECT count(*)::int FROM "Product" WHERE "partnerStoreId" IS NULL) dop_products,
    (SELECT count(*)::int FROM "PartnerStore") stores,
    (SELECT count(*)::int FROM "Product" WHERE "partnerStoreId" IS NOT NULL) seller_products,
    (SELECT count(*)::int FROM "ProductUnit") units,
    (SELECT count(*)::int FROM "PartnerVoucher") seller_vouchers,
    (SELECT count(*)::int FROM "Promotion") dop_vouchers,
    (SELECT count(*)::int FROM "Combo") combos,
    (SELECT count(*)::int FROM "Combo" c WHERE c.status='active' AND c."isActive" AND c."startDate"<=now() AND c."endDate">now()
      AND (c."quantityLimit"=0 OR c."quantitySold"<c."quantityLimit")
      AND NOT EXISTS(SELECT FROM "ComboItem" ci JOIN "Inventory" i ON i."productId"=ci."productId" WHERE ci."comboId"=c.id AND i.quantity-i."reservedQuantity"<ci.qty)) live_combos,
    (SELECT count(*)::int FROM "Customer") customers,
    (SELECT count(*)::int FROM "Order") orders,
    (SELECT count(*)::int FROM "Order" WHERE status='completed') delivered,
    (SELECT count(*)::int FROM "SellerOrder" WHERE "managedBySeller") seller_orders,
    (SELECT count(*)::int FROM "ClassifiedPost") posts,
    (SELECT count(*)::int FROM "ClassifiedPost" WHERE "deletedAt" IS NULL AND "endedAt" IS NULL AND "expiresAt">now()) visible_posts,
    (SELECT count(*)::int FROM "ClassifiedLike") reactions,
    (SELECT count(*)::int FROM "ClassifiedComment") comments,
    (SELECT count(*)::int FROM "ClassifiedCommentLike") comment_likes,
    (SELECT count(*)::int FROM shelves WHERE recent AND NOT coalesce(sale,false)) new_products,
    (SELECT count(*)::int FROM shelves WHERE sale) deal_products,
    (SELECT count(*)::int FROM shelves WHERE NOT recent AND NOT coalesce(sale,false) AND sold>0) real_best_sellers,
    (SELECT count(DISTINCT status)::int FROM "Order") order_states,
    (SELECT count(*)::int FROM "OrderCombo") combo_orders,
    (SELECT count(*)::int FROM "PrepaidPurchase") gift_requests,
    (SELECT count(*)::int FROM "PrepaidEntry" WHERE kind='DEBIT') gift_debits,
    (SELECT count(*)::int FROM "GroupOrder") group_orders,
    (SELECT count(DISTINCT status)::int FROM "GroupOrder") group_states,
    (SELECT count(*)::int FROM "Inventory" WHERE quantity=0) out_of_stock,
    (SELECT (max("createdAt")::date-min("createdAt")::date)::int FROM "Order") history_days`);
  if(initial) {
    const minimums:Record<string,number>={dop_products:16,stores:4,seller_products:20,seller_vouchers:24,dop_vouchers:7,combos:9,live_combos:5,
      customers:50,orders:600,delivered:500,seller_orders:50,posts:28,visible_posts:24,reactions:150,comments:80,
      new_products:6,deal_products:6,real_best_sellers:6,order_states:5,combo_orders:5,gift_requests:4,gift_debits:1,group_orders:10,group_states:5,out_of_stock:1,history_days:150};
    for(const [key,min] of Object.entries(minimums)) if(counts[key]<min) throw new Error('Incomplete experience data: '+key+'='+counts[key]+' (minimum '+min+')');
    const {rows:invalid}=await db.query(`WITH stock AS (
       SELECT "productId",id,sum(delta) OVER(PARTITION BY "productId" ORDER BY "createdAt",id) AS balance FROM "StockMovement"
     )
     SELECT 'negative historical stock: '||"productId" AS reason FROM stock WHERE balance<0
     UNION ALL SELECT 'order before product: '||l.id FROM "OrderItem" l JOIN "Product" p ON p.id=l."productId"
       JOIN "Order" o ON o.id=l."orderId" WHERE o."createdAt"<p."createdAt"
     UNION ALL SELECT 'combo quantity mismatch: '||c.id FROM "Combo" c WHERE c."quantitySold"<>(SELECT coalesce(sum(quantity),0) FROM "OrderCombo" WHERE "comboId"=c.id)
     UNION ALL SELECT 'incorrect member snapshot: '||g.id FROM "GroupOrder" g JOIN "Order" o ON o.id=g."orderId"
       WHERE g.status='ORDERED' AND o.subtotal IS DISTINCT FROM (SELECT sum((a->>'subtotal')::int) FROM jsonb_array_elements(g."memberAllocationSnapshot"->'allocations') a)
     UNION ALL SELECT 'invalid reaction time: '||r."postId" FROM "ClassifiedLike" r JOIN "ClassifiedPost" p ON p.id=r."postId" WHERE r."createdAt"<p."createdAt" OR r."createdAt">now()
     UNION ALL SELECT 'invalid comment time: '||c.id FROM "ClassifiedComment" c JOIN "ClassifiedPost" p ON p.id=c."postId" WHERE c."createdAt"<p."createdAt" OR c."createdAt">now()
     LIMIT 10`);
    if(invalid.length) throw new Error(invalid.map(r=>r.reason).join('; '));
    const {rows:paths}=await db.query(`SELECT DISTINCT "imagePath" path FROM "Product" WHERE active UNION SELECT DISTINCT "imagePath" FROM "ProductUnit"`);
    for(const {path} of paths) {
      if(!path?.startsWith('uploads/products/') || path.includes('..')) throw new Error('Invalid product image path: '+path);
      readFileSync(resolve(path));
    }
  }
  return counts;
}
