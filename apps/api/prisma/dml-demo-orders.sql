-- New disposable DB only. Inventory, movements and order snapshots use the
-- same physical quantities (sale quantity × unit multiplier).
-- An imported catalog has opening balances but intentionally no ledger.
INSERT INTO "StockMovement" ("id","productId","delta","reason","createdAt")
SELECT 'sm-demo-import-'||i."productId",i."productId",i.quantity,'OPENING_DEMO_CATALOG',
 CURRENT_TIMESTAMP-INTERVAL '8 days'
FROM "Inventory" i WHERE i.quantity>0
 AND NOT EXISTS (SELECT 1 FROM "StockMovement" m WHERE m."productId"=i."productId");

CREATE TEMP TABLE demo_order_headers (
 id text PRIMARY KEY, status text NOT NULL, customer_no int NOT NULL,
 days_ago int NOT NULL, voucher text, combo_id text, combo_qty int
) ON COMMIT DROP;
CREATE TEMP TABLE demo_order_lines (
 id text PRIMARY KEY, order_id text NOT NULL, sku text NOT NULL, name text NOT NULL,
 qty int NOT NULL, unit_price int NOT NULL, cost int, unit_name text, multiplier int NOT NULL,
 unit_id text, combo_id text
) ON COMMIT DROP;

WITH candidates AS (
 SELECT p.id,p.name,p."costPrice",p."costKnown",u.id AS unit_id,u.name AS unit_name,u.price,
   i.quantity-i."reservedQuantity" AS stock,
   row_number() OVER(ORDER BY p."isFeatured" DESC,p.id)::int AS n
 FROM "Product" p JOIN "Inventory" i ON i."productId"=p.id
 JOIN LATERAL (SELECT id,name,price,"oldPrice",multiplier FROM "ProductUnit" u
  WHERE u."productId"=p.id ORDER BY multiplier,"isDefault" DESC,"sortOrder",id LIMIT 1) u ON true
 WHERE p.active AND p.category<>'combo' AND NOT p."isNew" AND i.quantity-i."reservedQuantity">0
  AND u.multiplier=1 AND u.price>0 AND COALESCE(u."oldPrice",0)<=u.price
), header AS (
 INSERT INTO demo_order_headers (id,status,customer_no,days_ago)
 SELECT 'demo-order-'||n,'completed',1+(n-1)%3,1+(n-1)%5 FROM candidates WHERE n<=6
 RETURNING id
)
INSERT INTO demo_order_lines
SELECT 'line-'||o.id,o.id,c.id,c.name,LEAST(c.stock,16-c.n*2),c.price,
 CASE WHEN c."costKnown" THEN c."costPrice" END,c.unit_name,1,c.unit_id,NULL
FROM candidates c JOIN header o ON o.id='demo-order-'||c.n;

-- Exercise all non-final statuses and pack reservations without reducing
-- physical stock. The cancelled order must not hold stock.
WITH picked AS (
 SELECT p.id,p.name,p."costPrice",p."costKnown",u.id AS unit_id,u.name AS unit_name,u.price,u.multiplier
 FROM "Product" p JOIN "Inventory" i ON i."productId"=p.id
 JOIN "ProductUnit" u ON u."productId"=p.id AND u."isDefault"
 WHERE p.active AND p.category<>'combo' AND i.quantity-i."reservedQuantity">=u.multiplier*6
 ORDER BY (u.multiplier>1) DESC,i.quantity DESC,p.id LIMIT 1
), header AS (
 INSERT INTO demo_order_headers(id,status,customer_no,days_ago)
 SELECT 'demo-order-'||x.status,x.status,x.customer_no,0
 FROM (VALUES ('pending',1),('confirmed',2),('shipping',3),('cancelled',1)) x(status,customer_no)
 WHERE EXISTS (SELECT 1 FROM picked)
 RETURNING id
)
INSERT INTO demo_order_lines
SELECT 'line-'||h.id,h.id,p.id,p.name,1,p.price,
 CASE WHEN p."costKnown" THEN p."costPrice"*p.multiplier END,p.unit_name,p.multiplier,p.unit_id,NULL
FROM header h CROSS JOIN picked p;

-- One fulfilled limited combo, including a default multi-pack. Use current
-- component prices as weights, and split a line only for whole-VND rounding.
WITH picked AS (
 SELECT c.id,c."comboPrice"
 FROM "Combo" c WHERE c.id='combo-demo-healthy-sl' AND c."isActive" AND c.status='active'
  AND c."quantityLimit">=2 AND EXISTS (SELECT 1 FROM "Promotion" WHERE code='DEMOHETLUOT')
), header AS (
 INSERT INTO demo_order_headers VALUES
 ('demo-order-combo','completed',2,0,'DEMOHETLUOT',(SELECT id FROM picked),2)
 RETURNING *
), components AS (
 SELECT h.id AS order_id,c.id AS combo_id,c."comboPrice"*h.combo_qty AS total,
  p.id AS sku,p.name,p."costPrice",p."costKnown",u.id AS unit_id,u.name AS unit_name,u.multiplier,
  ci.qty*h.combo_qty AS qty,u.price::bigint*ci.qty AS weight
 FROM header h JOIN picked c ON c.id=h.combo_id JOIN "ComboItem" ci ON ci."comboId"=c.id
 JOIN "Product" p ON p.id=ci."productId"
 JOIN "ProductUnit" u ON u."productId"=p.id AND u."isDefault"
), portions AS (
 SELECT *,row_number() OVER(ORDER BY sku DESC) AS reverse_position,
  sum(weight) OVER() AS weight_total FROM components
), allocated AS (
 SELECT *,total*weight/weight_total AS part FROM portions
), final AS (
 SELECT *,CASE WHEN reverse_position=1 THEN total-COALESCE(sum(part) FILTER (WHERE reverse_position<>1) OVER(),0) ELSE part END AS amount
 FROM allocated
)
INSERT INTO demo_order_lines
SELECT 'line-'||order_id||'-'||sku||'-'||tier,order_id,sku,name,units,
 (amount/qty+tier)::int,CASE WHEN "costKnown" THEN "costPrice"*multiplier END,unit_name,multiplier,unit_id,combo_id
FROM final CROSS JOIN LATERAL (VALUES (0,qty-(amount%qty)::int),(1,(amount%qty)::int)) AS split(tier,units)
WHERE units>0;
DELETE FROM demo_order_headers h WHERE NOT EXISTS (SELECT 1 FROM demo_order_lines l WHERE l.order_id=h.id);

-- Fail the entire demo initialization if even one order overdraws stock.
DO $$
BEGIN
 IF EXISTS (
  SELECT 1 FROM demo_order_lines l JOIN demo_order_headers h ON h.id=l.order_id
  LEFT JOIN "Inventory" i ON i."productId"=l.sku
  WHERE h.status<>'cancelled' GROUP BY l.sku,i.quantity,i."reservedQuantity"
  HAVING sum(l.qty::bigint*l.multiplier)>COALESCE(i.quantity-i."reservedQuantity",0)
 ) THEN RAISE EXCEPTION 'Demo orders exceed available stock'; END IF;
END $$;

WITH totals AS (
 SELECT order_id,sum(qty::bigint*unit_price)::int AS subtotal FROM demo_order_lines GROUP BY order_id
), discounted AS (
 SELECT h.*,t.subtotal,p.code,p.kind,p.value,
 CASE WHEN p.kind='fixed' AND t.subtotal>=p.minimum THEN LEAST(t.subtotal,p.value) ELSE 0 END AS discount
 FROM demo_order_headers h JOIN totals t ON t.order_id=h.id LEFT JOIN "Promotion" p ON p.code=h.voucher
)
INSERT INTO "Order"(id,"customerId",status,recipient,address,phone,subtotal,total,"createdAt","completedAt",
 discount,"promotionCode","promotionKind","promotionValue","merchandiseDiscount")
SELECT id,'seed-customer-'||customer_no,status,'Khách kiểm thử','Văn phòng DOP Mart (demo)','0900000000',
 subtotal,subtotal-discount,CURRENT_TIMESTAMP-make_interval(days=>days_ago,hours=>2),
 CASE WHEN status='completed' THEN CURRENT_TIMESTAMP-make_interval(days=>days_ago,hours=>1) END,
 discount,CASE WHEN discount>0 THEN code END,CASE WHEN discount>0 THEN kind END,
 CASE WHEN discount>0 THEN value END,discount
FROM discounted;

INSERT INTO "OrderItem"(id,"orderId","productId","productNameAtSale",quantity,"unitPrice","unitCostAtSale","unitName","unitMultiplier","unitId","sourceComboId")
SELECT id,order_id,sku,name,qty,unit_price,cost,unit_name,multiplier,unit_id,combo_id FROM demo_order_lines;
INSERT INTO "OrderCombo" ("orderId","comboId",name,quantity,"unitPrice")
SELECT h.id,c.id,c.name,h.combo_qty,c."comboPrice" FROM demo_order_headers h JOIN "Combo" c ON c.id=h.combo_id;
UPDATE "Combo" c SET "quantitySold"=c."quantitySold"+h.combo_qty
FROM demo_order_headers h WHERE c.id=h.combo_id AND h.status<>'cancelled';

WITH physical AS (
 SELECT l.sku,
  sum(l.qty*l.multiplier) FILTER(WHERE h.status='completed') AS sold,
  sum(l.qty*l.multiplier) FILTER(WHERE h.status IN ('pending','confirmed','shipping')) AS reserved
 FROM demo_order_lines l JOIN demo_order_headers h ON h.id=l.order_id GROUP BY l.sku
)
UPDATE "Inventory" i SET quantity=i.quantity-COALESCE(p.sold,0),
 "reservedQuantity"=i."reservedQuantity"+COALESCE(p.reserved,0),"updatedAt"=NOW()
FROM physical p WHERE p.sku=i."productId";

INSERT INTO "StockMovement"(id,"productId",delta,reason,"staffId","createdAt")
SELECT 'sm-'||o.id||'-'||l.sku,l.sku,-sum(l.qty*l.multiplier),'ORDER_DELIVERED:'||o.id,'seed-staff-1',o."completedAt"
FROM demo_order_lines l JOIN "Order" o ON o.id=l.order_id
WHERE o.status='completed' GROUP BY o.id,l.sku,o."completedAt";
