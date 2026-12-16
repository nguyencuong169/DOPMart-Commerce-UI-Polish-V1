-- Disposable demo DB only.
-- Seed historical delivered orders (not reservations against today's opening stock).
-- Sales of 6,5,... physical units give a non-tied ranking and valid cost snapshots.
WITH candidates AS (
 SELECT p.id AS sku,p.name,p."costPrice",p."costKnown",u.id AS unit_id,
   COALESCE(u.name,p.unit) AS unit_name, COALESCE(u.price,p.price) AS price,
   row_number() OVER(ORDER BY p."isFeatured" DESC,p.id)::int AS n
 FROM "Product" p JOIN "Inventory" i ON i."productId"=p.id
 LEFT JOIN LATERAL (SELECT id,name,price,"oldPrice",multiplier FROM "ProductUnit" u
  WHERE u."productId"=p.id ORDER BY multiplier,"isDefault" DESC,"sortOrder",id LIMIT 1) u ON true
 WHERE p.active AND p.category<>'combo' AND NOT p."isNew" AND i.quantity>=COALESCE(u.multiplier,1)
  AND COALESCE(u.multiplier,1)=1 AND COALESCE(u.price,p.price)>0
  AND NOT COALESCE((CASE WHEN u.id IS NULL THEN p."oldPrice" ELSE u."oldPrice" END)>COALESCE(u.price,p.price),false)
), lines AS (
 SELECT *, 7-n AS qty,'demo-order-'||n AS order_id FROM candidates WHERE n<=6
), placed AS (
 INSERT INTO "Order" (id,"customerId",status,recipient,address,phone,subtotal,total,"createdAt","completedAt")
 SELECT order_id,'seed-customer-'||(1+(n-1)%3),'completed','Khách kiểm thử','Văn phòng DOP Mart (demo)',
  '0900000000',price*qty,price*qty,CURRENT_TIMESTAMP-INTERVAL '2 hours',CURRENT_TIMESTAMP-INTERVAL '1 hour'
 FROM lines RETURNING id
)
INSERT INTO "OrderItem" (id,"orderId","productId","productNameAtSale",quantity,"unitPrice","unitCostAtSale","unitName","unitMultiplier","unitId")
SELECT 'line-'||l.order_id,l.order_id,l.sku,l.name,l.qty,l.price,CASE WHEN l."costKnown" THEN l."costPrice" END,l.unit_name,1,l.unit_id
FROM lines l JOIN placed o ON o.id=l.order_id;
