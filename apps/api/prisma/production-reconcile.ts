import type { Client } from 'pg';

// Aggregate by sale snapshot and fulfillment. A cancelled seller can share an open order.
const stockCtes = `WITH lines AS (
 SELECT l.*,coalesce(s.status,o.status) AS effective, s."orderId" AS part_parent, o.id AS parent_id
 FROM public."OrderItem" l LEFT JOIN public."Order" o ON o.id=l."orderId" LEFT JOIN public."SellerOrder" s ON s.id=l."sellerOrderId"
), held AS (
 SELECT "productId",sum(quantity::numeric*"unitMultiplier") qty FROM lines
 WHERE effective IN ('pending','confirmed','shipping') GROUP BY 1
), moved AS (
 SELECT "productId",sum(delta) qty FROM public."StockMovement" GROUP BY 1
), stock AS (
 SELECT p.id,i."productId",i.quantity,i."reservedQuantity",coalesce(m.qty,0) booked,coalesce(h.qty,0) held
 FROM public."Product" p FULL JOIN public."Inventory" i ON p.id=i."productId"
 LEFT JOIN moved m ON m."productId"=p.id LEFT JOIN held h ON h."productId"=p.id
 -- ensureComboReference creates an inactive Product identity only for Cart,
 -- Wishlist and GroupOrderItem. OrderItem/Inventory refer to physical SKUs.
 -- Exclude ONLY the exact non-stock reference shape; any inventory/ledger,
 -- receipt, sale unit, component or order-line evidence must still be checked.
 WHERE NOT coalesce(p.id LIKE 'combo:%' AND length(p.id)>6 AND p.category='combo'
   AND NOT p.active AND p."partnerStoreId" IS NULL AND i."productId" IS NULL
   AND NOT EXISTS(SELECT 1 FROM public."StockMovement" x WHERE x."productId"=p.id)
   AND NOT EXISTS(SELECT 1 FROM public."OrderItem" x WHERE x."productId"=p.id)
   AND NOT EXISTS(SELECT 1 FROM public."StockReceiptItem" x WHERE x."productId"=p.id)
   AND NOT EXISTS(SELECT 1 FROM public."ProductUnit" x WHERE x."productId"=p.id)
   AND NOT EXISTS(SELECT 1 FROM public."ComboItem" x WHERE x."productId"=p.id),false)
)`;
const stockMismatch = 'id IS NULL OR "productId" IS NULL OR quantity<0 OR "reservedQuantity" NOT BETWEEN 0 AND quantity OR quantity<>booked';
const holdMismatch = 'held IS DISTINCT FROM "reservedQuantity"';
const commerce = `${stockCtes}, receipt AS (
 SELECT r.id,l."productId",l.quantity::numeric*l.multiplier AS qty FROM public."StockReceipt" r
 JOIN public."StockReceiptItem" l ON l."receiptId"=r.id WHERE r.status='CONFIRMED'
), posted AS (
 SELECT "receiptId" id,"productId",sum(delta) qty FROM public."StockMovement" WHERE "receiptId" IS NOT NULL GROUP BY 1,2
), parts AS (
 SELECT "orderId",sum(total) value,
 CASE WHEN bool_and(status='cancelled') THEN 'cancelled'
 WHEN bool_and(status IN ('cancelled','completed')) THEN 'completed'
 WHEN bool_or(status IN ('shipping','completed')) THEN 'shipping'
 WHEN bool_or(status='pending') THEN 'pending' ELSE 'confirmed' END AS state
 FROM public."SellerOrder" GROUP BY 1
), items AS (
 SELECT "orderId",sum(quantity::numeric*"unitPrice") value FROM lines GROUP BY 1
), errors(k,n) AS (
 SELECT 'units',count(*) FROM public."ProductUnit" WHERE price<0 OR multiplier<=0
 UNION ALL SELECT 'stock',count(*) FROM stock WHERE ${stockMismatch}
 UNION ALL SELECT 'holds',count(*) FROM stock WHERE ${holdMismatch}
 UNION ALL SELECT 'receipts',count(*) FROM receipt r FULL JOIN posted p USING(id,"productId") WHERE r.qty IS DISTINCT FROM p.qty OR r.qty<=0
 UNION ALL SELECT 'line_links',count(*) FROM lines l LEFT JOIN parts p ON p."orderId"=l."orderId"
 WHERE parent_id IS NULL OR "unitMultiplier"<=0 OR quantity<=0 OR ("sellerOrderId" IS NOT NULL AND part_parent IS DISTINCT FROM parent_id)
 OR (p."orderId" IS NOT NULL AND "sellerOrderId" IS NULL)
 UNION ALL SELECT 'orders',count(*) FROM public."Order" o LEFT JOIN items i ON i."orderId"=o.id LEFT JOIN parts p ON p."orderId"=o.id
 WHERE o.status NOT IN ('pending','confirmed','shipping','completed','cancelled') OR i.value IS DISTINCT FROM o.subtotal
 OR o.total<>o.subtotal::bigint+o."shippingFee"-o.discount
 OR (p."orderId" IS NOT NULL AND (p.state<>o.status OR p.value<>o.total))
 UNION ALL SELECT 'seller_orders',count(*) FROM public."SellerOrder" s LEFT JOIN
 (SELECT "sellerOrderId",sum(quantity::numeric*"unitPrice") value FROM lines GROUP BY 1) x ON x."sellerOrderId"=s.id
 WHERE x.value IS DISTINCT FROM s.subtotal OR s.total<>s.subtotal::bigint+s."shippingFee"-s.discount
 OR s.status NOT IN ('pending','confirmed','shipping','completed','cancelled')
)
SELECT k,n FROM errors WHERE n<>0 ORDER BY k`;

const inventoryDetails = `${stockCtes}
SELECT coalesce(id,"productId") sku, quantity, booked, "reservedQuantity" reserved, held,
 coalesce(${stockMismatch},false) stock_error, ${holdMismatch} holds_error
FROM stock WHERE (${stockMismatch}) OR (${holdMismatch})
ORDER BY sku LIMIT 20`;

const prepaid = `WITH ledger AS (
 SELECT "cardId",sum(amount) net,count(*) FILTER(WHERE kind='ISSUE') issued,
 sum(amount) FILTER(WHERE kind='ISSUE') face,count(*) FILTER(WHERE kind='REVERSAL') reversed_count,
 count(*) FILTER(WHERE kind='DEBIT') spent FROM public."PrepaidEntry" GROUP BY 1
), cards AS (
 SELECT c.*,coalesce((to_jsonb(c)->>'reversed')::boolean,false) is_reversed FROM public."PrepaidCard" c
), pairs AS (
 SELECT "cardId","orderId",coalesce(-sum(amount) FILTER(WHERE kind='DEBIT'),0) debit,
 coalesce(sum(amount) FILTER(WHERE kind='REFUND'),0) refund FROM public."PrepaidEntry" WHERE "orderId" IS NOT NULL GROUP BY 1,2
), settlements AS (
 SELECT o.id,o."customerId",o."prepaidAmount",o.total,coalesce(s.status,o.status)='cancelled' cancelled,
 CASE WHEN EXISTS(SELECT FROM public."SellerOrder" x WHERE x."orderId"=o.id) THEN coalesce(s.total,0) ELSE o.total END eligible
 FROM public."Order" o LEFT JOIN public."SellerOrder" s ON s."orderId"=o.id AND s."partnerStoreId" IS NULL
), errors(k,n) AS (
 SELECT 'purchase_card',count(*) FROM public."PrepaidPurchase" p FULL JOIN cards c ON c."purchaseId"=p.id
 WHERE p.id IS NULL OR (p.status='CONFIRMED')<>(c.id IS NOT NULL) OR p."faceValue"<>c."faceValue"
 OR (p.mode='self' AND c.id IS NOT NULL AND p."buyerCustomerId" IS DISTINCT FROM c."ownerCustomerId")
 OR (p.status='PENDING' AND $1::boolean AND to_jsonb(p)->>'expiresAt' IS NULL)
 UNION ALL SELECT 'card_balance',count(*) FROM cards c FULL JOIN ledger l ON l."cardId"=c.id
 WHERE c.id IS NULL OR l.net IS DISTINCT FROM c.balance OR c.balance NOT BETWEEN 0 AND c."faceValue" OR l.issued<>1 OR l.face<>c."faceValue"
 OR (c.is_reversed AND (l.reversed_count<>1 OR c.balance<>0 OR l.spent<>0)) OR (NOT c.is_reversed AND l.reversed_count<>0)
 UNION ALL SELECT 'card_order_refund',count(*) FROM pairs p LEFT JOIN settlements o ON o.id=p."orderId" LEFT JOIN cards c ON c.id=p."cardId"
 WHERE o.id IS NULL OR c."ownerCustomerId" IS DISTINCT FROM o."customerId" OR p.debit<=0 OR p.refund<>CASE WHEN o.cancelled THEN p.debit ELSE 0 END
 UNION ALL SELECT 'order_debit',count(*) FROM settlements o LEFT JOIN (SELECT "orderId",sum(debit) applied FROM pairs GROUP BY 1) p ON o.id=p."orderId"
 WHERE coalesce(p.applied,0)<>o."prepaidAmount" OR o."prepaidAmount" NOT BETWEEN 0 AND least(o.total,o.eligible)
)
SELECT k,n FROM errors WHERE n<>0 ORDER BY k`;

// A cost correction is a separate audit entry, not an edit to the immutable
// sale snapshot. Reject contradictory existing data rather than discarding it.
const adjustments = `WITH adjustments AS (
 SELECT a.*, r."productId" AS receipt_product, i."productId" AS sale_product,
   i."unitCostAtSale", i.quantity, sr.status AS receipt_status, COALESCE(s.status,o.status) AS effective,
   COALESCE(s."managedBySeller",false) AS managed
 FROM public."OrderCostAdjustment" a
 JOIN public."StockReceiptItem" r ON r.id=a."receiptItemId"
 JOIN public."StockReceipt" sr ON sr.id=r."receiptId"
 JOIN public."OrderItem" i ON i.id=a."orderItemId"
 JOIN public."Order" o ON o.id=i."orderId"
 LEFT JOIN public."SellerOrder" s ON s.id=i."sellerOrderId"
), errors(k,n) AS (
 SELECT 'cost_adjustment_links',count(*) FROM adjustments
 WHERE receipt_product<>sale_product OR receipt_status<>'CONFIRMED' OR "unitCostAtSale" IS NULL OR effective<>'completed' OR managed
 UNION ALL
 SELECT 'cost_adjustment_balance',count(*) FROM (
  SELECT "orderItemId","unitCostAtSale",quantity FROM adjustments GROUP BY 1,2,3
  HAVING "unitCostAtSale"::numeric*quantity+sum(amount)<0
 ) a
)
SELECT k,n FROM errors WHERE n<>0 ORDER BY k`;
export async function reconcile(db: Client, cards: 'current' | 'legacy' | 'absent',
  costAdjustments: 'current' | 'absent') {
  const errors = (await db.query(commerce)).rows;
  if (cards !== 'absent') errors.push(...(await db.query(prepaid, [cards === 'current'])).rows);
  if (costAdjustments === 'current') errors.push(...(await db.query(adjustments)).rows);
  if (errors.length) {
    let message='Lệch đối soát: ' + errors.map((r) => r.k + '=' + r.n).join(', ');
    if(errors.some(r=>r.k==='stock'||r.k==='holds')) {
      const {rows}=await db.query(inventoryDetails);
      const value=(n:unknown)=>n==null?'thiếu':String(n);
      message+='\nSKU lệch (tối đa 20; số lượng quy đổi về đơn vị cơ sở):\n'+rows.map(r=>
        `- ${JSON.stringify(r.sku)}: tồn=${value(r.quantity)}, sổ kho=${value(r.booked)}, giữ=${value(r.reserved)}, đơn mở=${value(r.held)} [${[r.stock_error?'stock':'',r.holds_error?'holds':''].filter(Boolean).join(',')}]`).join('\n');
    }
    throw new Error(message);
  }
}

// Compare all business rows, including historical prices, quantities and identifiers.
// The only normalized fields are those introduced by this particular upgrade.
export async function snapshot(db: Client, tables: string[], legacy: boolean, exact = false, excludeIds: Record<string,string[]> = {}) {
  const digests: Record<string, string> = {};
  for (const table of tables) {
    if (!exact && (table === 'Staff' || table === 'PrepaidPlan')) continue; // checked separately
    let row = 'to_jsonb(t)';
    if (!exact && table === 'GroupOrder') row = `jsonb_build_object('memberAllocationSnapshot',null) || to_jsonb(t)`;
    if (!exact && table === 'Promotion') row = "jsonb_build_object('dailyAccountGroup',null,'accountLimit',0) || to_jsonb(t)";
    if (!exact && table === 'PartnerVoucher') row = "jsonb_build_object('accountLimit',0) || to_jsonb(t)";
    if (!exact && table === 'PrepaidCard') row = "jsonb_build_object('fullPriceOnly',false) || to_jsonb(t)";
    if (!exact && table === 'StorefrontSettings') row = "jsonb_build_object('giftConcept','break-club') || to_jsonb(t)";
    if (!exact && table === 'Order') row = `jsonb_build_object('prepaidAmount',0,'promotionDailyAccountGroup',null) || to_jsonb(t)`;
    if (legacy && table === 'PrepaidPurchase') row += " - ARRAY['recipientId','expiresAt']";
    if (legacy && table === 'PrepaidCard') row = "("+row+") - ARRAY['linkIssuedAt','revision','suspended','reversed']";
    // Table names come only from the checked-in schema contract.
    const excluded = !exact ? excludeIds[table] : undefined;
    const where = excluded?.length ? ' WHERE NOT (id = ANY($1::text[]))' : '';
    const {
      rows: [r],
    } = await db.query(`SELECT count(*) AS n,
       encode(sha256(coalesce(string_agg(h,''::bytea ORDER BY h),''::bytea)),'hex') AS digest
       FROM (SELECT sha256(convert_to((${row})::text,'UTF8')) h FROM public."${table}" t${where}) q`, excluded?.length ? [excluded] : []);
    digests[table] = r.n + ':' + r.digest;
  }
  return digests;
}
