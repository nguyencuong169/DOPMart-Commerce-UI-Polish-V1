-- ============================================================================
-- DOP Mart Production Seed DML (Pilot Product Catalog — 16 Active SKUs)
-- Shared Schema: apps/api/prisma/ddl.sql
-- Scope:
--   - 7 standard Categories (kept from local catalog taxonomy)
--   - 4 Staff accounts: 1 SUPER_ADMIN (dop_admin) + 3 STORE_MANAGER
--     (Hùng Cường, Tú Anh, Ngọc Ánh)
--   - 3 Customer accounts: CuongNH_user, AnhNTT_user, AnhLTN_user
--   - 16 active Products (from 3 pilot orders, excluding crossed-out 51029 & 03507)
--   - 17 ProductUnits (multi-unit box + 4-pack for TH true MILK Hilo 180ml)
--   - 1 confirmed opening StockReceipt (PN-PROD-OPENING-01) + Inventory + StockMovement
--   - 4 paused opening Combo drafts and 2 disabled Promotion drafts (no activation dates)
-- Intentionally omitted: demo orders, live opening campaigns.
-- ============================================================================

-- 1. Categories (standard storefront taxonomy kept identical to local)
INSERT INTO "Category" ("id", "name", "icon", "sortOrder") VALUES
  ('drinks',  'Đồ uống',      'uploads/categories/drinks.webp',  1),
  ('snacks',  'Snack',        'uploads/categories/snacks.webp',  2),
  ('noodles', 'Mì & Ăn liền', 'uploads/categories/noodles.webp', 3),
  ('candy',   'Bánh kẹo',     'uploads/categories/candy.webp',   4),
  ('dry',     'Đồ khô',       'uploads/categories/dry.webp',     5),
  ('combo',   'Combo',        'uploads/categories/combo.webp',   6),
  ('sale',    'Ưu đãi',       'uploads/categories/sale.webp',    7)
ON CONFLICT ("id") DO UPDATE
SET "name" = EXCLUDED."name",
    "icon" = CASE WHEN "Category"."icon" = '' THEN EXCLUDED."icon" ELSE "Category"."icon" END,
    "sortOrder" = EXCLUDED."sortOrder";

-- 2. Production Staff Accounts (1 SUPER_ADMIN + 3 STORE_MANAGER)
-- Password hashes are generated & injected securely via dopmart.prod_password_hashes by db-setup-production.ts
INSERT INTO "Staff" ("id", "email", "name", "role", "passwordHash", "active")
SELECT
  id,
  email,
  name,
  role,
  current_setting('dopmart.prod_password_hashes', true)::jsonb ->> email,
  active
FROM (VALUES
  ('prod-staff-super',   'dop_admin@dopmart.vn',    'DOP Mart · Quản trị hệ thống', 'SUPER_ADMIN',   true),
  ('prod-staff-cuongnh', 'dop_cuongnh@dopmart.vn',  'Hùng Cường', 'STORE_MANAGER', true),
  ('prod-staff-anhntt',  'dop_anhntt@dopmart.vn',   'Tú Anh', 'STORE_MANAGER', true),
  ('prod-staff-anhltn',  'dop_anhltn@dopmart.vn',   'Ngọc Ánh', 'STORE_MANAGER', true)
) AS staff(id, email, name, role, active)
ON CONFLICT ("email") DO NOTHING;

-- 3. Production Pilot Customer Accounts (3 users)
INSERT INTO "Customer" ("id", "email", "name", "passwordHash")
SELECT
  id,
  email,
  name,
  current_setting('dopmart.prod_password_hashes', true)::jsonb ->> email
FROM (VALUES
  ('prod-user-cuongnh', 'cuongnh_user@dopmart.vn', 'CuongNH_user'),
  ('prod-user-anhntt',  'anhntt_user@dopmart.vn',  'AnhNTT_user'),
  ('prod-user-anhltn',  'anhltn_user@dopmart.vn',  'AnhLTN_user')
) AS customer(id, email, name)
ON CONFLICT ("email") DO NOTHING;

-- 4. Active Production Products (16 SKUs from 3 pilot orders)
-- Pricing convention: costPrice = actual unit purchase price from supplier receipt;
-- selling price = round_nearest_100(costPrice * 1.15) (existing DOP Mart SKUs keep catalog price).
-- createdAt uses the canonical DB default; new/featured are derived from actual dates and sales.
-- For multi-unit milk (sku-07156), baseUnit = Hộp 180ml (costPrice = 8,750đ/hộp = 35,000đ/lốc 4).
INSERT INTO "Product" (
  "id", "name", "unit", "brand", "origin", "shelfLife",
  "calories", "sugar", "sodium", "protein",
  "category", "badge", "desc", "price", "costPrice", "costKnown",
  "target", "imagePath", "oldPrice", "active",
  "variantGroup", "variantLabel", "baseUnit", "partnerStoreId"
) VALUES
  -- Đồ uống (1 SKU — multi-unit: Hộp 180ml & Lốc 4 hộp)
  ('sku-07156', 'TH true MILK Hilo tự nhiên', 'Hộp 180ml', 'TH true Milk', 'Việt Nam', '6 tháng', '', '', '', '',
   'drinks', 'Mới', 'Sữa tươi tiệt trùng TH true Milk Hilo giàu canxi, ít béo, không lactose vị tự nhiên hộp 180ml.',
   10500, 8750, true, 4, 'uploads/products/sku-07156/packshot.webp', NULL, true,
   NULL, NULL, 'Hộp 180ml', NULL),

  -- Snack & Đậu phộng da cá (7 SKUs)
  ('sku-54590', 'Oishi Pillows Cookies Vani', 'Gói 80g', 'Oishi', 'Việt Nam', '6 tháng', '', '', '', '',
   'snacks', 'Mới', 'Bánh snack Oishi Pillows giòn xốp nhân kem cookies và vani thơm béo gói 80g.',
   12500, 10900, true, 4, 'uploads/products/sku-54590/packshot.webp', NULL, true,
   'oishi-pillows-80g', 'Cookies Vani', 'Gói 80g', NULL),

  ('sku-44171', 'Oishi Pillows sữa', 'Gói 80g', 'Oishi', 'Việt Nam', '6 tháng', '', '', '', '',
   'snacks', 'Mới', 'Bánh snack Oishi Pillows giòn rụm nhân kem sữa dừa béo ngậy gói 80g.',
   12500, 10900, true, 4, 'uploads/products/sku-44171/packshot.webp', NULL, true,
   'oishi-pillows-80g', 'Sữa', 'Gói 80g', NULL),

  ('sku-64384', 'Đậu phộng Pinattsu da cá BBQ cay', 'Gói 75g', 'Oishi Pinattsu', 'Việt Nam', '6 tháng', '', '', '', '',
   'snacks', '', 'Đậu phộng da cá Oishi Pinattsu giòn rụm vị BBQ cay đậm đà gói 75g.',
   10200, 8900, true, 3, 'uploads/products/sku-64384/packshot.webp', 12100, true,
   'pinattsu-75g', 'BBQ cay', 'Gói 75g', NULL),

  ('sku-23732', 'Đậu phộng Pinattsu da cá vị cốt dừa', 'Gói 75g', 'Oishi Pinattsu', 'Việt Nam', '6 tháng', '', '', '', '',
   'snacks', '', 'Đậu phộng da cá Oishi Pinattsu giòn bùi vị nước cốt dừa thơm béo gói 75g.',
   10200, 8900, true, 3, 'uploads/products/sku-23732/packshot.webp', 12100, true,
   'pinattsu-75g', 'Cốt dừa', 'Gói 75g', NULL),

  ('sku-22331', 'Đậu phộng da cá Poca vị phô mai', 'Gói 68g', 'Poca', 'Việt Nam', '6 tháng', '', '', '', '',
   'snacks', '', 'Đậu phộng da cá Poca giòn tan phủ lớp gia vị phô mai thơm béo gói 68g.',
   11600, 10100, true, 4, 'uploads/products/sku-22331/packshot.webp', NULL, true,
   NULL, NULL, 'Gói 68g', NULL),

  ('sku-24229', 'Snack khoai tây Lay''s tôm càng đút lò phô mai', 'Gói 53g', 'Lay''s', 'Việt Nam', '6 tháng', '', '', '', '',
   'snacks', 'Mới', 'Snack khoai tây lát mỏng Lay''s vị tôm càng đút lò phô mai tan chảy gói 53g.',
   12200, 10600, true, 4, 'uploads/products/sku-24229/packshot.webp', NULL, true,
   'lays-53g', 'Tôm càng phô mai', 'Gói 53g', NULL),

  ('sku-21761', 'Snack khoai tây Lay''s Wavy thăn bò nướng Texas', 'Gói 53g', 'Lay''s', 'Việt Nam', '6 tháng', '', '', '', '',
   'snacks', 'Mới', 'Snack khoai tây gợn sóng Lay''s Wavy đậm đà vị thăn bò nướng Texas gói 53g.',
   12200, 10600, true, 4, 'uploads/products/sku-21761/packshot.webp', NULL, true,
   'lays-53g', 'Thăn bò nướng Texas', 'Gói 53g', NULL),

  -- Mì & Ăn liền (3 SKUs)
  ('sku-52719', 'Mì ly Vifon lẩu thái tôm', 'Ly 60g', 'Vifon', 'Việt Nam', '6 tháng', '', '', '', '',
   'noodles', '', 'Mì ly ăn liền Vifon hương vị lẩu thái tôm chua cay đậm đà tiện lợi ly 60g.',
   9800, 8500, true, 4, 'uploads/products/sku-52719/packshot.webp', 11600, true,
   'vifon-lau-thai-60g', 'Lẩu thái tôm', 'Ly 60g', NULL),

  ('sku-52023', 'Mì ly Vifon lẩu thái tomyum', 'Ly 60g', 'Vifon', 'Việt Nam', '6 tháng', '', '', '', '',
   'noodles', '', 'Mì ly ăn liền Vifon vị lẩu thái Tomyum cay nồng thơm sả chanh ly 60g.',
   9800, 8500, true, 4, 'uploads/products/sku-52023/packshot.webp', 11600, true,
   'vifon-lau-thai-60g', 'Lẩu thái Tomyum', 'Ly 60g', NULL),

  ('sku-51138', 'Mì ly Handy Hảo Hảo tôm chua cay', 'Ly 67g', 'Acecook Hảo Hảo', 'Việt Nam', '5 tháng', '', '', '', '',
   'noodles', '', 'Mì ly Handy Hảo Hảo hương vị tôm chua cay quốc dân tiện lợi dùng ngay sau 3 phút ly 67g.',
   10400, 9000, true, 4, 'uploads/products/sku-51138/packshot.webp', NULL, true,
   NULL, NULL, 'Ly 67g', NULL),

  -- Bánh kẹo & Kẹo gum (5 SKUs)
  ('sku-27591', 'Socola sữa lúa mạch viên Milo', 'Gói 67.5g', 'Nestlé Milo', 'Thái Lan', '12 tháng', '', '', '', '',
   'candy', 'Mới', 'Socola sữa lúa mạch viên Nestlé Milo Activ-Go Choco Cube gói 67.5g (25 viên x 2.7g).',
   29300, 25500, true, 1, 'uploads/products/sku-27591/packshot.webp', 37100, true,
   NULL, NULL, 'Gói 67.5g', NULL),

  ('sku-00358', 'Lotte Xylitol chanh bạc hà hũ lớn', 'Hũ 130.5g', 'Lotte Xylitol', 'Việt Nam', '18 tháng', '', '', '', '',
   'candy', '', 'Kẹo gum không đường Lotte Xylitol hương chanh bạc hà (Lime Mint) hũ lớn tiết kiệm 130.5g.',
   55200, 48000, true, 1, 'uploads/products/sku-00358/studio-product.webp', 62700, true,
   'xylitol-lime-mint', 'Hũ 130.5g', 'Hũ 130.5g', NULL),

  ('sku-00341', 'Lotte Xylitol chanh bạc hà', 'Hũ 55.1g', 'Lotte Xylitol', 'Việt Nam', '18 tháng', '', '', '', '',
   'candy', '', 'Kẹo gum không đường Lotte Xylitol hương chanh bạc hà the mát hũ 55.1g.',
   30600, 26600, true, 2, 'uploads/products/sku-00341/studio-product.webp', NULL, true,
   'xylitol-lime-mint', 'Hũ 55.1g', 'Hũ 55.1g', NULL),

  ('sku-80022', 'Cool Air bạc hà khuynh diệp', 'Hũ 55.4g', 'Cool Air', 'Thái Lan / Việt Nam', '18 tháng', '', '', '', '',
   'candy', '', 'Kẹo gum Cool Air bạc hà khuynh diệp thông cổ mát họng hũ 55.4g.',
   29000, 25200, true, 2, 'uploads/products/sku-80022/studio-product.webp', NULL, true,
   NULL, NULL, 'Hũ 55.4g', NULL),

  ('sku-20219', 'Lotte Xylitol Cool', 'Hũ 55.1g', 'Lotte Xylitol', 'Việt Nam', '18 tháng', '', '', '', '',
   'candy', '', 'Kẹo gum không đường Lotte Xylitol Cool bạc hà mát lạnh sảng khoái hũ 55.1g.',
   31300, 27200, true, 2, 'uploads/products/sku-20219/studio-product.webp', NULL, true,
   NULL, NULL, 'Hũ 55.1g', NULL)
ON CONFLICT ("id") DO NOTHING;

-- 5. Product Units (17 rows: 15 single-unit SKUs + 2 units for TH true MILK Hilo 180ml)
INSERT INTO "ProductUnit" (
  "id", "productId", "name", "multiplier", "price", "oldPrice", "imagePath", "isDefault", "sortOrder"
) VALUES
  ('unit-07156-box',  'sku-07156', 'Hộp 180ml', 1, 10500, NULL, 'uploads/products/sku-07156/box.webp',      true,  0),
  ('unit-07156-pack', 'sku-07156', 'Lốc 4 hộp', 4, 40300, NULL, 'uploads/products/sku-07156/packshot.webp', false, 1)
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "ProductUnit" (
  "id", "productId", "name", "multiplier", "price", "oldPrice", "imagePath", "isDefault", "sortOrder"
)
SELECT
  'unit-' || p.id || '-single',
  p.id,
  p.unit,
  1,
  p.price,
  p."oldPrice",
  p."imagePath",
  true,
  0
FROM "Product" p
WHERE NOT EXISTS (
  SELECT 1 FROM "ProductUnit" u WHERE u."productId" = p.id
)
ON CONFLICT ("id") DO NOTHING;

-- Sync Product baseUnit/unit/price with default multiplier=1 unit (matches API invariant)
UPDATE "Product" p
SET "baseUnit" = u.name,
    "unit" = u.name,
    "price" = u.price,
    "oldPrice" = u."oldPrice"
FROM "ProductUnit" u
WHERE u."productId" = p.id AND u.multiplier = 1;

-- 6. Opening Stock Receipt, Inventory & Stock Movements (exact physical quantities from the 3 orders)
-- Includes 0đ promo bonus units so physical warehouse stock matches actual units received.
-- For sku-07156 (TH true Milk Hilo): 2 lốc x 4 hộp = 8 hộp (base unit).
INSERT INTO "StockReceipt" (
  "id", "reference", "supplierName", "notes", "status", "createdBy", "createdAt", "confirmedAt"
)
SELECT
  'rcpt-prod-opening-01',
  'PN-PROD-OPENING-01',
  'WinMart',
  'Nhập tồn đầu kỳ vận hành thử từ 3 đơn hàng khởi tạo (16 SKU, đã bao gồm hàng tặng kèm 0đ; loại trừ 2 SKU gạch chéo 51029 & 03507).',
  'CONFIRMED',
  s.id,
  NOW(),
  NOW()
FROM "Staff" s
ORDER BY CASE WHEN s.id = 'prod-staff-super' THEN 0 ELSE 1 END, s.id
LIMIT 1
ON CONFLICT ("id") DO NOTHING;

WITH opening(sku, qty, unit_name) AS (
  VALUES
    ('sku-54590',  8, 'Gói 80g'),   -- 6 mua + 2 tặng 0đ
    ('sku-44171',  4, 'Gói 80g'),   -- 3 mua + 1 tặng 0đ
    ('sku-64384',  3, 'Gói 75g'),
    ('sku-23732',  3, 'Gói 75g'),
    ('sku-22331',  4, 'Gói 68g'),   -- 3 mua + 1 tặng 0đ
    ('sku-24229',  4, 'Gói 53g'),   -- 3 mua + 1 tặng 0đ
    ('sku-21761',  4, 'Gói 53g'),   -- 3 mua + 1 tặng 0đ
    ('sku-52719',  5, 'Ly 60g'),
    ('sku-52023',  5, 'Ly 60g'),
    ('sku-51138', 10, 'Ly 67g'),
    ('sku-27591',  1, 'Gói 67.5g'),
    ('sku-00358',  1, 'Hũ 130.5g'),
    ('sku-00341',  2, 'Hũ 55.1g'),
    ('sku-80022',  2, 'Hũ 55.4g'),
    ('sku-20219',  2, 'Hũ 55.1g'),
    ('sku-07156',  8, 'Hộp 180ml')  -- 2 lốc x 4 hộp
),
inserted_inv AS (
  INSERT INTO "Inventory" ("productId", "quantity", "reservedQuantity", "updatedAt")
  SELECT sku, qty, 0, NOW() FROM opening
  ON CONFLICT ("productId") DO NOTHING
  RETURNING "productId", "quantity"
),
receipt_lines AS (
  INSERT INTO "StockReceiptItem" ("id", "receiptId", "productId", "quantity", "unitCost", "multiplier", "unitName")
  SELECT
    'sri-prod-' || i."productId",
    'rcpt-prod-opening-01',
    i."productId",
    i."quantity",
    p."costPrice",
    1,
    o.unit_name
  FROM inserted_inv i
  JOIN "Product" p ON p.id = i."productId"
  JOIN opening o ON o.sku = i."productId"
  ON CONFLICT ("receiptId", "productId") DO NOTHING
  RETURNING "productId", "quantity", "receiptId"
)
INSERT INTO "StockMovement" ("id", "productId", "delta", "reason", "staffId", "receiptId", "createdAt")
SELECT
  'sm-prod-' || l."productId",
  l."productId",
  l."quantity",
  'OPENING_STOCK_RECEIPT',
  r."createdBy",
  r.id,
  r."confirmedAt"
FROM receipt_lines l
JOIN "StockReceipt" r ON r.id = l."receiptId"
ON CONFLICT ("id") DO NOTHING;

-- BEGIN OPENING_OFFERS_PRODUCTION_DML
-- Drafts only. Admin sets the launch window and enables selling explicitly.
-- The manifest is also read by production sync; its prices describe the pilot
-- baseline. For current catalog prices recompute from real smallest default units.
-- Never modify an existing offer or restore items to an edited/archived combo.
WITH seed AS (
  SELECT $opening_offers$
{"combos":[
  {"id":"prod-opening-sua-banh","code":"CB-KT-SUA-BANH","name":"Sữa & bánh","desc":"Khai trương: TH true MILK Hilo + Oishi Pillows Cookies Vani.","status":"paused","quantityLimit":3,"quantitySold":0,"startDate":null,"endDate":null,"dailyHours":null,"comboPrice":21850,"discountPct":5,"isActive":true},
  {"id":"prod-opening-mi-snack","code":"CB-KT-MI-SNACK","name":"Mì & snack","desc":"Khai trương: Handy Hảo Hảo + Lay's tôm càng phô mai.","status":"paused","quantityLimit":3,"quantitySold":0,"startDate":null,"endDate":null,"dailyHours":null,"comboPrice":21470,"discountPct":5,"isActive":true},
  {"id":"prod-opening-bua-xe","code":"CB-KT-BUA-XE","name":"Bữa xế","desc":"Khai trương: Vifon Tomyum + Oishi Pillows sữa + Pinattsu cốt dừa.","status":"paused","quantityLimit":2,"quantitySold":0,"startDate":null,"endDate":null,"dailyHours":null,"comboPrice":30875,"discountPct":5,"isActive":true},
  {"id":"prod-opening-team-snack","code":"CB-KT-TEAM-SNACK","name":"Team snack","desc":"Khai trương: 2 vị Oishi Pillows + 2 vị Lay's.","status":"paused","quantityLimit":1,"quantitySold":0,"startDate":null,"endDate":null,"dailyHours":null,"comboPrice":46930,"discountPct":5,"isActive":true},
  {"id":"prod-opening-nhai-moi-mieng","code":"CB-KT-NHAI-MOI-MIENG","name":"Nhai mỏi miệng","desc":"Khai trương: Pinattsu BBQ cay + Pinattsu cốt dừa + Poca phô mai.","status":"paused","quantityLimit":1,"quantitySold":0,"startDate":null,"endDate":null,"dailyHours":null,"comboPrice":28000,"discountPct":12,"isActive":true}
],
"items":[
  {"id":"ci-prod-opening-sua-banh-sku-07156","comboId":"prod-opening-sua-banh","productId":"sku-07156","qty":1,"discountPct":5},
  {"id":"ci-prod-opening-sua-banh-sku-54590","comboId":"prod-opening-sua-banh","productId":"sku-54590","qty":1,"discountPct":5},
  {"id":"ci-prod-opening-mi-snack-sku-51138","comboId":"prod-opening-mi-snack","productId":"sku-51138","qty":1,"discountPct":5},
  {"id":"ci-prod-opening-mi-snack-sku-24229","comboId":"prod-opening-mi-snack","productId":"sku-24229","qty":1,"discountPct":5},
  {"id":"ci-prod-opening-bua-xe-sku-52023","comboId":"prod-opening-bua-xe","productId":"sku-52023","qty":1,"discountPct":5},
  {"id":"ci-prod-opening-bua-xe-sku-44171","comboId":"prod-opening-bua-xe","productId":"sku-44171","qty":1,"discountPct":5},
  {"id":"ci-prod-opening-bua-xe-sku-23732","comboId":"prod-opening-bua-xe","productId":"sku-23732","qty":1,"discountPct":5},
  {"id":"ci-prod-opening-team-snack-sku-54590","comboId":"prod-opening-team-snack","productId":"sku-54590","qty":1,"discountPct":5},
  {"id":"ci-prod-opening-team-snack-sku-44171","comboId":"prod-opening-team-snack","productId":"sku-44171","qty":1,"discountPct":5},
  {"id":"ci-prod-opening-team-snack-sku-24229","comboId":"prod-opening-team-snack","productId":"sku-24229","qty":1,"discountPct":5},
  {"id":"ci-prod-opening-team-snack-sku-21761","comboId":"prod-opening-team-snack","productId":"sku-21761","qty":1,"discountPct":5},
  {"id":"ci-prod-opening-nhai-moi-mieng-sku-64384","comboId":"prod-opening-nhai-moi-mieng","productId":"sku-64384","qty":1,"discountPct":null},
  {"id":"ci-prod-opening-nhai-moi-mieng-sku-23732","comboId":"prod-opening-nhai-moi-mieng","productId":"sku-23732","qty":1,"discountPct":null},
  {"id":"ci-prod-opening-nhai-moi-mieng-sku-22331","comboId":"prod-opening-nhai-moi-mieng","productId":"sku-22331","qty":1,"discountPct":null}
],
"promotions":[
  {"id":"prod-opening-voucher5","code":"KHAITRUONG5","kind":"percent","value":5,"minimum":30000,"quantityLimit":10,"active":false,"startsAt":null,"endsAt":null,"dailyAccountGroup":null,"accountLimit":1},
  {"id":"prod-opening-voucher3k","code":"KHAITRUONG3K","kind":"fixed","value":3000,"minimum":60000,"quantityLimit":5,"active":false,"startsAt":null,"endsAt":null,"dailyAccountGroup":null,"accountLimit":1},
  {"id":"prod-opening-khachmoi39","code":"KHACHMOI39","kind":"fixed","value":4000,"minimum":39000,"quantityLimit":0,"active":false,"startsAt":null,"endsAt":null,"dailyAccountGroup":"dop-opening-3day","accountLimit":0},
  {"id":"prod-opening-khachiu69","code":"KHACHIU69","kind":"fixed","value":9000,"minimum":69000,"quantityLimit":0,"active":false,"startsAt":null,"endsAt":null,"dailyAccountGroup":"dop-opening-3day","accountLimit":0},
  {"id":"prod-opening-thuongde99","code":"THUONGDE99","kind":"fixed","value":14000,"minimum":99000,"quantityLimit":0,"active":false,"startsAt":null,"endsAt":null,"dailyAccountGroup":"dop-opening-3day","accountLimit":0}
]}
$opening_offers$::jsonb AS data
), offers AS (
  SELECT o.* FROM seed, jsonb_to_recordset(data->'combos') AS o(
    id text, code text, name text, "desc" text, status text, "quantityLimit" integer,
    "quantitySold" integer, "startDate" timestamp, "endDate" timestamp, "dailyHours" text,
    "comboPrice" integer, "discountPct" integer, "isActive" boolean)
), components AS (
  SELECT c.* FROM seed, jsonb_to_recordset(data->'items') AS c(
    id text, "comboId" text, "productId" text, qty integer, "discountPct" integer)
), eligible AS (
  SELECT o.id, CASE WHEN current_price.fixed THEN o."comboPrice" ELSE current_price.price END AS price
  FROM offers o
  JOIN LATERAL (
    SELECT sum(round(u.price::numeric * c.qty * (100 - coalesce(c."discountPct",0)) / 100)) AS price,
           sum(u.price::numeric*c.qty) AS gross, bool_and(c."discountPct" IS NULL) AS fixed, count(*) AS n
    FROM components c
    JOIN "Product" p ON p.id = c."productId" AND p.active
      AND p.category <> 'combo' AND p."partnerStoreId" IS NULL
    JOIN LATERAL (
      SELECT price, multiplier FROM "ProductUnit"
      WHERE "productId" = p.id AND ("isDefault" OR multiplier = 1)
      ORDER BY "isDefault" DESC, "sortOrder", id LIMIT 1
    ) u ON u.multiplier = 1 AND u.price > 0
    WHERE c."comboId" = o.id
  ) current_price ON current_price.n = (SELECT count(*) FROM components WHERE "comboId" = o.id)
    AND (CASE WHEN current_price.fixed THEN o."comboPrice" ELSE current_price.price END) BETWEEN 1 AND 2000000000
    AND (NOT current_price.fixed OR current_price.gross > o."comboPrice")
), inserted AS (
  INSERT INTO "Combo" (id, code, name, "desc", status, "quantityLimit", "quantitySold",
    "startDate", "endDate", "dailyHours", "comboPrice", "discountPct", "isActive")
  SELECT o.id, o.code, o.name, o."desc", o.status, o."quantityLimit", o."quantitySold",
    o."startDate", o."endDate", o."dailyHours", e.price::integer, o."discountPct", o."isActive"
  FROM offers o JOIN eligible e ON e.id = o.id
  WHERE NOT EXISTS (SELECT 1 FROM "AuditLog" a WHERE a.id = 'audit-opening-seed-' || o.id
    OR a.action = 'OPENING_OFFER_SEEDED:' || o.id)
  ON CONFLICT DO NOTHING RETURNING id
), inserted_items AS (
  INSERT INTO "ComboItem" (id, "comboId", "productId", qty, "discountPct")
  SELECT c.id, c."comboId", c."productId", c.qty, c."discountPct"
  FROM components c JOIN inserted i ON i.id = c."comboId"
  RETURNING id
), inserted_promotions AS (
  INSERT INTO "Promotion" (id, code, kind, value, minimum, "quantityLimit", active, "startsAt", "endsAt", "dailyAccountGroup", "accountLimit")
  SELECT v.* FROM seed, jsonb_to_recordset(data->'promotions') AS v(
    id text, code text, kind text, value integer, minimum integer, "quantityLimit" integer,
    active boolean, "startsAt" timestamp, "endsAt" timestamp, "dailyAccountGroup" text, "accountLimit" integer)
  WHERE NOT EXISTS (SELECT 1 FROM "AuditLog" a WHERE a.id = 'audit-opening-seed-' || v.id
    OR a.action IN ('OPENING_OFFER_SEEDED:' || v.id, 'PROMOTION:' || v.code))
    AND NOT EXISTS (SELECT 1 FROM "Order" o WHERE o."promotionCode" = v.code)
  ON CONFLICT DO NOTHING RETURNING id
)
INSERT INTO "AuditLog" (id, action)
SELECT 'audit-opening-seed-' || id, 'OPENING_OFFER_SEEDED:' || id
FROM (SELECT id FROM inserted UNION ALL SELECT id FROM inserted_promotions) created;
-- END OPENING_OFFERS_PRODUCTION_DML

-- BEGIN PREPAID_CARD_PRODUCTION_DML
-- Active default offers. No paid purchases, card credit or sales are seeded.
-- Keep existing prices and other offers. Serialize this block with plan writes.
LOCK TABLE "PrepaidPlan" IN SHARE ROW EXCLUSIVE MODE;
INSERT INTO "PrepaidPlan" ("id","name","faceValue","price","active")
SELECT seed.id, seed.name, seed.face, seed.price, true
FROM (VALUES
  ('prod-prepaid-100','Thẻ trả trước 100.000đ',100000,100000),
  ('prod-prepaid-200','Thẻ trả trước 200.000đ',200000,190000),
  ('prod-prepaid-300','Thẻ trả trước 300.000đ',300000,280000),
  ('prod-prepaid-500-v2','Thẻ trả trước 500.000đ',500000,470000),
  ('prod-prepaid-1000-v2','Thẻ trả trước 1.000.000đ',1000000,950000)
) AS seed(id,name,face,price)
WHERE NOT EXISTS (SELECT 1 FROM "PrepaidPlan" p WHERE p."faceValue"=seed.face)
ON CONFLICT ("id") DO NOTHING;

-- Enable the two legacy production seed drafts. Do not undo a deliberate
-- Admin disable, change prices, or enable a duplicate denomination.
UPDATE "PrepaidPlan" p
SET active = true
WHERE (p.id,p."faceValue") IN (('prod-prepaid-200',200000),('prod-prepaid-300',300000))
  AND NOT p.active
  AND NOT EXISTS (
    SELECT 1 FROM "AuditLog" a WHERE a.action = 'PREPAID_PLAN_ACTIVE:' || p.id || ':false'
  )
  AND NOT EXISTS (
    SELECT 1 FROM "PrepaidPlan" other WHERE other."faceValue"=p."faceValue" AND other.active AND other.id<>p.id
  );
-- END PREPAID_CARD_PRODUCTION_DML

-- Presentation defaults. Never reset an existing administrator preference.
INSERT INTO public."StorefrontSettings" ("id") VALUES (1) ON CONFLICT ("id") DO NOTHING;
