-- All SQL source files are UTF-8; require UTF-8 client/server communication.
SET client_encoding TO 'UTF8';

-- DOPMart initial data
-- Full demo baseline. Run in the same transaction as ddl.sql on a disposable DB.
-- ON COMMIT DROP tables below require a single transaction; never re-seed an existing DB.
-- db:setup supplies fresh per-account hashes as a transaction setting. Direct SQL
-- without that input creates the same fixtures with password login disabled.
SET LOCAL TIME ZONE 'UTC';

-- Report an old DDL before inserting any demo rows.
DO $demo_schema$
BEGIN
  IF to_regclass('public."SavedVoucher"') IS NULL
     OR to_regclass('public."CustomerNotificationPreference"') IS NULL
     OR to_regclass('public."AnnouncementCampaign"') IS NULL
     OR to_regclass('public."PartnerStore"') IS NULL
     OR to_regclass('public."SellerOrder"') IS NULL
     OR to_regclass('public."PartnerVoucher"') IS NULL
     OR to_regclass('public."ClassifiedPost"') IS NULL
     OR to_regclass('public."ClassifiedReport"') IS NULL
     OR to_regclass('public."ClassifiedLike"') IS NULL
     OR to_regclass('public."ClassifiedComment"') IS NULL
     OR to_regclass('public."ClassifiedCommentLike"') IS NULL
     OR to_regclass('public."ClassifiedImage"') IS NULL
     OR NOT EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema='public' AND table_name='Order' AND column_name='sourceChannel'
     ) THEN
    RAISE EXCEPTION 'Demo DML requires current ddl.sql in the same transaction; do not seed an existing shop DB.';
  END IF;
  IF EXISTS (SELECT 1 FROM "Staff") OR EXISTS (SELECT 1 FROM "Customer") OR EXISTS (SELECT 1 FROM "Order") THEN
    RAISE EXCEPTION 'Demo DML requires an empty demo schema; no data inserted.';
  END IF;
END
$demo_schema$;

INSERT INTO "Category" ("id","name","icon","sortOrder") VALUES
('drinks','Đồ uống','uploads/categories/drinks.webp',1),
('snacks','Snack','uploads/categories/snacks.webp',2),
('noodles','Mì & Ăn liền','uploads/categories/noodles.webp',3),
('candy','Bánh kẹo','uploads/categories/candy.webp',4),
('dry','Đồ khô','uploads/categories/dry.webp',5),
('combo','Combo','uploads/categories/combo.webp',6),
('sale','Ưu đãi','uploads/categories/sale.webp',7)
ON CONFLICT ("id") DO UPDATE
SET "icon" = EXCLUDED."icon"
WHERE "Category"."icon" = '';

INSERT INTO "PartnerStore" ("id","name","tagline","description","ownerName","contactInfo","themeTone","status","dailyHours","sortOrder","createdAt","updatedAt") VALUES
('bep-nha-may','Bếp Nhà Mây','Snack giòn, bánh gạo & đồ khô xế chiều','Quầy ăn vặt mặn và đồ khô tuyển chọn cho giờ giải lao chiều, đóng gói gọn sạch giao chung cùng đơn DOP Mart.','Chị Mây · Phòng Hành chính','Tầng 4 · Nội bộ #402','orange','ACTIVE',NULL,1,NOW()-INTERVAL '14 days',NOW()-INTERVAL '1 day'),
('tram-sua-thanh-mat','Trạm Sữa & Tráng Miệng','Sữa tươi tiệt trùng & sữa chua ướp lạnh','Quầy sữa tươi và sữa chua lên men tự nhiên được bổ sung lạnh mỗi sáng tại khu Pantry văn phòng.','Anh Khoa · Team Vận hành','Quầy Pantry Tầng 3','navy','ACTIVE',NULL,2,NOW()-INTERVAL '12 days',NOW()-INTERVAL '1 day'),
('tiem-qua-que','Tiệm Quà Quê Đồng Nghiệp','Đặc sản vùng miền do đồng nghiệp ký gửi','Gian hàng đồng nghiệp mở nhận đơn theo đợt trong tuần với các món quà quê chọn lọc.','Ngọc Lan · Phòng Kế toán','Tầng 5 · Ký gửi thứ 4 & thứ 6','green','PAUSED','08:30 - 17:30',3,NOW()-INTERVAL '10 days',NOW())
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "tagline" = EXCLUDED."tagline",
  "description" = EXCLUDED."description",
  "ownerName" = EXCLUDED."ownerName",
  "contactInfo" = EXCLUDED."contactInfo",
  "themeTone" = EXCLUDED."themeTone",
  "status" = EXCLUDED."status",
  "dailyHours" = EXCLUDED."dailyHours",
  "sortOrder" = EXCLUDED."sortOrder",
  "updatedAt" = EXCLUDED."updatedAt";

INSERT INTO "Staff" ("id","email","name","role","passwordHash","active")
SELECT id,email,name,role,current_setting('dopmart.demo_password_hashes',true)::jsonb ->> email,active
FROM (VALUES
 ('seed-staff-1','tu.anh.admin@dopmart.vn','Tú Anh','SUPER_ADMIN',true),
 ('seed-staff-2','hung.cuong.admin@dopmart.vn','Hùng Cường','STORE_MANAGER',true),
 ('seed-staff-3','ngoc.anh.admin@dopmart.vn','Ngọc Anh','PRODUCT_MANAGER',true),
 ('seed-staff-4','warehouse@demo.example','Nhân viên kho mẫu','WAREHOUSE_STAFF',true),
 ('seed-staff-5','sales@demo.example','Nhân viên bán hàng mẫu','SALES_STAFF',true),
 ('seed-staff-6','staff@demo.example','Nhân viên mẫu','STAFF',true),
 ('seed-staff-inactive','inactive@demo.example','Nhân viên đã khóa','STAFF',false)
) AS staff(id,email,name,role,active);

INSERT INTO "Customer" ("id","email","name","passwordHash")
SELECT id,email,name,current_setting('dopmart.demo_password_hashes',true)::jsonb ->> email
FROM (VALUES
 ('seed-customer-1','customer01@dopmart.vn','Khách hàng kiểm thử 01'),
 ('seed-customer-2','customer02@dopmart.vn','Khách hàng kiểm thử 02'),
 ('seed-customer-3','customer03@dopmart.vn','Khách hàng kiểm thử 03')
) AS customer(id,email,name);

-- Catalog, units and opening inventory
INSERT INTO "Product" (
  "id", "name", "unit", "brand", "origin", "shelfLife",
  "calories", "sugar", "sodium", "protein",
  "category", "badge", "desc", "price", "costPrice", "costKnown",
  "target", "imagePath", "oldPrice", "active", "createdAt"
) VALUES
  -- Đồ uống (drinks — 7 SKUs, 18 units)
  ('sku-00362', 'TH true MILK ít đường', 'Lốc 4 hộp 110ml', 'TH true Milk', 'Việt Nam', '6 tháng', '', '', '', '', 'drinks', 'Mới', 'Sữa tươi tiệt trùng TH true Milk ít đường hộp nhỏ tiện lợi 110ml, lốc 4 hộp.', 27400, 5950, true, 6, 'uploads/products/sku-00362/packshot.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '3 days'),
  ('sku-00058', 'TH true MILK không đường', 'Lốc 4 hộp 180ml', 'TH true Milk', 'Việt Nam', '6 tháng', '', '', '', '', 'drinks', 'Mới', 'Sữa tươi tiệt trùng TH true Milk không đường nguyên chất hộp 180ml, lốc 4 hộp.', 43700, 9500, true, 6, 'uploads/products/sku-00058/packshot.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '3 days'),
  ('sku-00355', 'TH true MILK ít đường', 'Lốc 4 hộp 180ml', 'TH true Milk', 'Việt Nam', '6 tháng', '', '', '', '', 'drinks', 'Mới', 'Sữa tươi tiệt trùng TH true Milk ít đường thanh nhẹ hộp 180ml, lốc 4 hộp.', 43700, 9500, true, 6, 'uploads/products/sku-00355/packshot.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '3 days'),
  ('sku-05823', 'Sữa chua Vinamilk không đường', 'Lốc 4 hộp 100g', 'Vinamilk', 'Việt Nam', '45 ngày', '', '', '', '', 'drinks', 'Mới', 'Sữa chua ăn Vinamilk không đường lên men tự nhiên, mịn mát, lốc 4 hộp x 100g.', 26100, 5675, true, 6, 'uploads/products/sku-05823/studio-product.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '3 days'),
  ('sku-13828', 'Sữa chua Vinamilk ít đường', 'Lốc 4 hộp 100g', 'Vinamilk', 'Việt Nam', '45 ngày', '', '', '', '', 'drinks', '', 'Sữa chua ăn Vinamilk ít đường dịu nhẹ, hỗ trợ tiêu hóa, lốc 4 hộp x 100g.', 26100, 5675, true, 6, 'uploads/products/sku-13828/studio-product.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '90 days'),
  ('sku-04990', 'Red Bull', 'Lốc 6 lon 250ml', 'Red Bull', 'Thái Lan / Việt Nam', '12 tháng', '', '', '', '', 'drinks', 'Nổi bật', 'Lốc 6 lon nước tăng lực Red Bull 250ml tiếp năng lượng tỉnh táo cho giờ làm việc.', 70700, 10250, true, 6, 'uploads/products/sku-04990/packshot.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '90 days'),
  ('sku-07617', 'Red Bull Extra', 'Lon 250ml', 'Red Bull', 'Việt Nam', '12 tháng', '', '', '', '', 'drinks', 'Nổi bật', 'Nước tăng lực Red Bull Extra lon 250ml giàu vitamin B giúp bừng tỉnh tức thì.', 11200, 9700, true, 12, 'uploads/products/sku-07617/packshot.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '90 days'),

  -- Snack (snacks — 8 SKUs, 28 units)
  ('sku-42276', 'Snack Oishi tôm cay đặc biệt', 'Gói 68g', 'Oishi', 'Việt Nam', '6 tháng', '', '', '', '', 'snacks', 'Nổi bật', 'Snack Oishi Tôm Cay đặc biệt giòn tan, đậm vị tôm cay nồng hấp dẫn.', 8500, 7350, true, 10, 'uploads/products/sku-42276/packshot.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '90 days'),
  ('sku-26078', 'Snack Oishi bắp ngọt', 'Gói 68g', 'Oishi', 'Việt Nam', '6 tháng', '', '', '', '', 'snacks', 'Nổi bật', 'Snack Oishi Bắp ngọt thơm bơ bắp tự nhiên, giòn rụm dễ ăn.', 8500, 7350, true, 10, 'uploads/products/sku-26078/packshot.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '90 days'),
  ('sku-12880', 'Snack Oishi bí đỏ bò nướng', 'Gói 68g', 'Oishi', 'Việt Nam', '6 tháng', '', '', '', '', 'snacks', '', 'Snack Oishi bí đỏ vị bò nướng thơm lừng, giòn xốp đậm đà.', 8100, 7050, true, 10, 'uploads/products/sku-12880/packshot.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '90 days'),
  ('sku-12255', 'Snack Oishi tôm cay', 'Gói 68g', 'Oishi', 'Việt Nam', '6 tháng', '', '', '', '', 'snacks', 'Nổi bật', 'Snack Oishi tôm cay truyền thống giòn ngon, cay nhẹ kích thích vị giác.', 8500, 7350, true, 10, 'uploads/products/sku-12255/packshot.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '90 days'),
  ('sku-26122', 'Snack Oishi phô mai', 'Gói 68g', 'Oishi', 'Việt Nam', '6 tháng', '', '', '', '', 'snacks', '', 'Snack Oishi pho mát miếng béo ngậy, thơm nồng vị phô mai.', 10800, 9400, true, 8, 'uploads/products/sku-26122/packshot.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '90 days'),
  ('sku-29031', 'Marine Boy King tảo biển', 'Gói 56g', 'Orion', 'Việt Nam', '6 tháng', '', '', '', '', 'snacks', '', 'Bánh cá nướng giòn Orion Marine Boy King phủ vị tảo biển nori thơm mặn.', 13900, 12100, true, 8, 'uploads/products/sku-29031/packshot.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '90 days'),
  ('sku-23352', 'Snack Poca bắp xóc bơ', 'Gói 60g', 'Poca', 'Việt Nam', '6 tháng', '', '', '', '', 'snacks', 'Mới', 'Snack Poca bắp ngọt xóc bơ giòn rụm, thơm lừng vị bơ bắp.', 7700, 6733, true, 8, 'uploads/products/sku-23352/packshot.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '3 days'),
  ('sku-24908', 'Snack cua Poca tảo biển', 'Gói 60g', 'Poca', 'Việt Nam', '6 tháng', '', '', '', '', 'snacks', 'Mới', 'Snack hình cua Poca vị tảo biển giòn tan, vui miệng cho giờ nghỉ.', 7600, 6600, true, 8, 'uploads/products/sku-24908/packshot.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '3 days'),

  -- Mì & Ăn liền (noodles — 1 SKU, 5 units)
  ('sku-75708', 'Xúc xích heo Ponnie', 'Gói 4 cây x 70g', 'Ponnie', 'Việt Nam', '4 tháng', '', '', '', '', 'noodles', 'Nổi bật', 'Xúc xích tiệt trùng Ponnie thịt heo thơm ngon ăn liền, gói lớn 4 cây x 70g.', 38300, 33300, true, 8, 'uploads/products/sku-75708/packshot.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '90 days'),

  -- Bánh kẹo (candy — 11 SKUs, 29 units)
  ('sku-03188', 'Kẹo dẻo Zoo Jelly', 'Gói 100g', 'Orion', 'Việt Nam', '12 tháng', '', '', '', '', 'candy', 'Mới', 'Kẹo dẻo Orion Zoo Jelly hình thú ngộ nghĩnh vị trái cây chua ngọt gói 100g.', 10700, 9300, true, 8, 'uploads/products/sku-03188/packshot.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '3 days'),
  ('sku-27976', 'Kẹo dẻo Boom đào', 'Gói 52.5g', 'Orion', 'Việt Nam', '12 tháng', '', '', '', '', 'candy', 'Mới', 'Kẹo dẻo Orion Boom Jelly UP! vị đào thơm ngọt mềm dẻo chứa 30% nước ép.', 10300, 8925, true, 8, 'uploads/products/sku-27976/studio-product.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '3 days'),
  ('sku-27990', 'Kẹo dẻo Boom dâu', 'Gói 52.5g', 'Orion', 'Việt Nam', '12 tháng', '', '', '', '', 'candy', 'Mới', 'Kẹo dẻo Orion Boom Jelly UP! vị dâu tây chua ngọt tươi mát gói 52.5g.', 10300, 8925, true, 8, 'uploads/products/sku-27990/studio-product.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '3 days'),
  ('sku-27983', 'Kẹo dẻo Boom nho', 'Gói 52.5g', 'Orion', 'Việt Nam', '12 tháng', '', '', '', '', 'candy', 'Mới', 'Kẹo dẻo Orion Boom Jelly UP! vị nho đậm đà thơm dịu gói 52.5g.', 10300, 8925, true, 8, 'uploads/products/sku-27983/studio-product.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '3 days'),
  ('sku-26191', 'Bánh gạo Orion An tảo biển', 'Gói 111.3g', 'Orion', 'Việt Nam', '8 tháng', '', '', '', '', 'candy', '', 'Bánh gạo nướng giòn Orion An phủ tảo biển mặn ngọt hài hòa gói 111.3g.', 17700, 15400, true, 6, 'uploads/products/sku-26191/packshot.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '90 days'),
  ('sku-09943', 'Bánh gạo Ichi', 'Gói 100g', 'Ichi', 'Việt Nam', '8 tháng', '', '', '', '', 'candy', '', 'Bánh gạo nướng Nhật Bản Ichi giòn tan vị mật ong nước tương gói 100g.', 22900, 19900, true, 6, 'uploads/products/sku-09943/studio-product.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '90 days'),
  ('sku-00341', 'Lotte Xylitol chanh bạc hà', 'Hũ 55.1g', 'Lotte Xylitol', 'Việt Nam', '18 tháng', '', '', '', '', 'candy', '', 'Kẹo gum không đường Lotte Xylitol hương chanh bạc hà the mát hũ 55.1g.', 30600, 26600, true, 6, 'uploads/products/sku-00341/studio-product.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '90 days'),
  ('sku-00334', 'Lotte Xylitol việt quất', 'Hũ 55.1g', 'Lotte Xylitol', 'Việt Nam', '18 tháng', '', '', '', '', 'candy', '', 'Kẹo gum không đường Lotte Xylitol hương việt quất thơm mát hũ 55.1g.', 27400, 23800, true, 6, 'uploads/products/sku-00334/studio-product.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '90 days'),
  ('sku-00457', 'Lotte Xylitol dâu bạc hà', 'Hũ 55.1g', 'Lotte Xylitol', 'Việt Nam', '18 tháng', '', '', '', '', 'candy', '', 'Kẹo gum không đường Lotte Xylitol hương dâu bạc hà thanh mát hũ 55.1g.', 27400, 23800, true, 6, 'uploads/products/sku-00457/studio-product.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '90 days'),
  ('sku-20219', 'Lotte Xylitol Cool', 'Hũ 55.1g', 'Lotte Xylitol', 'Việt Nam', '18 tháng', '', '', '', '', 'candy', '', 'Kẹo gum không đường Lotte Xylitol Cool bạc hà mát lạnh sảng khoái hũ 55.1g.', 27400, 23800, true, 6, 'uploads/products/sku-20219/studio-product.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '90 days'),
  ('sku-80022', 'Cool Air bạc hà khuynh diệp', 'Hũ 55.4g', 'Cool Air', 'Thái Lan / Việt Nam', '18 tháng', '', '', '', '', 'candy', '', 'Kẹo gum Cool Air bạc hà khuynh diệp thông cổ mát họng hũ 55.4g.', 29000, 25200, true, 6, 'uploads/products/sku-80022/studio-product.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '90 days'),

  -- Đồ khô (dry — 2 SKUs, 8 units)
  ('sku-23291', 'Đậu phộng Poca mực cay', 'Gói 68g', 'Poca', 'Việt Nam', '6 tháng', '', '', '', '', 'dry', 'Nổi bật', 'Đậu phộng da cá Poca giòn rụm phủ vị mực nướng cay đậm đà gói 68g.', 8500, 7425, true, 8, 'uploads/products/sku-23291/packshot.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '90 days'),
  ('sku-22348', 'Đậu phộng Poca cốt dừa', 'Gói 68g', 'Poca', 'Việt Nam', '6 tháng', '', '', '', '', 'dry', 'Mới', 'Đậu phộng da cá Poca thơm béo vị nước cốt dừa giòn bùi gói 68g.', 8500, 7425, true, 8, 'uploads/products/sku-22348/packshot.webp', NULL, true, CURRENT_TIMESTAMP - INTERVAL '3 days')
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "unit" = EXCLUDED."unit",
  "brand" = EXCLUDED."brand",
  "origin" = EXCLUDED."origin",
  "shelfLife" = EXCLUDED."shelfLife",
  "category" = EXCLUDED."category",
  "badge" = EXCLUDED."badge",
  "desc" = EXCLUDED."desc",
  "price" = EXCLUDED."price",
  "costPrice" = EXCLUDED."costPrice",
  "costKnown" = EXCLUDED."costKnown",
  "target" = EXCLUDED."target",
  "imagePath" = EXCLUDED."imagePath",
  "oldPrice" = EXCLUDED."oldPrice",
  "active" = EXCLUDED."active",
  "createdAt" = EXCLUDED."createdAt";

UPDATE "Product" SET "partnerStoreId" = 'bep-nha-may'
WHERE "id" IN ('sku-23291','sku-22348','sku-09943','sku-26191','sku-75708');

UPDATE "Product" SET "partnerStoreId" = 'tram-sua-thanh-mat'
WHERE "id" IN ('sku-05823','sku-13828','sku-00362','sku-00355');

-- Increase only the opening balances of newly seeded SKUs. The receipt ledger
-- is written from those same INSERT results, never from a live balance.
INSERT INTO "StockReceipt" ("id","reference","supplierName","notes","status","createdBy","createdAt","confirmedAt")
SELECT 'rcpt-winmart-latest-01','PN-WINMART-LATEST-01','WinMart',
 'Tồn đầu kỳ mô phỏng trên danh mục WinMart, tính theo đơn vị cơ sở.',
 'CONFIRMED', s.id, NOW()-INTERVAL '8 days', NOW()-INTERVAL '8 days'
FROM "Staff" s
ORDER BY CASE WHEN s.id='seed-staff-1' THEN 0 ELSE 1 END,s.id LIMIT 1
ON CONFLICT ("id") DO NOTHING;
WITH opening(sku,qty) AS (VALUES
  ('sku-00362', 88),
  ('sku-00058', 88),
  ('sku-00355', 88),
  ('sku-05823', 56),
  ('sku-13828', 120),
  ('sku-04990', 120),
  ('sku-07617', 72),
  ('sku-42276', 56),
  ('sku-26078', 56),
  ('sku-12880', 56),
  ('sku-12255', 56),
  ('sku-26122', 48),
  ('sku-29031', 48),
  ('sku-23352', 48),
  ('sku-24908', 3), -- Below its reorder target of 8, with units still available.
  ('sku-75708', 64),
  ('sku-03188', 56),
  ('sku-27976', 56),
  ('sku-27990', 56),
  ('sku-27983', 56),
  ('sku-26191', 40),
  ('sku-09943', 40),
  ('sku-00341', 40),
  ('sku-00334', 40),
  ('sku-00457', 40),
  ('sku-20219', 40),
  ('sku-80022', 32),
  ('sku-23291', 56),
  ('sku-22348', 56)
), inserted AS (
 INSERT INTO "Inventory" ("productId","quantity","reservedQuantity","updatedAt")
 SELECT sku,qty,0,NOW() FROM opening
 ON CONFLICT ("productId") DO NOTHING
 RETURNING "productId",quantity
), receipt_lines AS (
 INSERT INTO "StockReceiptItem" ("id","receiptId","productId","quantity","unitCost")
 SELECT 'sri-latest-'||i."productId",'rcpt-winmart-latest-01',i."productId",i.quantity,p."costPrice"
 FROM inserted i JOIN "Product" p ON p.id=i."productId"
 RETURNING "productId",quantity,"receiptId"
)
INSERT INTO "StockMovement" ("id","productId","delta","reason","staffId","receiptId","createdAt")
SELECT 'sm-latest-'||i."productId",i."productId",i.quantity,'OPENING_STOCK_RECEIPT',r."createdBy",r.id,r."confirmedAt"
FROM receipt_lines i JOIN "StockReceipt" r ON r.id=i."receiptId";

-- Synchronized multi-unit packaging & per-unit studio packshots for drink/dairy SKUs.
-- The smallest unit (multiplier 1) is the default: lists, cards and combos show it,
-- and larger packs are only chosen on the product page.
INSERT INTO "ProductUnit" (
  "id", "productId", "name", "multiplier", "price", "oldPrice", "imagePath", "isDefault", "sortOrder"
) VALUES
  -- sku-00362: TH true Milk ít đường 110ml
  ('unit-00362-box',    'sku-00362', 'Hộp 110ml',     1,   7000,  NULL, 'uploads/products/sku-00362/box.webp', true,  0),
  ('unit-00362-pack',   'sku-00362', 'Lốc 4 hộp',     4,  27400,  NULL, 'uploads/products/sku-00362/packshot.webp', false, 1),

  -- sku-00058: TH true Milk không đường 180ml
  ('unit-00058-box',    'sku-00058', 'Hộp 180ml',     1,  11500,  NULL, 'uploads/products/sku-00058/box.webp', true,  0),
  ('unit-00058-pack',   'sku-00058', 'Lốc 4 hộp',     4,  43700,  NULL, 'uploads/products/sku-00058/packshot.webp', false, 1),

  -- sku-00355: TH true Milk ít đường 180ml
  ('unit-00355-box',    'sku-00355', 'Hộp 180ml',     1,  11500,  NULL, 'uploads/products/sku-00355/box.webp', true,  0),
  ('unit-00355-pack',   'sku-00355', 'Lốc 4 hộp',     4,  43700,  NULL, 'uploads/products/sku-00355/packshot.webp', false, 1),

  -- sku-05823: Sữa chua Vinamilk không đường 100g
  ('unit-05823-cup',    'sku-05823', 'Hộp 100g',      1,   7000,  NULL, 'uploads/products/sku-05823/studio-cup.webp', true,  0),
  ('unit-05823-pack',   'sku-05823', 'Lốc 4 hộp',     4,  26100,  NULL, 'uploads/products/sku-05823/studio-product.webp', false, 1),

  -- sku-13828: Sữa chua Vinamilk ít đường 100g
  ('unit-13828-cup',    'sku-13828', 'Hộp 100g',      1,   7000,  NULL, 'uploads/products/sku-13828/studio-cup.webp', true,  0),
  ('unit-13828-pack',   'sku-13828', 'Lốc 4 hộp',     4,  26100,  NULL, 'uploads/products/sku-13828/studio-product.webp', false, 1),

  -- sku-04990: Nước tăng lực Red Bull lon 250ml
  ('unit-04990-can',    'sku-04990', 'Lon 250ml',     1,  12500,  NULL, 'uploads/products/sku-04990/can.webp', true,  0),
  ('unit-04990-pack',   'sku-04990', 'Lốc 6 lon',     6,  70700,  NULL, 'uploads/products/sku-04990/packshot.webp', false, 1),

  -- sku-07617: Nước tăng lực Red Bull Extra lon 250ml
  ('unit-07617-can',    'sku-07617', 'Lon 250ml',     1,  11200,  NULL, 'uploads/products/sku-07617/packshot.webp',      true,  0),
  ('unit-07617-pack',   'sku-07617', 'Lốc 6 lon',     6,  65000,  NULL, 'uploads/products/sku-07617/studio-pack.webp',     false, 1)
ON CONFLICT ("productId", "name") DO UPDATE SET
  "multiplier" = EXCLUDED."multiplier",
  "price" = EXCLUDED."price",
  "oldPrice" = EXCLUDED."oldPrice",
  "imagePath" = EXCLUDED."imagePath",
  "isDefault" = EXCLUDED."isDefault",
  "sortOrder" = EXCLUDED."sortOrder";

-- Every fallback SKU has an explicit single/default unit when no packs are defined.
INSERT INTO "ProductUnit" ("id","productId","name","multiplier","price","oldPrice","imagePath","isDefault","sortOrder")
SELECT 'unit-' || p.id || '-single',p.id,p.unit,1,p.price,p."oldPrice",p."imagePath",true,0
FROM "Product" p JOIN "StockReceiptItem" opening ON opening."productId"=p.id
WHERE opening."receiptId"='rcpt-winmart-latest-01' AND NOT EXISTS (
  SELECT 1 FROM "ProductUnit" u WHERE u."productId"=p.id
)
ON CONFLICT DO NOTHING;

-- Admin stores the base unit and its price on Product. ProductUnit keeps the
-- default pack, its cover image and its independently configured retail price.
UPDATE "Product" p SET "baseUnit"=u.name,unit=u.name,price=u.price,"oldPrice"=u."oldPrice"
FROM "ProductUnit" u WHERE u."productId"=p.id AND u.multiplier=1;

-- Combos and vouchers
INSERT INTO "Combo" (
  "id", "code", "name", "desc", "status",
  "quantityLimit", "quantitySold",
  "startDate", "endDate", "dailyHours",
  "comboPrice", "discountPct", "isActive"
) VALUES
  -- 1. 2 sản phẩm | Kết thúc theo khoảng ngày (14/12 -> 31/12)
  (
    'combo-demo-nang-luong',
    'CB-NANG-LUONG-2',
    'Combo Tỉnh Táo Đầu Ca',
    '2 lon Red Bull Extra 250ml + 1 gói Xúc xích Ponnie heo 4 cây. Nạp nhanh năng lượng buổi sáng, áp dụng trong đợt demo.',
    'active',
    0, 0,
    CURRENT_TIMESTAMP - INTERVAL '1 day',
    CURRENT_TIMESTAMP + INTERVAL '30 days',
    NULL,
    53400, 12, true
  ),
  -- 2. 2 sản phẩm | Kết thúc theo khung giờ sáng (07:30-11:30 VN) + ngày
  (
    'combo-demo-sang-sua',
    'CB-SANG-SUA-2',
    'Combo Bữa Sáng Sữa & Bánh Gạo',
    '1 hộp TH true Milk ít đường 180ml + 1 gói Bánh gạo Ichi 100g. Áp dụng khung giờ sáng 07:30–11:30 hằng ngày.',
    'active',
    0, 0,
    CURRENT_TIMESTAMP - INTERVAL '1 day',
    CURRENT_TIMESTAMP + INTERVAL '30 days',
    '07:30-11:30',
    29900, 10, true
  ),
  -- 3. 3 sản phẩm | Kết thúc theo khung giờ nghỉ chiều (13:30-17:30 VN) + ngày
  (
    'combo-demo-chieu-snack',
    'CB-CHIEU-SNACK-3',
    'Combo Giờ Nghỉ Chiều Đậm Vị',
    '1 lon Red Bull Extra + 1 Snack Oishi Tôm Cay ĐB + 1 Snack Marine Boy tảo biển. Mở bán khung giờ trà chiều 13:30–17:30.',
    'active',
    0, 0,
    CURRENT_TIMESTAMP - INTERVAL '1 day',
    CURRENT_TIMESTAMP + INTERVAL '30 days',
    '13:30-17:30',
    29600, 12, true
  ),
  -- 4. 3 sản phẩm | Kết thúc theo giới hạn số lượng (20 suất)
  (
    'combo-demo-healthy-sl',
    'CB-FLASH-SL-3',
    'Combo Healthy Sữa Chua & Bánh',
    '1 hộp Sữa chua Vinamilk ít đường 100g + 1 Bánh gạo Orion An tảo biển + 1 Kẹo dẻo Zoo Jelly. Giới hạn 20 suất ưu đãi.',
    'active',
    20, 0,
    CURRENT_TIMESTAMP - INTERVAL '1 day',
    CURRENT_TIMESTAMP + INTERVAL '30 days',
    NULL,
    30500, 14, true
  ),
  -- 5. 3 sản phẩm | Kết thúc theo khung giờ hành chính (08:30-17:30) + giới hạn 15 suất
  (
    'combo-demo-deadline',
    'CB-DEADLINE-3',
    'Combo Chạy Deadline Tỉnh Táo',
    '1 lon Red Bull 250ml + 1 Xúc xích Ponnie heo + 1 hũ Gum Xylitol Lime Mint. Giới hạn 15 suất trong giờ hành chính 08:30–17:30.',
    'active',
    15, 0,
    CURRENT_TIMESTAMP - INTERVAL '1 day',
    CURRENT_TIMESTAMP + INTERVAL '30 days',
    '08:30-17:30',
    69200, 15, true
  ),
  -- 6. 3 sản phẩm | Kết thúc sớm theo đợt Noel (14/12 -> 25/12)
  (
    'combo-demo-keo-noel',
    'CB-KEO-DEO-3',
    'Combo Bộ Ba Kẹo Dẻo Boom Giáng Sinh',
    'Trọn bộ 3 vị Kẹo dẻo Boom Jelly UP! (Đào, Dâu, Nho). Ưu đãi ngắn hạn kết thúc sau 7 ngày demo.',
    'active',
    0, 0,
    CURRENT_TIMESTAMP - INTERVAL '1 day',
    CURRENT_TIMESTAMP + INTERVAL '7 days',
    NULL,
    27500, 11, true
  ),
  -- 7. 4 sản phẩm | Kết thúc theo giới hạn số lượng (30 suất)
  (
    'combo-demo-team-snack',
    'CB-TEAM-SNACK-4',
    'Combo Tiệc Snack Văn Phòng 4 Vị',
    'Snack Oishi Bắp ngọt + Oishi Bí Đỏ Bò Nướng + Poca Bắp xóc bơ + Đậu phộng Poca mực cay. Giới hạn 30 suất cho team.',
    'active',
    30, 0,
    CURRENT_TIMESTAMP - INTERVAL '1 day',
    CURRENT_TIMESTAMP + INTERVAL '30 days',
    NULL,
    28500, 13, true
  ),
  -- 8. 4 sản phẩm | Kết hợp đủ 3 điều kiện: Ngày (14/12->31/12) + Giờ (08:00-18:00) + Số lượng (10 suất)
  (
    'combo-demo-pantry-4',
    'CB-PANTRY-4',
    'Combo Pantry Nhóm Đủ Vị',
    '1 hộp TH true Milk không đường 180ml + 1 Xúc xích Ponnie + 1 Snack pho mát Oishi + 1 Đậu phộng Poca cốt dừa. Giới hạn 10 suất khung 08:00–18:00.',
    'active',
    10, 0,
    CURRENT_TIMESTAMP - INTERVAL '1 day',
    CURRENT_TIMESTAMP + INTERVAL '30 days',
    '08:00-18:00',
    58400, 15, true
  )
ON CONFLICT ("id") DO UPDATE SET
  "code" = EXCLUDED."code",
  "name" = EXCLUDED."name",
  "desc" = EXCLUDED."desc",
  "status" = EXCLUDED."status",
  "quantityLimit" = EXCLUDED."quantityLimit",
  "startDate" = EXCLUDED."startDate",
  "endDate" = EXCLUDED."endDate",
  "dailyHours" = EXCLUDED."dailyHours",
  "comboPrice" = EXCLUDED."comboPrice",
  "discountPct" = EXCLUDED."discountPct",
  "isActive" = EXCLUDED."isActive";

INSERT INTO "ComboItem" ("id", "comboId", "productId", "qty", "discountPct") VALUES
  -- 1. CB-NANG-LUONG-2 (2 items)
  ('ci-demo-1a', 'combo-demo-nang-luong', 'sku-07617', 2, NULL),
  ('ci-demo-1b', 'combo-demo-nang-luong', 'sku-75708', 1, NULL),

  -- 2. CB-SANG-SUA-2 (2 items)
  ('ci-demo-2a', 'combo-demo-sang-sua', 'sku-00355', 1, NULL),
  ('ci-demo-2b', 'combo-demo-sang-sua', 'sku-09943', 1, NULL),

  -- 3. CB-CHIEU-SNACK-3 (3 items)
  ('ci-demo-3a', 'combo-demo-chieu-snack', 'sku-07617', 1, NULL),
  ('ci-demo-3b', 'combo-demo-chieu-snack', 'sku-42276', 1, NULL),
  ('ci-demo-3c', 'combo-demo-chieu-snack', 'sku-29031', 1, NULL),

  -- 4. CB-FLASH-SL-3 (3 items)
  ('ci-demo-4a', 'combo-demo-healthy-sl', 'sku-13828', 1, NULL),
  ('ci-demo-4b', 'combo-demo-healthy-sl', 'sku-26191', 1, NULL),
  ('ci-demo-4c', 'combo-demo-healthy-sl', 'sku-03188', 1, NULL),

  -- 5. CB-DEADLINE-3 (3 items)
  ('ci-demo-5a', 'combo-demo-deadline', 'sku-04990', 1, NULL),
  ('ci-demo-5b', 'combo-demo-deadline', 'sku-75708', 1, NULL),
  ('ci-demo-5c', 'combo-demo-deadline', 'sku-00341', 1, NULL),

  -- 6. CB-KEO-DEO-3 (3 items)
  ('ci-demo-6a', 'combo-demo-keo-noel', 'sku-27976', 1, NULL),
  ('ci-demo-6b', 'combo-demo-keo-noel', 'sku-27990', 1, NULL),
  ('ci-demo-6c', 'combo-demo-keo-noel', 'sku-27983', 1, NULL),

  -- 7. CB-TEAM-SNACK-4 (4 items)
  ('ci-demo-7a', 'combo-demo-team-snack', 'sku-26078', 1, NULL),
  ('ci-demo-7b', 'combo-demo-team-snack', 'sku-12880', 1, NULL),
  ('ci-demo-7c', 'combo-demo-team-snack', 'sku-23352', 1, NULL),
  ('ci-demo-7d', 'combo-demo-team-snack', 'sku-23291', 1, NULL),

  -- 8. CB-PANTRY-4 (4 items)
  ('ci-demo-8a', 'combo-demo-pantry-4', 'sku-00058', 1, NULL),
  ('ci-demo-8b', 'combo-demo-pantry-4', 'sku-75708', 1, NULL),
  ('ci-demo-8c', 'combo-demo-pantry-4', 'sku-26122', 1, NULL),
  ('ci-demo-8d', 'combo-demo-pantry-4', 'sku-22348', 1, NULL)
ON CONFLICT ("comboId", "productId") DO UPDATE SET
  "qty" = EXCLUDED."qty",
  "discountPct" = EXCLUDED."discountPct";

-- Demo vouchers: active discounts plus quota, expired, upcoming and paused scenarios.
INSERT INTO "Promotion" (
  "id", "code", "kind", "value", "minimum", "quantityLimit", "active", "startsAt", "endsAt", "accountLimit"
) VALUES
  -- Giảm % không giới hạn lượt
  ('promo-demo-dop10',     'DOP10',     'percent', 10,     50000,  0,  true, CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '30 days', 0),
  -- Giảm % có giới hạn 50 lượt cho đơn văn phòng
  ('promo-demo-office12',  'OFFICE12',  'percent', 12,    120000, 50,  true, CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '30 days', 0),
  -- Giảm 15% tiệc cuối năm, giới hạn 30 lượt
  ('promo-demo-yearend15', 'YEAREND15', 'percent', 15,    200000, 30,  true, CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '30 days', 0),
  -- Giảm tiền cố định 10.000đ đơn từ 80.000đ (12.5%), không giới hạn lượt
  ('promo-demo-giam10k',   'GIAM10K',   'fixed',   10000,  80000,  0,  true, CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '30 days', 0),
  -- Giảm tiền cố định 15.000đ đơn từ 110.000đ (13.6%), giới hạn 40 lượt
  ('promo-demo-giam15k',   'GIAM15K',   'fixed',   15000, 110000, 40,  true, CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '30 days', 0),
  -- Giảm tiền cố định 20.000đ đơn từ 150.000đ (13.3%), giới hạn 25 lượt
  ('promo-demo-giam20k',   'GIAM20K',   'fixed',   20000, 150000, 25,  true, CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '30 days', 0),
  -- Giảm 12.000đ dịp Giáng Sinh đơn từ 90.000đ (13.3%), kết thúc sớm 25/12
  ('promo-demo-noel12k',   'NOEL12K',   'fixed',   12000,  90000, 30,  true, CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '7 days', 0),
  -- Giảm 30.000đ đơn nhóm lớn từ 220.000đ (13.6%), giới hạn 15 lượt
  ('promo-demo-team30k',   'TEAM30K',   'fixed',   30000, 220000, 15,  true, CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '30 days', 0),
  -- Exactly one redemption, made by the delivered combo fixture.
  ('promo-demo-used', 'DEMOHETLUOT', 'fixed', 10000, 80000, 1, true, NOW()-INTERVAL '7 days', NOW()+INTERVAL '7 days', 0),
  ('promo-demo-expired', 'DEMOHETHAN', 'percent', 10, 50000, 10, true, NOW()-INTERVAL '7 days', NOW()-INTERVAL '1 day', 0),
  ('promo-demo-upcoming', 'DEMOSAPMO', 'percent', 12, 60000, 12, true, NOW()+INTERVAL '1 day', NOW()+INTERVAL '8 days', 0),
  ('promo-demo-paused', 'DEMOTAMNGUNG', 'fixed', 8000, 60000, 8, false, NOW()-INTERVAL '1 day', NOW()+INTERVAL '7 days', 0),
  -- Internal shipping is already free; keep this legacy type inactive.
  ('promo-demo-shipping', 'DEMOVANCHUYEN', 'shipping', 0, 0, 10, false, NULL, NULL, 0)
ON CONFLICT ("code") DO UPDATE SET
  "kind" = EXCLUDED."kind",
  "value" = EXCLUDED."value",
  "minimum" = EXCLUDED."minimum",
  "quantityLimit" = EXCLUDED."quantityLimit",
  "active" = EXCLUDED."active",
  "startsAt" = EXCLUDED."startsAt",
  "endsAt" = EXCLUDED."endsAt";

-- Admin availability test cases, kept out of the visible storefront offers.
WITH cases(id,code,name,status,active,starts,ends,src) AS (
 VALUES
 ('combo-demo-paused','CB-DEMO-TAMNGUNG','Combo tạm ngừng','paused',false,NOW()-INTERVAL '1 day',NOW()+INTERVAL '7 days','combo-demo-nang-luong'),
 ('combo-demo-future','CB-DEMO-SAPMO','Combo sắp mở','active',true,NOW()+INTERVAL '1 day',NOW()+INTERVAL '7 days','combo-demo-healthy-sl'),
 ('combo-demo-expired','CB-DEMO-HETHAN','Combo đã hết hạn','active',true,NOW()-INTERVAL '7 days',NOW()-INTERVAL '1 day','combo-demo-team-snack')
)
INSERT INTO "Combo"(id,code,name,"desc",status,"isActive","startDate","endDate","quantityLimit","comboPrice","discountPct")
SELECT x.id,x.code,x.name,'Tình huống kiểm thử Admin.',x.status,x.active,x.starts,x.ends,8,c."comboPrice",c."discountPct"
FROM cases x JOIN "Combo" c ON c.id=x.src
ON CONFLICT (id) DO UPDATE SET "startDate"=EXCLUDED."startDate","endDate"=EXCLUDED."endDate";
INSERT INTO "ComboItem"(id,"comboId","productId",qty,"discountPct")
SELECT x.id||'-'||i."productId",x.id,i."productId",i.qty,i."discountPct"
FROM (VALUES ('combo-demo-paused','combo-demo-nang-luong'),
 ('combo-demo-future','combo-demo-healthy-sl'),('combo-demo-expired','combo-demo-team-snack')) x(id,src)
JOIN "ComboItem" i ON i."comboId"=x.src
ON CONFLICT ("comboId","productId") DO NOTHING;

-- Product sale prices for the demo shelves
WITH pick AS (
 SELECT p.id FROM "Product" p JOIN "Inventory" i ON i."productId"=p.id
 WHERE p.active AND p.category <> 'combo' AND p."createdAt" < CURRENT_TIMESTAMP - INTERVAL '14 days'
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

-- Orders, reservations and stock ledger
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
   row_number() OVER(ORDER BY p.id)::int AS n
 FROM "Product" p JOIN "Inventory" i ON i."productId"=p.id
 JOIN LATERAL (SELECT id,name,price,"oldPrice",multiplier FROM "ProductUnit" u
  WHERE u."productId"=p.id ORDER BY multiplier,"isDefault" DESC,"sortOrder",id LIMIT 1) u ON true
 WHERE p.active AND p.category<>'combo' AND p."createdAt" < CURRENT_TIMESTAMP - INTERVAL '14 days' AND i.quantity-i."reservedQuantity">0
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

-- Eight earlier single-unit purchases give customer 01 ten delivered orders.
-- They use the same ledger and snapshot calculations as the other orders below.
WITH history AS (
 INSERT INTO demo_order_headers(id,status,customer_no,days_ago)
 SELECT 'demo-repeat-'||n,'completed',1,6+n%2 FROM generate_series(1,8) AS n
 RETURNING id
)
INSERT INTO demo_order_lines
SELECT 'line-'||h.id,h.id,l.sku,l.name,1,l.unit_price,l.cost,l.unit_name,l.multiplier,l.unit_id,NULL
FROM history h CROSS JOIN demo_order_lines l WHERE l.order_id='demo-order-1';

-- Exercise all non-final statuses and pack reservations without reducing
-- physical stock. The cancelled order must not hold stock.
WITH picked AS (
 SELECT p.id,p.name,p."costPrice",p."costKnown",u.id AS unit_id,u.name AS unit_name,u.price,u.multiplier
 FROM "Product" p JOIN "Inventory" i ON i."productId"=p.id
 JOIN "ProductUnit" u ON u."productId"=p.id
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

-- One fulfilled limited combo, priced from each component's default (smallest) unit. Use current
-- component prices as weights, and split a line only for whole-VND rounding.
WITH picked AS (
 SELECT c.id,c."comboPrice"
 FROM "Combo" c WHERE c.id='combo-demo-healthy-sl' AND c."isActive" AND c.status='active'
  AND c."quantityLimit">=3 AND EXISTS (SELECT 1 FROM "Promotion" WHERE code='DEMOHETLUOT')
), header AS (
 INSERT INTO demo_order_headers VALUES
 ('demo-order-combo','completed',2,0,'DEMOHETLUOT',(SELECT id FROM picked),3)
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
 discount,"promotionCode","promotionKind","promotionValue","merchandiseDiscount","sourceChannel")
SELECT id,'seed-customer-'||customer_no,status,'Khách kiểm thử','Văn phòng DOP Mart (demo)','0900000000',
 subtotal,subtotal-discount,CURRENT_TIMESTAMP-make_interval(days=>days_ago,hours=>2),
 CASE WHEN status='completed' THEN CURRENT_TIMESTAMP-make_interval(days=>days_ago,hours=>1) END,
 discount,CASE WHEN discount>0 THEN code END,CASE WHEN discount>0 THEN kind END,
 CASE WHEN discount>0 THEN value END,discount,
 CASE WHEN id IN ('demo-order-pending','demo-order-confirmed','demo-order-shipping') THEN 'dop_app' END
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

-- Repeatable customer journeys: address, wishlist, saved vouchers and shared carts.
INSERT INTO "CustomerAddress"(id,"customerId",recipient,phone,address) VALUES
 ('demo-address-01','seed-customer-1','Khách demo 01','0900000001','Tầng 2, bàn A01 (demo)'),
 ('demo-address-02','seed-customer-2','Khách demo 02','0900000002','Tầng 3, bàn B02 (demo)'),
 ('demo-address-03','seed-customer-3','Khách demo 03','0900000003','Tầng 3, bàn C03 (demo)');

INSERT INTO "WishlistItem"("customerId","productId") VALUES
 ('seed-customer-1','sku-04990'),('seed-customer-2','sku-00355');
INSERT INTO "SavedVoucher"("customerId","promotionCode") VALUES
 ('seed-customer-1','DOP10'),('seed-customer-1','DEMOHETHAN'),('seed-customer-2','GIAM10K');

INSERT INTO "CartItem"("customerId","productId","unitId",quantity) VALUES
 ('seed-customer-1','sku-04990','unit-04990-can',2),
 ('seed-customer-1','sku-04990','unit-04990-pack',1);

INSERT INTO "GroupOrder"(id,"inviteCode",name,"ownerId",status,"expiresAt") VALUES
 ('demo-group-open','DOPTEST1','Nhóm demo đang chọn món','seed-customer-1','OPEN',NOW()+INTERVAL '2 hours'),
 ('demo-group-locked','DOPTEST2','Nhóm demo đã chốt món','seed-customer-2','LOCKED',NOW()+INTERVAL '2 hours');
UPDATE "GroupOrder" SET "closedAt"=NOW() WHERE id='demo-group-locked';

-- Link a completed order already accounted for in the ledger; do not reserve or
-- deduct it a second time. An ordered group has no active shared cart.
INSERT INTO "GroupOrder"(id,"inviteCode",name,"ownerId",status,"orderId","createdAt","closedAt","expiresAt")
SELECT 'demo-group-ordered','DOPTEST3','Nhóm demo đã giao xong',"customerId",'ORDERED',id,
       "createdAt"-INTERVAL '30 minutes',"createdAt"-INTERVAL '5 minutes',"createdAt"+INTERVAL '1 hour'
FROM "Order" WHERE id='demo-order-combo' AND status='completed';

INSERT INTO "GroupOrderMember"(id,"groupId","customerId","readyAt") VALUES
 ('demo-group-open-host','demo-group-open','seed-customer-1',NULL),
 ('demo-group-open-guest','demo-group-open','seed-customer-3',NOW()),
 ('demo-group-locked-host','demo-group-locked','seed-customer-2',NOW()),
 ('demo-group-locked-guest','demo-group-locked','seed-customer-3',NOW());
INSERT INTO "GroupOrderMember"(id,"groupId","customerId","joinedAt","readyAt")
SELECT 'demo-group-ordered-'||c.id,g.id,c.id,g."closedAt"-INTERVAL '10 minutes',g."closedAt"
FROM "GroupOrder" g CROSS JOIN "Customer" c
WHERE g.id='demo-group-ordered' AND c.id IN ('seed-customer-2','seed-customer-3');

INSERT INTO "GroupOrderItem"(id,"groupId","memberId","productId","unitId",quantity)
SELECT g.line_id,g.group_id,g.member_id,g.sku,u.id,g.qty
FROM (VALUES
 ('demo-group-line-1','demo-group-open','demo-group-open-host','sku-04990',1,2),
 ('demo-group-line-2','demo-group-open','demo-group-open-guest','sku-00355',1,1),
 ('demo-group-line-3','demo-group-locked','demo-group-locked-host','sku-00355',1,1),
 ('demo-group-line-4','demo-group-locked','demo-group-locked-host','sku-00355',4,1),
 ('demo-group-line-5','demo-group-locked','demo-group-locked-guest','sku-03188',1,2)
) AS g(line_id,group_id,member_id,sku,multiplier,qty)
JOIN LATERAL (
 SELECT id FROM "ProductUnit" WHERE "productId"=g.sku AND multiplier=g.multiplier
 ORDER BY "isDefault" DESC,"sortOrder",id LIMIT 1
) u ON true;

-- A real out-of-stock case, without changing the catalog or erasing its stock ledger.
WITH chosen AS (
 SELECT p.id,i.quantity FROM "Product" p JOIN "Inventory" i ON i."productId"=p.id
 WHERE p.active AND p."oldPrice" IS NULL
  AND i.quantity>0 AND i."reservedQuantity"=0
  AND NOT EXISTS (SELECT 1 FROM "OrderItem" l WHERE l."productId"=p.id)
  AND NOT EXISTS (SELECT 1 FROM "ComboItem" l WHERE l."productId"=p.id)
  AND NOT EXISTS (SELECT 1 FROM "GroupOrderItem" l WHERE l."productId"=p.id)
 ORDER BY p.id LIMIT 1
), cleared AS (
 UPDATE "Inventory" i SET quantity=0,"updatedAt"=CURRENT_TIMESTAMP
 FROM chosen c WHERE i."productId"=c.id RETURNING c.id,c.quantity
)
INSERT INTO "StockMovement"(id,"productId",delta,reason,"staffId","createdAt")
SELECT 'sm-demo-out-of-stock-'||id,id,-quantity,'DEMO_STOCK_FIXTURE','seed-staff-1',NOW() FROM cleared;

-- One recipient-scoped order event and one staff inbox event.
INSERT INTO "CustomerNotification"("id","customerId","kind","title","body","href","createdAt")
SELECT 'demo-notification-order-completed',"customerId",'order_completed','Đã giao hàng',
       'Đơn hàng của bạn đã giao thành công. Mã đơn #…' || right(id,8) || '.','/orders?order=' || id,COALESCE("completedAt","createdAt")
FROM "Order" WHERE id='demo-order-combo';

INSERT INTO "StaffNotification"("id","kind","title","body","href","createdAt")
SELECT 'demo-staff-notification-order','order_placed','Có đơn hàng mới',
       'Mở đơn để kiểm tra và xác nhận. Mã đơn #…' || right(id,8) || '.','/orders?order=' || id,"createdAt"
FROM "Order" WHERE status='pending' ORDER BY "createdAt" DESC,id DESC LIMIT 1;

-- One editable draft and one historical publication to a synthetic recipient.
INSERT INTO "AnnouncementCampaign"("id","kind","title","body","createdById","updatedAt")
VALUES ('demo-announcement-draft','news','Tin DOP Mart (bản nháp)',
        'Bản nháp kiểm thử. Chưa phát hành và không có người nhận.',
        'seed-staff-1',CURRENT_TIMESTAMP);

INSERT INTO "StockReceipt"(id,reference,"supplierName",notes,status,"createdBy")
VALUES ('demo-receipt-draft','PN-DEMO-NHAP','Nhà cung cấp mẫu','Chờ đối chiếu số lượng','DRAFT','seed-staff-4');
INSERT INTO "StockReceiptItem"(id,"receiptId","productId",quantity,"unitCost",multiplier,"unitName")
SELECT 'demo-receipt-draft-line','demo-receipt-draft',u."productId",2,p."costPrice"*u.multiplier,u.multiplier,u.name
FROM "ProductUnit" u JOIN "Product" p ON p.id=u."productId" WHERE u.id='unit-04990-pack';
INSERT INTO "AuditLog"(id,"staffId",action) VALUES
 ('demo-audit-receipt','seed-staff-4','STOCK_RECEIPT_DRAFT:demo-receipt-draft');

INSERT INTO "GroupOrder"(id,"inviteCode",name,"ownerId",status,revision,"createdAt","expiresAt","closedAt") VALUES
 ('demo-group-expired','DOPTEST4','Nhóm demo hết hạn','seed-customer-3','EXPIRED',2,
  NOW()-INTERVAL '2 days',NOW()-INTERVAL '1 day',NULL),
 ('demo-group-cancelled','DOPTEST5','Nhóm demo đã hủy','seed-customer-3','CANCELLED',2,
  NOW()-INTERVAL '2 days',NOW()-INTERVAL '1 day',NOW()-INTERVAL '36 hours');
INSERT INTO "GroupOrderMember"(id,"groupId","customerId","joinedAt")
SELECT id||'-host',id,"ownerId","createdAt" FROM "GroupOrder" WHERE id IN ('demo-group-expired','demo-group-cancelled');

INSERT INTO "AnnouncementCampaign"(id,kind,title,body,revision,"createdById","createdAt","updatedAt","publishedById","publishedAt","recipientCount")
VALUES ('demo-announcement-history','news','Lịch nhận hàng tại văn phòng','Bản tin mẫu về lịch nhận hàng.',
 2,'seed-staff-1',NOW()-INTERVAL '3 days',NOW()-INTERVAL '2 days','seed-staff-1',NOW()-INTERVAL '2 days',1);
INSERT INTO "CustomerNotification"(id,"customerId","campaignId",kind,title,body,"createdAt","readAt")
SELECT 'demo-announcement-read','seed-customer-2',id,'announcement_news',title,body,"publishedAt",NOW()-INTERVAL '1 day'
FROM "AnnouncementCampaign" WHERE id='demo-announcement-history';
INSERT INTO "CustomerNotificationPreference"("customerId",news,promotions,"updatedAt")
VALUES ('seed-customer-2',false,false,NOW()-INTERVAL '1 day');
INSERT INTO "StaffNotificationRead"("notificationId","staffId")
VALUES ('demo-staff-notification-order','seed-staff-2');

-- Synthetic marketplace fixture only. Existing catalogue/combos remain unchanged.
INSERT INTO "PartnerStore" ("id","name","tagline","description","status","ownerCustomerId","operationsContact","sortOrder","updatedAt")
VALUES ('gian-hang-demo-tu-giao','Quầy Xế Chiều Demo','Gian hàng tự giao','Dữ liệu thử: chủ quầy quản lý hàng và giao riêng.','ACTIVE','seed-customer-3','Liên hệ vận hành thử',4,NOW());

INSERT INTO "Product" ("id","name","unit","baseUnit","brand","origin","shelfLife","calories","sugar","sodium","protein","category","badge","desc","price","active","imagePath","partnerStoreId")
VALUES ('demo-seller-poca-68','Đậu phộng Poca cốt dừa','Gói 68g','Gói 68g','Poca','Việt Nam','6 tháng','','','','','dry','','Gói 68g bán và giao trực tiếp bởi Quầy Xế Chiều Demo.',9000,true,'uploads/products/sku-22348/packshot.webp','gian-hang-demo-tu-giao');

INSERT INTO "ProductUnit" ("id","productId","name","multiplier","price","imagePath","isDefault")
VALUES ('demo-seller-poca-68-unit','demo-seller-poca-68','Gói 68g',1,9000,'uploads/products/sku-22348/packshot.webp',true);

INSERT INTO "Inventory" ("productId","quantity","reservedQuantity","updatedAt")
VALUES ('demo-seller-poca-68',24,0,NOW());
INSERT INTO "StockMovement" ("id","productId","delta","reason","sellerCustomerId","sellerOperationKey")
VALUES ('demo-seller-opening','demo-seller-poca-68',24,'SELLER_DEMO_OPENING','seed-customer-3','demo-seller-opening');
INSERT INTO "PartnerVoucher" ("id","partnerStoreId","code","kind","value","minimum","quantityLimit","active","accountLimit")
VALUES ('demo-seller-voucher','gian-hang-demo-tu-giao','XECHIEU2K','fixed',2000,9000,20,true,0);

-- Office classifieds demo. Use only synthetic contacts and the seeded customers.
-- Match the seven-day posting window and seed moderation history without sending notifications.
INSERT INTO "ClassifiedPost" (
  "id","ownerId","requestId","type","title","body","contact",
  "createdAt","updatedAt","expiresAt","endedAt","deletedAt","version"
) VALUES
 ('demo-classified-sell','seed-customer-1','demo-classified-sell-request','Cần bán',
  '[Demo] Giá đỡ laptop','Giá gập để bàn, có thể xem tại pantry. Tin kiểm thử.','Liên hệ tài khoản demo 01',
  NOW()-INTERVAL '4 hours',NOW()-INTERVAL '4 hours',NOW()+INTERVAL '6 days 20 hours',NULL,NULL,1),
 ('demo-classified-buy','seed-customer-2','demo-classified-buy-request','Cần mua',
  '[Demo] Tìm bàn phím nhỏ gọn','Ưu tiên bàn phím có dây, dùng tại văn phòng. Tin kiểm thử.','Liên hệ tài khoản demo 02',
  NOW()-INTERVAL '1 day',NOW()-INTERVAL '1 day',NOW()+INTERVAL '6 days',NULL,NULL,1),
 ('demo-classified-swap','seed-customer-3','demo-classified-swap-request','Trao đổi',
  '[Demo] Đổi sách lấy cây để bàn','Có một cuốn sách còn mới, muốn đổi cây nhỏ. Tin kiểm thử.','Liên hệ tài khoản demo 03',
  NOW()-INTERVAL '2 days',NOW()-INTERVAL '2 days',NOW()+INTERVAL '5 days',NULL,NULL,1),
 ('demo-classified-gift','seed-customer-1','demo-classified-gift-request','Tặng đồ',
  '[Demo] Tặng sổ tay','Có hai cuốn sổ trống, nhận tại pantry. Tin kiểm thử.','Liên hệ tài khoản demo 01',
  NOW()-INTERVAL '3 days',NOW()-INTERVAL '3 days',NOW()+INTERVAL '4 days',NULL,NULL,1),
 ('demo-classified-ended','seed-customer-2','demo-classified-ended-request','Cần bán',
  '[Demo] Chuột có dây đã bán','Tin kiểm thử trạng thái đã kết thúc.','Liên hệ tài khoản demo 02',
  NOW()-INTERVAL '4 days',NOW()-INTERVAL '2 days',NOW()+INTERVAL '3 days',NOW()-INTERVAL '2 days',NULL,2),
 ('demo-classified-expired','seed-customer-3','demo-classified-expired-request','Cần mua',
  '[Demo] Tìm cáp sạc đã hết hạn','Tin kiểm thử thao tác đăng lại sau khi hết hạn.','Liên hệ tài khoản demo 03',
  NOW()-INTERVAL '9 days',NOW()-INTERVAL '9 days',NOW()-INTERVAL '2 days',NULL,NULL,1),
 ('demo-classified-removed','seed-customer-3','demo-classified-removed-request','Tặng đồ',
  '[Demo] Tin tặng khay hồ sơ đã bị gỡ','Tin kiểm thử lịch sử kiểm duyệt và khôi phục.','Liên hệ tài khoản demo 03',
  NOW()-INTERVAL '2 days',NOW()-INTERVAL '6 hours',NOW()+INTERVAL '5 days',NULL,NOW()-INTERVAL '6 hours',2);

INSERT INTO "ClassifiedReport" ("postId","reporterId","reason","createdAt","hiddenAt") VALUES
 ('demo-classified-swap','seed-customer-2','Thông tin không chính xác',NOW()-INTERVAL '12 hours',NOW()-INTERVAL '12 hours'),
 ('demo-classified-removed','seed-customer-1','Tin trùng lặp',NOW()-INTERVAL '8 hours',NOW()-INTERVAL '8 hours');

INSERT INTO "AuditLog" ("id","staffId","action","createdAt") VALUES
 ('demo-classified-remove-audit','seed-staff-1','CLASSIFIED_REMOVED:demo-classified-removed',NOW()-INTERVAL '6 hours');

-- Office board social demo: community posts with hashtags, likes and replies from the seeded customers.
INSERT INTO "ClassifiedPost" (
  "id","ownerId","requestId","type","title","body","contact","detail",
  "createdAt","updatedAt","expiresAt","endedAt","deletedAt","version"
) VALUES
 ('demo-classified-music','seed-customer-2','demo-classified-music-request','Âm nhạc',
  '[Demo] Kèo hát acoustic chiều thứ Sáu','Phòng họp nhỏ tầng 5 sau 17h30, ai chơi guitar hoặc cajon thì rủ luôn nhé! #acoustic #chieuthusau','Nhắn trong bình luận','17h30 thứ Sáu · Phòng họp nhỏ tầng 5',
  NOW()-INTERVAL '3 hours',NOW()-INTERVAL '3 hours',NOW()+INTERVAL '6 days 21 hours',NULL,NULL,1),
 ('demo-classified-food','seed-customer-3','demo-classified-food-request','Ăn uống',
  '[Demo] Rủ gọi chung bánh tráng trộn','Đặt chung 10 phần để được freeship, chốt đơn lúc 15h. #goichung #anvat','Nhắn trong bình luận','Chốt đơn 15h · Pantry tầng 3',
  NOW()-INTERVAL '2 hours',NOW()-INTERVAL '2 hours',NOW()+INTERVAL '6 days 22 hours',NULL,NULL,1),
 ('demo-classified-share','seed-customer-1','demo-classified-share-request','Chia sẻ',
  '[Demo] Mẹo gom đơn DOP cho cả phòng','Dùng Đặt nhóm để chia hóa đơn, khỏi ngồi tính tiền từng người. #datnhom #meohay','Nhắn trong bình luận',NULL,
  NOW()-INTERVAL '1 day',NOW()-INTERVAL '1 day',NOW()+INTERVAL '6 days',NULL,NULL,1),
 ('demo-classified-lost','seed-customer-3','demo-classified-lost-request','Tìm đồ thất lạc',
  '[Demo] Nhặt được thẻ xe màu xanh','Thẻ xe tầng hầm B1, đang để ở bàn lễ tân tầng 1. #thatlac','Lễ tân tầng 1','Hầm B1, đang để ở lễ tân tầng 1',
  NOW()-INTERVAL '5 hours',NOW()-INTERVAL '5 hours',NOW()+INTERVAL '6 days 19 hours',NULL,NULL,1);

INSERT INTO "ClassifiedLike" ("postId","customerId","reaction","createdAt") VALUES
 ('demo-classified-music','seed-customer-1','heart',NOW()-INTERVAL '2 hours'),
 ('demo-classified-music','seed-customer-3','wow',NOW()-INTERVAL '90 minutes'),
 ('demo-classified-food','seed-customer-1','haha',NOW()-INTERVAL '80 minutes'),
 ('demo-classified-food','seed-customer-2','heart',NOW()-INTERVAL '70 minutes'),
 ('demo-classified-share','seed-customer-2','heart',NOW()-INTERVAL '20 hours'),
 ('demo-classified-share','seed-customer-3','heart',NOW()-INTERVAL '18 hours'),
 ('demo-classified-gift','seed-customer-2','heart',NOW()-INTERVAL '2 days'),
 ('demo-classified-lost','seed-customer-1','sad',NOW()-INTERVAL '4 hours');

INSERT INTO "ClassifiedComment" ("id","postId","authorId","body","parentId","createdAt") VALUES
 ('demo-classified-comment-1','demo-classified-music','seed-customer-1','Mình mang guitar, mấy giờ bắt đầu vậy?',NULL,NOW()-INTERVAL '2 hours'),
 ('demo-classified-comment-2','demo-classified-music','seed-customer-2','17h30 nhé, mình lo phòng họp.','demo-classified-comment-1',NOW()-INTERVAL '110 minutes'),
 ('demo-classified-comment-3','demo-classified-food','seed-customer-1','Cho mình 2 phần, ít cay.',NULL,NOW()-INTERVAL '75 minutes'),
 ('demo-classified-comment-4','demo-classified-share','seed-customer-3','Dùng thử rồi, tiện thật.',NULL,NOW()-INTERVAL '17 hours');

INSERT INTO "ClassifiedCommentLike" ("commentId","customerId","createdAt") VALUES
 ('demo-classified-comment-1','seed-customer-2',NOW()-INTERVAL '100 minutes'),
 ('demo-classified-comment-3','seed-customer-3',NOW()-INTERVAL '60 minutes'),
 ('demo-classified-comment-4','seed-customer-1',NOW()-INTERVAL '16 hours');

-- BEGIN PREPAID_CARD_DEMO_DML
-- Demo offers only. Do not create paid purchases or card credit as fixture side effects.
INSERT INTO "PrepaidPlan" ("id","name","faceValue","price","active")
SELECT seed.id, seed.name, seed.face, seed.price, true
FROM (VALUES
  ('demo-prepaid-100','Thẻ trả trước 100.000đ',100000,100000),
  ('demo-prepaid-200','Thẻ trả trước 200.000đ',200000,190000),
  ('demo-prepaid-300','Thẻ trả trước 300.000đ',300000,280000),
  ('demo-prepaid-500-v2','Thẻ trả trước 500.000đ',500000,470000),
  ('demo-prepaid-1000-v2','Thẻ trả trước 1.000.000đ',1000000,950000)
) AS seed(id,name,face,price)
WHERE NOT EXISTS (SELECT 1 FROM "PrepaidPlan" p WHERE p."faceValue"=seed.face)
ON CONFLICT ("id") DO NOTHING;
-- END PREPAID_CARD_DEMO_DML

-- Presentation defaults. Never reset an existing administrator preference.
INSERT INTO public."StorefrontSettings" ("id") VALUES (1) ON CONFLICT ("id") DO NOTHING;
