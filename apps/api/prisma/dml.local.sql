-- Six-month experience dataset. Only db:setup -- --experience executes this
-- after shared ddl.sql and the canonical pilot/local catalog imports.
-- A transaction-local opt-in + disposable database marker are both required.
DO $guard$
BEGIN
 IF current_setting('dopmart.experience_seed',true) IS DISTINCT FROM 'v1'
 OR NOT (current_database() = 'dopmart-local' OR current_database() ~ '^dopmart_(test|demo|qa)_experience$')
 OR obj_description(to_regnamespace('public'),'pg_namespace') IS DISTINCT FROM 'DOP Mart disposable experience database v1'
 OR EXISTS (SELECT FROM "Order") OR EXISTS (SELECT FROM "PartnerStore")
 THEN RAISE EXCEPTION 'Experience DML requires a fresh isolated local/test experience database'; END IF;
END $guard$;

-- Real production SKUs and previously approved local snack SKUs are imported before
-- this SQL. Dates are simulated; production source prices, units, images stay intact.
WITH ranked AS (
 SELECT id, row_number() OVER (ORDER BY ("oldPrice" IS NOT NULL AND "oldPrice">price),id) AS n
 FROM "Product"
)
UPDATE "Product" p SET "createdAt"=now()-make_interval(days=>CASE WHEN r.n<=6 THEN r.n::int ELSE 180-((r.n*3)%45)::int END)
FROM ranked r WHERE p.id=r.id;

UPDATE "Customer" SET name=CASE id WHEN 'seed-customer-1' THEN 'Nguyễn Minh Anh' WHEN 'seed-customer-2' THEN 'Trần Quốc Huy' ELSE 'Lê Thảo Linh' END
WHERE id IN ('seed-customer-1','seed-customer-2','seed-customer-3');
INSERT INTO "Customer"(id,name,email) SELECT
 'exp-customer-'||n,
 (ARRAY['Nguyễn','Trần','Lê','Phạm'])[1+((n-1)/12)]||' '||
 (ARRAY['Hoàng Minh','Mai Lan','Thu Hà','Đức Quân','Thanh Thảo','Khánh Phương','Hải Long','Ngọc Mai','Anh Tuấn','Bảo Linh','Quang Huy','Bích Ngọc'])[1+(n-1)%12],
 'colleague'||n||'@experience.example'
FROM generate_series(1,48) n;

INSERT INTO "PartnerStore"(id,name,tagline,description,"ownerName","contactInfo","ownerCustomerId","operationsContact","themeTone",status,"dailyHours","sortOrder","createdAt","updatedAt") VALUES
 ('exp-que-bac','Góc bếp miền Bắc','Quà quê từ chợ làng','Nguyên liệu và món ăn truyền thống Hà Nội, Hà Giang, Nam Định. Gom đơn giao tại văn phòng.','Đồng nghiệp Minh','Pantry tầng 3','seed-customer-3','Nhắn tin nội bộ','green','ACTIVE',NULL,1,now()-interval '170 days',now()),
 ('exp-que-trung','Bếp nhà miền Trung','Đậm đà vị quê','Đặc sản Huế, Quảng Nam, Đà Nẵng dùng cho bữa cơm gia đình.','Đồng nghiệp Lan','Pantry tầng 4','exp-customer-2','Nhắn tin nội bộ','orange','ACTIVE',NULL,2,now()-interval '145 days',now()),
 ('exp-tay-nguyen','Nông sản cao nguyên','Từ vườn đến bàn làm việc','Nông sản, gia vị và nguyên liệu chế biến từ Tây Nguyên.','Đồng nghiệp Hà','Pantry tầng 5','exp-customer-3','Nhắn tin nội bộ','navy','ACTIVE',NULL,3,now()-interval '120 days',now()),
 ('exp-mien-tay','Mùa trái cây miền Tây','Vị ngọt phù sa','Trái cây theo mùa, nguyên liệu nấu chè và đặc sản đồng bằng sông Cửu Long.','Đồng nghiệp Quân','Pantry tầng 2','exp-customer-4','Nhắn tin nội bộ','green','ACTIVE',NULL,4,now()-interval '95 days',now());
UPDATE "PartnerStore" s SET "ownerName"=c.name FROM "Customer" c WHERE c.id=s."ownerCustomerId";
CREATE TEMP TABLE exp_partner_skus(n int PRIMARY KEY,store_id text,name text,unit text,origin text,price int,cost int,life text) ON COMMIT DROP;
INSERT INTO exp_partner_skus VALUES
 (1,'exp-que-bac','Măng khô Hà Giang','Túi 250g','Hà Giang',95000,73000,'6 tháng'),
 (2,'exp-que-bac','Mắm tép chưng thịt','Hũ 200g','Hà Nội',65000,48000,'30 ngày'),
 (3,'exp-que-bac','Miến dong Bắc Kạn','Bó 500g','Bắc Kạn',55000,40000,'6 tháng'),
 (4,'exp-que-bac','Nấm hương khô','Túi 100g','Lào Cai',85000,63000,'6 tháng'),
 (5,'exp-que-bac','Hành củ muối','Hũ 350g','Nam Định',42000,31000,'30 ngày'),
 (6,'exp-que-trung','Nước mắm Nam Ô','Chai 500ml','Đà Nẵng',89000,67000,'12 tháng'),
 (7,'exp-que-trung','Chả lụa Huế','Đòn 500g','Huế',115000,88000,'7 ngày'),
 (8,'exp-que-trung','Chả bò Đà Nẵng','Đòn 500g','Đà Nẵng',155000,120000,'7 ngày'),
 (9,'exp-que-trung','Bánh tráng mè cuốn','Xấp 400g','Quảng Nam',45000,33000,'3 tháng'),
 (10,'exp-que-trung','Sa tế sả ớt','Hũ 180g','Huế',49000,36000,'3 tháng'),
 (11,'exp-tay-nguyen','Gạo lứt đỏ','Túi 1kg','Đắk Lắk',59000,45000,'6 tháng'),
 (12,'exp-tay-nguyen','Tiêu đen nguyên hạt','Túi 200g','Đắk Nông',95000,72000,'12 tháng'),
 (13,'exp-tay-nguyen','Mật ong hoa rừng','Hũ 500g','Gia Lai',165000,126000,'12 tháng'),
 (14,'exp-tay-nguyen','Cà phê rang nguyên hạt','Túi 250g','Buôn Ma Thuột',115000,85000,'6 tháng'),
 (15,'exp-tay-nguyen','Dầu dừa nguyên chất','Chai 250ml','Lâm Đồng',89000,65000,'12 tháng'),
 (16,'exp-mien-tay','Bưởi da xanh','Trái 1kg','Bến Tre',65000,50000,'10 ngày'),
 (17,'exp-mien-tay','Hạt sen khô','Túi 250g','Đồng Tháp',89000,68000,'6 tháng'),
 (18,'exp-mien-tay','Xoài cát Hòa Lộc','Túi 1kg','Tiền Giang',95000,74000,'7 ngày'),
 (19,'exp-mien-tay','Táo đỏ sấy nấu chè','Túi 250g','Cần Thơ',55000,41000,'6 tháng'),
 (20,'exp-mien-tay','Đường thốt nốt','Gói 500g','An Giang',49000,36000,'12 tháng');
INSERT INTO "Product"(id,name,unit,"baseUnit",brand,origin,"shelfLife",calories,sugar,sodium,protein,category,badge,"desc",price,"costPrice","costKnown",target,"imagePath","partnerStoreId","createdAt")
SELECT 'exp-que-'||n,e.name,unit,unit,'Đặc sản quê (mô phỏng)',origin,life,'','','','','dry','',
 e.name||' · '||origin||'. Sản phẩm minh họa dành cho bộ dữ liệu trải nghiệm.',price,cost,true,5,
 'uploads/products/exp-que-'||n||'/packshot.webp',store_id,s."createdAt"+interval '1 day'
FROM exp_partner_skus e JOIN "PartnerStore" s ON s.id=e.store_id;
INSERT INTO "ProductUnit"(id,"productId",name,multiplier,price,"imagePath","isDefault")
SELECT 'unit-'||id||'-single',id,unit,1,price,"imagePath",true FROM "Product" WHERE id LIKE 'exp-que-%';
INSERT INTO "Inventory"("productId",quantity,"reservedQuantity","updatedAt")
SELECT id,0,0,now() FROM "Product" ON CONFLICT DO NOTHING;

-- Store vouchers (including same-code distinct issuer, used, expired, upcoming,
-- paused and unrestricted varieties). Each store owns its voucher and product set.
INSERT INTO "PartnerVoucher"(id,"partnerStoreId",code,kind,value,minimum,"quantityLimit","accountLimit",active,"startsAt","endsAt")
SELECT s.id||'-v'||v.n,s.id,v.code,v.kind,v.value,v.minimum,v.quota,v.cap,v.active,
 now()+make_interval(days=>v.start_day),now()+make_interval(days=>v.end_day)
FROM "PartnerStore" s CROSS JOIN (VALUES
 (1,'QUE10K','fixed',10000,90000,100,1,true,-30,30),
 (2,'QUENHA5','percent',5,60000,0,0,true,-50,45),
 (3,'QUECU','fixed',5000,50000,30,1,true,-90,-15),
 (4,'QUEMOI','percent',8,100000,30,1,true,5,25),
 (5,'QUETAMNGHI','fixed',7000,70000,20,1,false,-10,20),
 (6,'QUEHET','fixed',3000,30000,1,1,true,-30,10)
) v(n,code,kind,value,minimum,quota,cap,active,start_day,end_day);

INSERT INTO "Promotion"(id,code,kind,value,minimum,"quantityLimit","accountLimit",active,"startsAt","endsAt")
SELECT 'exp-promo-'||n,code,kind,value,minimum,quota,cap,active,now()+make_interval(days=>a),now()+make_interval(days=>b)
FROM (VALUES
 (1,'DOPXECHIEU','fixed',3000,30000,200,1,true,-30,30),
 (2,'DOP5OFF','percent',5,20000,0,0,true,-180,30),
 (3,'DOPCU10','fixed',10000,60000,60,1,true,-100,-20),
 (4,'DOPSAPTOI','percent',7,30000,40,1,true,5,25),
 (5,'DOPTAMNGHI','fixed',4000,40000,30,1,false,-10,10),
 (6,'DOPHETLUOT','fixed',1000,10000,1,1,true,-30,10),
 (7,'DOPSAPHETHAN','fixed',2000,25000,50,1,true,-5,0)
) p(n,code,kind,value,minimum,quota,cap,active,a,b);
UPDATE "Promotion" SET "endsAt"=now()+interval '8 hours' WHERE code='DOPSAPHETHAN';

-- 2-, 3-, 4-item combos with real catalog units. Price is derived from each
-- component's default unit and floor 3% discount; no fake combo stock.
CREATE TEMP TABLE exp_combo_parts(n int,sku text,qty int) ON COMMIT DROP;
INSERT INTO exp_combo_parts VALUES
 (1,'sku-04990',1),(1,'sku-75708',1),
 (2,'sku-07617',1),(2,'sku-22331',1),(2,'sku-26191',1),
 (3,'sku-00058',1),(3,'sku-09943',1),(3,'sku-03188',1),(3,'sku-22348',1),
 (4,'sku-13828',1),(4,'sku-20219',1),
 (5,'sku-00341',1),(5,'sku-80022',1),(5,'sku-23291',1),
 (6,'sku-07617',1),(6,'sku-03188',1),
 (7,'sku-04990',1),(7,'sku-22348',1),
 (8,'sku-75708',1),(8,'sku-26191',1),
 (9,'sku-04990',1),(9,'sku-23291',1),(9,'sku-51138',1);
INSERT INTO "Combo"(id,code,name,"desc",status,"isActive","quantityLimit","comboPrice","discountPct","startDate","endDate","createdAt")
SELECT 'exp-combo-'||n,'EXPCOMBO'||n,
 (ARRAY['Nạp năng lượng','Giờ giải lao','Chia sẻ cùng team','Bữa xế nhẹ','Góc pantry','Cuối tuần vui','Hẹn ngày mai','Tạm hết món','Nghỉ giữa giờ'])[n],
 'Combo mô phỏng từ các sản phẩm DOP Mart',CASE WHEN n=8 THEN 'paused' ELSE 'active' END,n<>8,
 CASE WHEN n=6 THEN 1 ELSE 0 END, floor(sum(u.price*c.qty)*0.97)::int,0,
 now()+make_interval(days=>CASE WHEN n=7 THEN 4 ELSE -120 END),
 now()+make_interval(days=>CASE WHEN n=5 THEN -3 ELSE 30 END),now()-interval '120 days'
FROM exp_combo_parts c JOIN "ProductUnit" u ON u."productId"=c.sku AND u."isDefault" GROUP BY n;
INSERT INTO "ComboItem"(id,"comboId","productId",qty)
SELECT 'exp-combo-item-'||n||'-'||sku,'exp-combo-'||n,sku,qty FROM exp_combo_parts;

-- Order headers: weekday office rhythm, quieter weekends, 180 days. Deterministic
-- selection avoids random test drift. No order exists before its SKU/store.
CREATE TEMP TABLE exp_orders(id text PRIMARY KEY,n int,customer text,status text,placed timestamp,kind text) ON COMMIT DROP;
WITH days AS (SELECT n, (now()-make_interval(days=>n))::date AS d FROM generate_series(0,179)n),
 schedule AS (SELECT n,d,k FROM days CROSS JOIN LATERAL generate_series(1,CASE WHEN extract(isodow FROM d)<6 THEN 6+(n%4) ELSE 1+(n%2) END)k),
 seq AS (SELECT *,row_number() OVER(ORDER BY n DESC,k)::int AS ix FROM schedule)
INSERT INTO exp_orders SELECT 'exp-order-'||ix,ix,
 CASE WHEN ix%8=0 THEN 'seed-customer-1' WHEN ix%11=0 THEN 'seed-customer-2' WHEN ix%17=0 THEN 'seed-customer-3' ELSE 'exp-customer-'||(1+(ix*7)%48) END,
 CASE WHEN n=0 AND k=1 THEN 'pending' WHEN n=0 AND k=2 THEN 'confirmed' WHEN n=0 AND k=3 THEN 'shipping'
 WHEN ix%23=0 THEN 'cancelled' ELSE 'completed' END,
 least(d::timestamp+make_interval(hours=>2+(k%8),mins=>(ix*13)%60),now()::timestamp-interval '2 hours'),
 CASE WHEN ix%5=0 AND n<85 THEN 'seller' WHEN ix%7=0 AND n<80 THEN 'mixed' ELSE 'dop' END
FROM seq;
CREATE TEMP TABLE exp_lines(id text PRIMARY KEY,order_id text,sku text,unit_id text,unit_name text,mult int,qty int,price int,cost int,combo text) ON COMMIT DROP;
INSERT INTO exp_lines
SELECT o.id||'-line-'||k,o.id,p.id,u.id,u.name,u.multiplier,1+((o.n+k)%3=0)::int,u.price,p."costPrice"*u.multiplier,NULL
FROM exp_orders o CROSS JOIN generate_series(1,2) k
CROSS JOIN LATERAL (
 SELECT p.* FROM "Product" p WHERE p.active AND p."createdAt"<o.placed AND
 (CASE WHEN o.kind='seller' OR (o.kind='mixed' AND k=2) THEN p."partnerStoreId" IS NOT NULL ELSE p."partnerStoreId" IS NULL END)
 ORDER BY md5(p.id||o.id||k::text) LIMIT 1
) p
CROSS JOIN LATERAL (
 SELECT * FROM "ProductUnit" u WHERE u."productId"=p.id ORDER BY
 CASE WHEN o.n%13=0 AND u.multiplier>1 THEN 0 WHEN u."isDefault" THEN 1 ELSE 2 END,u.id LIMIT 1
)u;
DELETE FROM exp_orders o WHERE NOT EXISTS(SELECT FROM exp_lines l WHERE l.order_id=o.id);
-- A handful of actual fulfilled combo orders. Allocate snapshot price to lines
-- by component weights with deterministic remainder, not by changing retail price.
CREATE TEMP TABLE exp_combo_orders AS
SELECT o.id,c.id AS combo_id,c."comboPrice",c.name,1 AS qty
FROM exp_orders o JOIN "Combo" c ON c.id='exp-combo-'|| (1+o.n%4)
WHERE o.n%29=0 AND o.kind='dop' AND o.status='completed' AND o.placed>c."startDate"
 AND NOT EXISTS(SELECT FROM "ComboItem" ci JOIN "Product" p ON p.id=ci."productId" WHERE ci."comboId"=c.id AND p."createdAt">o.placed);
INSERT INTO exp_combo_orders
SELECT o.id,c.id,c."comboPrice",c.name,1 FROM exp_orders o CROSS JOIN "Combo" c
WHERE c.id='exp-combo-6' AND o.kind='dop' AND o.status='completed'
AND o.placed>now()-interval '2 days' AND NOT EXISTS(SELECT FROM exp_combo_orders x WHERE x.id=o.id)
ORDER BY o.placed DESC LIMIT 1;
DELETE FROM exp_lines l USING exp_combo_orders o WHERE l.order_id=o.id;
WITH weighted AS (
 SELECT o.id,o.combo_id,o."comboPrice",p.id AS sku,u.id AS unit_id,u.name,u.multiplier,ci.qty,p."costPrice"*u.multiplier AS cost,
 u.price*ci.qty AS weight
 FROM exp_combo_orders o JOIN "ComboItem" ci ON ci."comboId"=o.combo_id JOIN "Product" p ON p.id=ci."productId"
 JOIN "ProductUnit" u ON u."productId"=p.id AND u."isDefault"
), allocated AS (
 SELECT *,floor("comboPrice"*weight::numeric/sum(weight) OVER(PARTITION BY id))::int AS part,
 row_number() OVER(PARTITION BY id ORDER BY sku) AS rn FROM weighted
), final AS (
 SELECT *,part+CASE WHEN rn=1 THEN "comboPrice"-sum(part) OVER(PARTITION BY id) ELSE 0 END AS amount FROM allocated
)
INSERT INTO exp_lines
SELECT id||'-combo-'||sku,id,sku,unit_id,name,multiplier,qty,amount/qty,cost,combo_id FROM final;
-- Seller splits are authoritative (including DOP). Apply eligible DOP/partner
-- discount only to their own full-price standalone lines and enforce quota.
CREATE TEMP TABLE exp_parts AS
SELECT l.order_id,COALESCE(p."partnerStoreId",'DOP') AS seller,
 sum(l.qty*l.price)::int AS subtotal, bool_and(l.combo IS NULL AND COALESCE(u."oldPrice",0)<=u.price) AS eligible
FROM exp_lines l JOIN "Product" p ON p.id=l.sku JOIN "ProductUnit" u ON u.id=l.unit_id
GROUP BY l.order_id,COALESCE(p."partnerStoreId",'DOP');
ALTER TABLE exp_parts ADD COLUMN discount int NOT NULL DEFAULT 0, ADD COLUMN code text;
UPDATE exp_parts p SET discount=floor(subtotal*0.05)::int,code='DOP5OFF' FROM exp_orders o
WHERE o.id=p.order_id AND p.seller='DOP' AND p.eligible AND subtotal>=20000 AND o.n%9=0 AND o.status='completed';
UPDATE exp_parts p SET discount=floor(subtotal*0.05)::int,code='QUENHA5' FROM exp_orders o
WHERE o.id=p.order_id AND p.seller<>'DOP' AND p.eligible AND subtotal>=60000 AND o.n%3=0
AND o.status='completed' AND o.placed>=now()-interval '50 days';
-- One fixed voucher redeemed by the primary login; this appears in its Used tab.
WITH picked AS (
 SELECT p.order_id FROM exp_parts p JOIN exp_orders o ON o.id=p.order_id
 WHERE o.customer='seed-customer-1' AND o.status='completed' AND p.seller='DOP'
 AND p.eligible AND p.subtotal>=30000 AND o.placed>now()-interval '30 days'
 ORDER BY o.placed DESC LIMIT 1
)
UPDATE exp_parts p SET discount=3000,code='DOPXECHIEU' FROM picked x WHERE p.order_id=x.order_id AND p.seller='DOP';
-- Exhaust the one-use fixtures with real orders, one each issuer.
WITH picked AS (SELECT p.order_id,p.seller,row_number() OVER(PARTITION BY p.seller ORDER BY o.placed DESC,p.order_id) rn FROM exp_parts p JOIN exp_orders o ON o.id=p.order_id WHERE p.eligible AND p.code IS DISTINCT FROM 'DOPXECHIEU' AND p.subtotal>=CASE WHEN p.seller='DOP' THEN 10000 ELSE 30000 END AND o.status='completed' AND o.placed>now()-interval '30 days')
UPDATE exp_parts p SET discount=CASE WHEN p.seller='DOP' THEN 1000 ELSE 3000 END,code=CASE WHEN p.seller='DOP' THEN 'DOPHETLUOT' ELSE 'QUEHET' END
FROM picked t WHERE t.rn=1 AND (p.order_id,p.seller)=(t.order_id,t.seller);
WITH totals AS (SELECT order_id,sum(subtotal)::int subtotal,sum(discount)::int discount,max(code) FILTER(WHERE seller='DOP') AS dop_code FROM exp_parts GROUP BY order_id)
INSERT INTO "Order"(id,"customerId",status,recipient,address,phone,payment,subtotal,discount,"merchandiseDiscount","promotionCode","promotionKind","promotionValue",total,"createdAt","completedAt","sourceChannel")
SELECT o.id,o.customer,o.status,c.name,'Văn phòng · dữ liệu mô phỏng','0900000000','cod',t.subtotal,t.discount,t.discount,t.dop_code,p.kind,p.value,t.subtotal-t.discount,o.placed,
 CASE WHEN o.status='completed' THEN o.placed+interval '1 hour' END,CASE WHEN o.n%8=0 THEN NULL ELSE 'dop_app' END
FROM exp_orders o JOIN totals t ON t.order_id=o.id JOIN "Customer" c ON c.id=o.customer LEFT JOIN "Promotion" p ON p.code=t.dop_code;
INSERT INTO "SellerOrder"(id,"orderId","sellerKey","partnerStoreId","sellerName","managedBySeller",status,subtotal,discount,total,"voucherCode","createdAt","completedAt")
SELECT p.order_id||'-seller-'||p.seller,p.order_id,CASE WHEN p.seller='DOP' THEN 'DOP' ELSE 'STORE:'||p.seller END,
 s.id,coalesce(s.name,'DOP Mart'),s.id IS NOT NULL,o.status,p.subtotal,p.discount,p.subtotal-p.discount,p.code,o."createdAt",o."completedAt"
FROM exp_parts p JOIN "Order" o ON o.id=p.order_id LEFT JOIN "PartnerStore" s ON s.id=p.seller;
INSERT INTO "OrderItem"(id,"orderId","productId","productNameAtSale",quantity,"unitPrice","unitCostAtSale","unitName","unitMultiplier","unitId","sourceComboId","sellerOrderId")
SELECT l.id,l.order_id,l.sku,p.name,l.qty,l.price,l.cost,l.unit_name,l.mult,l.unit_id,l.combo,l.order_id||'-seller-'||coalesce(p."partnerStoreId",'DOP')
FROM exp_lines l JOIN "Product" p ON p.id=l.sku;
INSERT INTO "OrderCombo"("orderId","comboId",name,quantity,"unitPrice")
SELECT id,combo_id,name,qty,"comboPrice" FROM exp_combo_orders;
UPDATE "Combo" c SET "quantitySold"=x.qty FROM (SELECT "comboId",sum(quantity)::int qty FROM "OrderCombo" GROUP BY "comboId") x WHERE c.id=x."comboId";

-- Realistic monthly replenishment from demand in that period, before any sales,
-- including a small safety reserve. No historical negative stock.
UPDATE "StockReceipt" SET "createdAt"=now()-interval '181 days',"confirmedAt"=now()-interval '181 days' WHERE id='rcpt-prod-opening-01';
UPDATE "StockMovement" SET "createdAt"=now()-interval '181 days' WHERE "receiptId"='rcpt-prod-opening-01';
CREATE TEMP TABLE exp_restock AS
SELECT p.id sku,m, greatest(5,coalesce(sum(l.qty*l.mult) FILTER(WHERE o.status<>'cancelled'),0)::int+5) qty,
 now()-make_interval(days=>180-30*m) AS received
FROM "Product" p CROSS JOIN generate_series(0,5)m
LEFT JOIN exp_lines l ON l.sku=p.id AND EXISTS(SELECT FROM exp_orders o WHERE o.id=l.order_id AND o.placed>=now()-make_interval(days=>180-30*m) AND o.placed<now()-make_interval(days=>150-30*m))
LEFT JOIN exp_orders o ON o.id=l.order_id
WHERE p."createdAt"<now()-make_interval(days=>150-30*m)
GROUP BY p.id,m;
INSERT INTO "StockReceipt"(id,reference,"supplierName",notes,status,"createdBy","createdAt","confirmedAt")
SELECT 'exp-receipt-'||m,'PN-EXP-'||m,'Nhà cung cấp mô phỏng','Nhập hàng theo tháng (dữ liệu trải nghiệm)','CONFIRMED','seed-staff-1',min(received),min(received)
FROM exp_restock r JOIN "Product" p ON p.id=r.sku WHERE p."partnerStoreId" IS NULL GROUP BY m;
INSERT INTO "StockReceiptItem"(id,"receiptId","productId",quantity,"unitCost",multiplier,"unitName")
SELECT 'exp-receipt-line-'||r.m||'-'||p.id,'exp-receipt-'||r.m,p.id,r.qty,p."costPrice",1,p.unit
FROM exp_restock r JOIN "Product" p ON p.id=r.sku WHERE p."partnerStoreId" IS NULL;
INSERT INTO "StockMovement"(id,"productId",delta,reason,"staffId","receiptId","sellerCustomerId","sellerOperationKey","createdAt")
SELECT 'exp-stock-in-'||r.m||'-'||p.id,p.id,r.qty,CASE WHEN s.id IS NULL THEN 'OPENING_STOCK_RECEIPT' ELSE 'SELLER_ADJUSTMENT' END,
 CASE WHEN s.id IS NULL THEN 'seed-staff-1' END,CASE WHEN s.id IS NULL THEN 'exp-receipt-'||r.m END,s."ownerCustomerId",
 CASE WHEN s.id IS NOT NULL THEN 'exp-replenish-'||r.m||'-'||p.id END,r.received
FROM exp_restock r JOIN "Product" p ON p.id=r.sku LEFT JOIN "PartnerStore" s ON s.id=p."partnerStoreId";
INSERT INTO "StockMovement"(id,"productId",delta,reason,"staffId","createdAt")
SELECT 'exp-stock-out-'||o.id||'-'||l.sku,l.sku,-sum(l.qty*l.mult)::int,'SELLER_ORDER_DELIVERED:'||o.id||'-seller-'||coalesce(p."partnerStoreId",'DOP'),'seed-staff-1',o."completedAt"
FROM exp_lines l JOIN "Order" o ON o.id=l.order_id JOIN "Product" p ON p.id=l.sku WHERE o.status='completed' GROUP BY o.id,l.sku,p."partnerStoreId",o."completedAt";
WITH moved AS (SELECT "productId",sum(delta)::int qty FROM "StockMovement" GROUP BY "productId"),
 held AS (SELECT l.sku,sum(l.qty*l.mult)::int qty FROM exp_lines l JOIN "Order" o ON o.id=l.order_id WHERE o.status IN ('pending','confirmed','shipping') GROUP BY l.sku)
UPDATE "Inventory" i SET quantity=m.qty,"reservedQuantity"=coalesce(h.qty,0),"updatedAt"=now()
FROM moved m LEFT JOIN held h ON h.sku=m."productId" WHERE i."productId"=m."productId";

-- Wallet history: saved, used, expired and pending; no synthetic passwords for
-- extra colleagues. Three generated demo customers remain available to sign in.
INSERT INTO "SavedVoucher"("customerId","promotionCode","savedAt")
SELECT 'seed-customer-'||n,p.code, greatest(p."startsAt",least(now()-interval '2 days',p."endsAt"-interval '1 hour'))
FROM generate_series(1,3)n CROSS JOIN "Promotion" p WHERE p.id LIKE 'exp-promo-%' AND p.code NOT IN ('DOPSAPTOI','DOPTAMNGHI')
ON CONFLICT DO NOTHING;
INSERT INTO "SavedPartnerVoucher"("customerId","partnerVoucherId","savedAt")
SELECT 'seed-customer-'||n,v.id, greatest(v."startsAt",least(now()-interval '2 days',v."endsAt"-interval '1 hour'))
FROM generate_series(1,3)n CROSS JOIN "PartnerVoucher" v WHERE v.code IN ('QUE10K','QUENHA5','QUECU','QUEHET')
ON CONFLICT DO NOTHING;
INSERT INTO "WishlistItem"("customerId","productId")
SELECT 'seed-customer-1',id FROM "Product" ORDER BY md5(id) LIMIT 18;
INSERT INTO "CustomerAddress"(id,"customerId",recipient,phone,address)
SELECT 'exp-address-'||n,'seed-customer-'||n,'Đồng nghiệp thử nghiệm','0900000000','Văn phòng · Pantry tầng '||n FROM generate_series(1,3)n;

-- 28 office posts: 24 visible and four lifecycle cases, 8 supported topics.
CREATE TEMP TABLE exp_posts(n int PRIMARY KEY,kind text,title text,body text,detail text) ON COMMIT DROP;
INSERT INTO exp_posts VALUES
(1,'Chia sẻ','Mẹo dùng phím tắt Excel','Ctrl+Shift+L bật lọc nhanh; chia sẻ thêm phím tắt mọi người hay dùng nhé! #excel #office',NULL),
(2,'Ăn uống','Đặt cơm trưa nhóm thứ Hai','Mọi người thích cơm gà hay cơm chay? Chốt trước 10h30.','Pantry tầng 3'),
(3,'Cần bán','Thanh lý màn hình 24 inch','Màn hình dùng tại nhà, còn tốt; nhận tại văn phòng.','1.200.000đ'),
(4,'Cần mua','Tìm đế nâng laptop','Ưu tiên loại gấp gọn, dễ mang đi họp.',NULL),
(5,'Trao đổi','Đổi sách kỹ năng lấy sách công nghệ','Mình có sách kỹ năng quản lý thời gian, muốn đổi một cuốn về công nghệ.','Đổi sách tại pantry'),
(6,'Tặng đồ','Tặng cây lưỡi hổ để bàn','Tách được ba chậu nhỏ, ai cần ghé bàn mình nhé.',NULL),
(7,'Tìm đồ thất lạc','Tìm sạc USB-C màu đen','Mình để quên ở phòng họp sau buổi demo.','Phòng họp tầng 4'),
(8,'Âm nhạc','Playlist tập trung buổi sáng','Mời mọi người góp các bản nhạc không lời giúp tập trung.','Chia sẻ trong bình luận'),
(9,'Chia sẻ','Mẹo họp ngắn mà hiệu quả','Agenda rõ ba mục, chốt người phụ trách và thời hạn cuối buổi. #productivity',NULL),
(10,'Ăn uống','Ai muốn thử bưởi quê cuối tuần?','Mình gom trái cây theo mùa từ vườn nhà. Mọi người đăng ký nhé.','Nhận tại lễ tân'),
(11,'Cần bán','Ghế công thái học còn tốt','Đổi góc làm việc nên nhượng lại ghế cũ.','850.000đ'),
(12,'Cần mua','Tìm hub USB cho máy tính','Cần 4 cổng, ưu tiên loại có dây dài.',NULL),
(13,'Trao đổi','Đổi bình giữ nhiệt lấy hộp cơm','Bình còn nguyên hộp, đổi món dùng đi làm.','Hẹn tại tầng 3'),
(14,'Tặng đồ','Chia sẻ sổ tay chưa sử dụng','Có vài cuốn sổ nhỏ còn mới cho ai thích ghi chép.',NULL),
(15,'Tìm đồ thất lạc','Nhặt được thẻ xe tại B1','Đã gửi lễ tân, người mất ghé nhận và xác nhận đặc điểm.','Lễ tân tầng 1'),
(16,'Âm nhạc','Rủ tập guitar chiều thứ Sáu','Có ai muốn học hợp âm cơ bản sau giờ làm không?','17h30 khu sinh hoạt'),
(17,'Chia sẻ','Mẹo sắp xếp thư mục dự án','Dùng tên thống nhất theo ngày và phiên bản; tránh bản cuối cuối cùng. #teamwork',NULL),
(18,'Ăn uống','Gợi ý món cơm nhà mang đi làm','Cơm gạo lứt, nấm kho, trứng và rau luộc. Mọi người chia sẻ thực đơn nhé.',NULL),
(19,'Cần bán','Bàn phím cơ gọn 65%','Dùng ít, phù hợp bàn làm việc nhỏ.','650.000đ'),
(20,'Cần mua','Tìm túi chống sốc laptop 14 inch','Còn tốt là được, có ngăn phụ càng tốt.',NULL),
(21,'Trao đổi','Đổi sách tiếng Anh','Có hai cuốn luyện đọc, muốn đổi sách giao tiếp.','Gặp tại thư viện nhỏ'),
(22,'Tặng đồ','Tặng giá treo tai nghe','Mình vừa đổi loại khác, ai đang cần thì nhận nhé.',NULL),
(23,'Chia sẻ','Thói quen nghỉ ngắn giúp tập trung','Sau 50 phút làm việc mình đứng dậy uống nước và giãn cơ 5 phút. #wellbeing',NULL),
(24,'Ăn uống','Gom đơn bữa xế cho team','Mọi người chọn món trước 15h, mình đặt nhóm trên DOP.','Chốt 15h'),
(25,'Cần bán','Thanh lý kệ tài liệu','Đã có đồng nghiệp nhận, cảm ơn mọi người.','150.000đ'),
(26,'Chia sẻ','Checklist bàn giao cuối tháng','Ghi rõ trạng thái, tài liệu liên quan và người tiếp nhận.',NULL),
(27,'Tìm đồ thất lạc','Tìm bút cảm ứng','Tin cũ, đã tìm thấy.','Phòng họp B'),
(28,'Tặng đồ','Tặng khay hồ sơ cũ','Tin đã kết thúc để thử nghiệm lịch sử kiểm duyệt.',NULL);
INSERT INTO "ClassifiedPost"(id,"ownerId","requestId",type,title,body,contact,detail,"createdAt","updatedAt","expiresAt","endedAt","deletedAt",version)
SELECT 'exp-post-'||n,CASE WHEN n%9=0 THEN 'seed-customer-1' ELSE 'exp-customer-'||n END,md5('exp-request-'||n),kind,title,body,'Nhắn trong bình luận',detail,
 now()-make_interval(hours=>CASE WHEN n<=24 THEN n*4 ELSE 24*9+n END),
 now()-make_interval(hours=>CASE WHEN n<=24 THEN n*4 ELSE n END),
 now()-make_interval(hours=>CASE WHEN n<=24 THEN n*4 ELSE 24*9+n END)+interval '7 days',
 CASE WHEN n IN(25,27) THEN now()-interval '8 days' END,
 CASE WHEN n=28 THEN now()-interval '8 days' END,CASE WHEN n IN(25,27,28) THEN 2 ELSE 1 END
FROM exp_posts;
INSERT INTO "ClassifiedLike"("postId","customerId",reaction,"createdAt")
SELECT p.id,'exp-customer-'||k,(ARRAY['heart','heart','wow','haha','sad'])[1+(k+n)%5],p."createdAt"+interval '1 hour'
FROM exp_posts e JOIN "ClassifiedPost" p ON p.id='exp-post-'||e.n CROSS JOIN LATERAL generate_series(1,5+e.n%17)k
WHERE p."ownerId"<>'exp-customer-'||k;
INSERT INTO "ClassifiedComment"(id,"postId","authorId",body,"createdAt")
SELECT 'exp-comment-'||n||'-'||k,p.id,'exp-customer-'||(30+k),
 CASE WHEN k=1 THEN 'Cảm ơn bạn đã chia sẻ! Mình quan tâm.'
 WHEN k=2 THEN 'Thông tin hữu ích đấy, để mình trao đổi thêm với team.'
 WHEN k=3 THEN 'Có thể cập nhật thêm trong bình luận được không?' ELSE 'Mình đã lưu lại, cảm ơn nhé.' END,
 p."createdAt"+make_interval(hours=>k)
FROM exp_posts e JOIN "ClassifiedPost" p ON p.id='exp-post-'||n CROSS JOIN LATERAL generate_series(1,2+n%3)k;
INSERT INTO "ClassifiedComment"(id,"postId","authorId",body,"parentId","createdAt")
SELECT 'exp-reply-'||n,p.id,p."ownerId",'Cảm ơn mọi người, mình sẽ cập nhật lại khi có thông tin mới.','exp-comment-'||n||'-1',least(p."createdAt"+interval '5 hours',now()-interval '1 minute')
FROM exp_posts e JOIN "ClassifiedPost" p ON p.id='exp-post-'||n;
INSERT INTO "ClassifiedCommentLike"("commentId","customerId","createdAt")
SELECT id,'seed-customer-2',"createdAt"+interval '10 minutes' FROM "ClassifiedComment" WHERE id LIKE 'exp-comment-%';


-- Group order history and actionable groups. Historical groups link to the
-- existing receipt, with immutable member allocation; no second stock debit.
INSERT INTO "GroupOrder"(id,"inviteCode",name,"ownerId",status,"createdAt","expiresAt","closedAt")
VALUES
 ('exp-group-open','EXPGRP01','Team kỹ thuật · bữa xế','seed-customer-1','OPEN',now()-interval '5 minutes',now()+interval '50 minutes',NULL),
 ('exp-group-locked','EXPGRP02','Cơm trưa phòng kế toán','seed-customer-2','LOCKED',now()-interval '20 minutes',now()+interval '40 minutes',now()-interval '2 minutes'),
 ('exp-group-cancelled','EXPGRP03','Gom đơn chiều thứ Tư','seed-customer-1','CANCELLED',now()-interval '5 days',now()-interval '5 days'+interval '1 hour',now()-interval '5 days'+interval '20 minutes'),
 ('exp-group-expired','EXPGRP04','Nhóm quên chốt món','seed-customer-3','EXPIRED',now()-interval '7 days',now()-interval '7 days'+interval '1 hour',NULL);
INSERT INTO "GroupOrderMember"(id,"groupId","customerId","joinedAt","readyAt")
SELECT g.id||'-member-'||n,g.id,(ARRAY[g."ownerId",CASE WHEN g."ownerId"='seed-customer-1' THEN 'seed-customer-2' ELSE 'seed-customer-1' END,'exp-customer-5','exp-customer-6'])[n],
 g."createdAt",CASE WHEN g.status='LOCKED' OR (g.status='OPEN' AND n=2) THEN g."createdAt"+interval '1 minute' END
FROM "GroupOrder" g CROSS JOIN generate_series(1,4)n;
INSERT INTO "GroupOrderItem"(id,"groupId","memberId","productId","unitId",quantity)
SELECT m.id||'-item',m."groupId",m.id,u."productId",u.id,1
FROM "GroupOrderMember" m JOIN "GroupOrder" g ON g.id=m."groupId"
CROSS JOIN LATERAL (SELECT u.* FROM "ProductUnit" u JOIN "Product" p ON p.id=u."productId" JOIN "Inventory" i ON i."productId"=p.id
 WHERE u."isDefault" AND p."partnerStoreId" IS NULL AND i.quantity>i."reservedQuantity" ORDER BY md5(u.id||m.id) LIMIT 1)u
WHERE g.status IN ('OPEN','LOCKED');

CREATE TEMP TABLE exp_group_receipts AS
SELECT o.id order_id,o."customerId" owner_id,o."createdAt",row_number() OVER(ORDER BY o."createdAt" DESC)::int n
FROM "Order" o WHERE o.status='completed' AND o."customerId"='seed-customer-1' AND NOT EXISTS(SELECT FROM "OrderCombo" c WHERE c."orderId"=o.id)
AND (SELECT count(*) FROM "OrderItem" i WHERE i."orderId"=o.id)>=2
ORDER BY o."createdAt" DESC LIMIT 8;
INSERT INTO "GroupOrder"(id,"inviteCode",name,"ownerId",status,"orderId","createdAt","expiresAt","closedAt")
SELECT 'exp-group-history-'||n,'EXPHIST'||lpad(n::text,2,'0'),'Team pantry · đơn nhóm '||n,owner_id,'ORDERED',order_id,
 "createdAt"-interval '30 minutes',"createdAt"+interval '30 minutes',"createdAt" FROM exp_group_receipts;
INSERT INTO "GroupOrderMember"(id,"groupId","customerId","joinedAt","readyAt")
SELECT 'exp-group-history-'||r.n||'-member-'||m.n,'exp-group-history-'||r.n,CASE WHEN m.n=1 THEN r.owner_id ELSE 'seed-customer-2' END,
 r."createdAt"-interval '25 minutes',r."createdAt"-interval '5 minutes'
FROM exp_group_receipts r CROSS JOIN generate_series(1,2)m(n);
WITH allocated AS (
 SELECT r.n,i.*,row_number() OVER(PARTITION BY r.n ORDER BY i.id)::int pos
 FROM exp_group_receipts r JOIN "OrderItem" i ON i."orderId"=r.order_id
), members AS (
 SELECT r.n,m.id member_id,m."customerId",c.name,
 coalesce(sum(a.quantity*a."unitPrice"),0) subtotal,
 coalesce(jsonb_agg(jsonb_build_object('groupItemId',a.id,'productId',a."productId",'unitId',a."unitId",
   'productName',a."productNameAtSale",'unitName',a."unitName",'unitMultiplier',a."unitMultiplier",'quantity',a.quantity,
   'unitPrice',a."unitPrice",'imagePath',u."imagePath",'sellerStoreId',s."partnerStoreId",'sellerName',s."sellerName",
   'sellerOrderId',s.id,'metadataAtSale',true) ORDER BY a.pos) FILTER(WHERE a.id IS NOT NULL),'[]'::jsonb) items
 FROM exp_group_receipts r JOIN "GroupOrderMember" m ON m."groupId"='exp-group-history-'||r.n JOIN "Customer" c ON c.id=m."customerId"
 LEFT JOIN allocated a ON a.n=r.n AND right(m.id,1)::int=1+(a.pos-1)%2 LEFT JOIN "SellerOrder" s ON s.id=a."sellerOrderId"
 LEFT JOIN "ProductUnit" u ON u.id=a."unitId" GROUP BY r.n,m.id,m."customerId",c.name
), snapshots AS (
 SELECT n,jsonb_build_object('version',1,'allocations',jsonb_agg(jsonb_build_object('memberId',member_id,'customerId',"customerId",'customerName',name,'subtotal',subtotal,'items',items) ORDER BY member_id)) AS snapshot
 FROM members GROUP BY n
)
UPDATE "GroupOrder" g SET "memberAllocationSnapshot"=s.snapshot FROM snapshots s WHERE g.id='exp-group-history-'||s.n;
-- Basic Gift lifecycle from real production plans, no external payment activity.
INSERT INTO "PrepaidPurchase"(id,"planId","buyerCustomerId",key,name,"faceValue",price,mode,status,"paymentReference","confirmedAt","confirmedByStaffId","createdAt","expiresAt")
SELECT 'exp-gift-'||n,p.id,'seed-customer-1','exp-gift-key-'||n,p.name,p."faceValue",p.price,'self',
 CASE WHEN n=1 THEN 'CONFIRMED' WHEN n=2 THEN 'PENDING' WHEN n=3 THEN 'CANCELLED' ELSE 'EXPIRED' END,
 CASE WHEN n=1 THEN 'EXP-PAY-001' END,CASE WHEN n=1 THEN now()-interval '10 days' END,
 CASE WHEN n=1 THEN 'seed-staff-1' END,CASE WHEN n=2 THEN now()-interval '10 minutes' ELSE now()-interval '11 days' END,
 CASE WHEN n=2 THEN now()+interval '30 minutes' ELSE now()-interval '10 days' END
FROM generate_series(1,4)n JOIN "PrepaidPlan" p ON p."faceValue"=200000;
INSERT INTO "PrepaidCard"(id,"purchaseId","ownerCustomerId","faceValue",balance,"createdAt","claimedAt","fullPriceOnly")
SELECT 'exp-card-1',id,"buyerCustomerId","faceValue","faceValue","confirmedAt","confirmedAt",price<"faceValue"
FROM "PrepaidPurchase" WHERE id='exp-gift-1';
INSERT INTO "PrepaidEntry"(id,"cardId",kind,amount,"createdAt")
SELECT 'exp-card-issue',id,'ISSUE',"faceValue","createdAt" FROM "PrepaidCard" WHERE id='exp-card-1';

-- Debit a real simulated historical full-price DOP receipt (never combo/voucher).
CREATE TEMP TABLE exp_gift_debit AS
SELECT o.id,o.total,o."createdAt" FROM "Order" o
WHERE o."customerId"='seed-customer-1' AND o.status='completed' AND o.discount=0 AND o.total<=200000
 AND o."createdAt">now()-interval '9 days'
 AND NOT EXISTS(SELECT FROM "OrderItem" i JOIN "ProductUnit" u ON u.id=i."unitId" JOIN "Product" p ON p.id=i."productId"
 WHERE i."orderId"=o.id AND (p."partnerStoreId" IS NOT NULL OR i."sourceComboId" IS NOT NULL OR coalesce(u."oldPrice",0)>u.price))
ORDER BY o."createdAt" DESC LIMIT 1;
UPDATE "Order" o SET "prepaidAmount"=d.total,payment='prepaid' FROM exp_gift_debit d WHERE o.id=d.id;
INSERT INTO "PrepaidEntry"(id,"cardId","orderId",kind,amount,"createdAt")
SELECT 'exp-card-debit','exp-card-1',id,'DEBIT',-total,"createdAt" FROM exp_gift_debit;
UPDATE "PrepaidCard" c SET balance=c.balance-d.total FROM exp_gift_debit d WHERE c.id='exp-card-1';

-- Sold out and low stock examples without erasing ledger or touching new/deal shelves.
WITH chosen AS (
 SELECT i."productId",i.quantity FROM "Inventory" i JOIN "Product" p ON p.id=i."productId"
 WHERE p."partnerStoreId" IS NOT NULL AND i."reservedQuantity"=0 AND i.quantity>0
 ORDER BY p.id LIMIT 1
), changed AS (
 UPDATE "Inventory" i SET quantity=0,"updatedAt"=now() FROM chosen x WHERE i."productId"=x."productId" RETURNING x.*
)
INSERT INTO "StockMovement"(id,"productId",delta,reason,"sellerCustomerId","sellerOperationKey","createdAt")
SELECT 'exp-out-of-stock',x."productId",-x.quantity,'SELLER_ADJUSTMENT',s."ownerCustomerId",'exp-out-of-stock',now()
FROM changed x JOIN "Product" p ON p.id=x."productId" JOIN "PartnerStore" s ON s.id=p."partnerStoreId";

INSERT INTO "StockReceipt"(id,reference,"supplierName",notes,status,"createdBy")
VALUES('exp-receipt-draft','PN-EXP-DRAFT','Nhà cung cấp mô phỏng','Chờ duyệt nhập tháng tới','DRAFT','seed-staff-4');
INSERT INTO "StockReceiptItem"(id,"receiptId","productId",quantity,"unitCost",multiplier,"unitName")
SELECT 'exp-draft-line','exp-receipt-draft',id,25,"costPrice",1,unit FROM "Product" WHERE id='sku-07617';
INSERT INTO "AuditLog"(id,"staffId",action) VALUES('exp-draft-audit','seed-staff-4','STOCK_RECEIPT_DRAFT:exp-receipt-draft');
INSERT INTO "ClassifiedReport"("postId","reporterId",reason,"createdAt","hiddenAt")
VALUES ('exp-post-28','exp-customer-1','Tin trùng lặp',now()-interval '8 days',now()-interval '8 days');
INSERT INTO "CustomerNotification"(id,"customerId",kind,title,body,href,"createdAt","readAt")
SELECT 'exp-notify-'||id,"customerId",'order_completed','Đơn hàng đã được giao','Cảm ơn bạn đã mua hàng tại DOP Mart.','/orders?order='||id,"completedAt",
 CASE WHEN row_number() OVER(ORDER BY "completedAt" DESC)>3 THEN least("completedAt"+interval '5 minutes',now()) END
FROM "Order" WHERE "customerId"='seed-customer-1' AND status='completed' ORDER BY "completedAt" DESC LIMIT 12;
INSERT INTO "StaffNotification"(id,kind,title,body,href,"createdAt")
SELECT 'exp-staff-notify-'||id,'order_placed','Có đơn hàng mới','Mở đơn để xác nhận.','/orders?order='||id,"createdAt"
FROM "Order" WHERE status='pending';
INSERT INTO "StorefrontSettings"(id) VALUES(1) ON CONFLICT DO NOTHING;
