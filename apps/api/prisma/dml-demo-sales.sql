-- Test DB only: separated shelves. Never run this after connecting to the store DB.
-- A sale price is the comparison on the smallest unit (same convention as V43).
-- Give the fallback catalog sale prices with no overlap with the New flag.
WITH pick AS (
 SELECT p.id FROM "Product" p JOIN "Inventory" i ON i."productId"=p.id
 WHERE p.active AND p.category <> 'combo' AND NOT p."isNew" AND NOT p."isFeatured"
   AND i.quantity>0 AND p.id IN ('sku-12880','sku-26122','sku-29031','sku-09943','sku-20219','sku-80022')
   AND (p."oldPrice" IS NULL OR p."oldPrice"<=p.price)
   AND EXISTS (SELECT 1 FROM "ProductUnit" u WHERE u."productId"=p.id AND u.multiplier=1 AND u."isDefault")
   AND NOT EXISTS (SELECT 1 FROM "ProductUnit" u WHERE u."productId"=p.id AND u.multiplier>1)
)
UPDATE "Product" p SET "oldPrice"=p.price, price=round(p.price*0.9)::int
FROM pick WHERE p.id=pick.id;

UPDATE "ProductUnit" u SET "oldPrice"=p."oldPrice", price=p.price
FROM "Product" p WHERE p.id=u."productId" AND u."isDefault" AND u.multiplier=1
 AND p.id IN ('sku-12880','sku-26122','sku-29031','sku-09943','sku-20219','sku-80022')
 AND p."oldPrice">p.price AND u."oldPrice" IS NULL
 AND NOT EXISTS (SELECT 1 FROM "ProductUnit" larger WHERE larger."productId"=p.id AND larger.multiplier>1);
