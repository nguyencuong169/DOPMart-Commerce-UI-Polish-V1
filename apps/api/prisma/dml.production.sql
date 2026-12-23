-- ============================================================================
-- DOP Mart Production Seed DML (Pilot Product Catalog — 16 Active SKUs)
-- Shared Schema: apps/api/prisma/ddl.sql
-- Scope: Categories, Initial Admin Staff, 16 Products (from 3 pilot orders,
--        excluding crossed-out SKUs 51029 & 03507), ProductUnits, Opening
--        StockReceipt, Inventory & StockMovement.
-- Intentionally omitted: Vouchers (Promotion), Combos, Demo Orders/Customers.
-- ============================================================================

-- 1. Categories (standard storefront taxonomy)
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

-- 2. Initial Super Admin Staff (password hash injected securely by db-setup-production.ts)
INSERT INTO "Staff" ("id", "email", "name", "role", "passwordHash", "active")
SELECT
  'prod-staff-admin',
  COALESCE(NULLIF(current_setting('dopmart.prod_admin_email', true), ''), 'admin@dopmart.vn'),
  'Quản trị viên DOP Mart',
  'SUPER_ADMIN',
  current_setting('dopmart.prod_admin_password_hash', true),
  true
ON CONFLICT ("email") DO NOTHING;

-- 3. Active Production Products (16 SKUs from 3 pilot orders)
-- Pricing convention: costPrice = actual unit purchase price from supplier receipt;
-- selling price = round_nearest_100(costPrice * 1.15) (existing DOP Mart SKUs keep catalog price).
-- For multi-unit milk (sku-07156), baseUnit = Hộp 180ml (costPrice = 8,750đ/hộp = 35,000đ/lốc 4).
INSERT INTO "Product" (
  "id", "name", "unit", "brand", "origin", "shelfLife",
  "calories", "sugar", "sodium", "protein",
  "category", "badge", "desc", "price", "costPrice", "costKnown",
  "target", "imagePath", "oldPrice", "isNew", "isFeatured", "active",
  "variantGroup", "variantLabel", "baseUnit", "partnerStoreId"
) VALUES
  -- Đồ uống (1 SKU — multi-unit: Hộp 180ml & Lốc 4 hộp)
  ('sku-07156', 'TH true MILK Hilo tự nhiên', 'Hộp 180ml', 'TH true Milk', 'Việt Nam', '6 tháng', '', '', '', '',
   'drinks', 'Mới', 'Sữa tươi tiệt trùng TH true Milk Hilo giàu canxi, ít béo, không lactose vị tự nhiên hộp 180ml.',
   10500, 8750, true, 12, 'uploads/products/sku-07156/packshot.webp', NULL, true, false, true,
   NULL, NULL, 'Hộp 180ml', NULL),

  -- Snack & Đậu phộng da cá (7 SKUs)
  ('sku-54590', 'Oishi Pillows Cookies Vani', 'Gói 80g', 'Oishi', 'Việt Nam', '6 tháng', '', '', '', '',
   'snacks', 'Mới', 'Bánh snack Oishi Pillows giòn xốp nhân kem cookies và vani thơm béo gói 80g.',
   12500, 10900, true, 10, 'uploads/products/sku-54590/packshot.webp', NULL, true, false, true,
   'oishi-pillows-80g', 'Cookies Vani', 'Gói 80g', NULL),

  ('sku-44171', 'Oishi Pillows sữa', 'Gói 80g', 'Oishi', 'Việt Nam', '6 tháng', '', '', '', '',
   'snacks', 'Mới', 'Bánh snack Oishi Pillows giòn rụm nhân kem sữa dừa béo ngậy gói 80g.',
   12500, 10900, true, 10, 'uploads/products/sku-44171/packshot.webp', NULL, true, false, true,
   'oishi-pillows-80g', 'Sữa', 'Gói 80g', NULL),

  ('sku-64384', 'Đậu phộng Pinattsu da cá BBQ cay', 'Gói 75g', 'Oishi Pinattsu', 'Việt Nam', '6 tháng', '', '', '', '',
   'snacks', '', 'Đậu phộng da cá Oishi Pinattsu giòn rụm vị BBQ cay đậm đà gói 75g.',
   10200, 8900, true, 10, 'uploads/products/sku-64384/packshot.webp', 12100, false, false, true,
   'pinattsu-75g', 'BBQ cay', 'Gói 75g', NULL),

  ('sku-23732', 'Đậu phộng Pinattsu da cá vị cốt dừa', 'Gói 75g', 'Oishi Pinattsu', 'Việt Nam', '6 tháng', '', '', '', '',
   'snacks', '', 'Đậu phộng da cá Oishi Pinattsu giòn bùi vị nước cốt dừa thơm béo gói 75g.',
   10200, 8900, true, 10, 'uploads/products/sku-23732/packshot.webp', 12100, false, false, true,
   'pinattsu-75g', 'Cốt dừa', 'Gói 75g', NULL),

  ('sku-22331', 'Đậu phộng da cá Poca vị phô mai', 'Gói 68g', 'Poca', 'Việt Nam', '6 tháng', '', '', '', '',
   'snacks', '', 'Đậu phộng da cá Poca giòn tan phủ lớp gia vị phô mai thơm béo gói 68g.',
   11600, 10100, true, 10, 'uploads/products/sku-22331/packshot.webp', NULL, false, false, true,
   NULL, NULL, 'Gói 68g', NULL),

  ('sku-24229', 'Snack khoai tây Lay''s tôm càng đút lò phô mai', 'Gói 53g', 'Lay''s', 'Việt Nam', '6 tháng', '', '', '', '',
   'snacks', 'Mới', 'Snack khoai tây lát mỏng Lay''s vị tôm càng đút lò phô mai tan chảy gói 53g.',
   12200, 10600, true, 10, 'uploads/products/sku-24229/packshot.webp', NULL, true, false, true,
   'lays-53g', 'Tôm càng phô mai', 'Gói 53g', NULL),

  ('sku-21761', 'Snack khoai tây Lay''s Wavy thăn bò nướng Texas', 'Gói 53g', 'Lay''s', 'Việt Nam', '6 tháng', '', '', '', '',
   'snacks', 'Mới', 'Snack khoai tây gợn sóng Lay''s Wavy đậm đà vị thăn bò nướng Texas gói 53g.',
   12200, 10600, true, 10, 'uploads/products/sku-21761/packshot.webp', NULL, true, false, true,
   'lays-53g', 'Thăn bò nướng Texas', 'Gói 53g', NULL),

  -- Mì & Ăn liền (3 SKUs)
  ('sku-52719', 'Mì ly Vifon lẩu thái tôm', 'Ly 60g', 'Vifon', 'Việt Nam', '6 tháng', '', '', '', '',
   'noodles', '', 'Mì ly ăn liền Vifon hương vị lẩu thái tôm chua cay đậm đà tiện lợi ly 60g.',
   9800, 8500, true, 12, 'uploads/products/sku-52719/packshot.webp', 11600, false, false, true,
   'vifon-lau-thai-60g', 'Lẩu thái tôm', 'Ly 60g', NULL),

  ('sku-52023', 'Mì ly Vifon lẩu thái tomyum', 'Ly 60g', 'Vifon', 'Việt Nam', '6 tháng', '', '', '', '',
   'noodles', '', 'Mì ly ăn liền Vifon vị lẩu thái Tomyum cay nồng thơm sả chanh ly 60g.',
   9800, 8500, true, 12, 'uploads/products/sku-52023/packshot.webp', 11600, false, false, true,
   'vifon-lau-thai-60g', 'Lẩu thái Tomyum', 'Ly 60g', NULL),

  ('sku-51138', 'Mì ly Handy Hảo Hảo tôm chua cay', 'Ly 67g', 'Acecook Hảo Hảo', 'Việt Nam', '5 tháng', '', '', '', '',
   'noodles', '', 'Mì ly Handy Hảo Hảo hương vị tôm chua cay quốc dân tiện lợi dùng ngay sau 3 phút ly 67g.',
   10400, 9000, true, 15, 'uploads/products/sku-51138/packshot.webp', NULL, false, true, true,
   NULL, NULL, 'Ly 67g', NULL),

  -- Bánh kẹo & Kẹo gum (5 SKUs)
  ('sku-27591', 'Socola sữa lúa mạch viên Milo', 'Gói 67.5g', 'Nestlé Milo', 'Thái Lan', '12 tháng', '', '', '', '',
   'candy', 'Mới', 'Socola sữa lúa mạch viên Nestlé Milo Activ-Go Choco Cube gói 67.5g (25 viên x 2.7g).',
   29300, 25500, true, 8, 'uploads/products/sku-27591/packshot.webp', 37100, true, false, true,
   NULL, NULL, 'Gói 67.5g', NULL),

  ('sku-00358', 'Lotte Xylitol chanh bạc hà hũ lớn', 'Hũ 130.5g', 'Lotte Xylitol', 'Việt Nam', '18 tháng', '', '', '', '',
   'candy', '', 'Kẹo gum không đường Lotte Xylitol hương chanh bạc hà (Lime Mint) hũ lớn tiết kiệm 130.5g.',
   55200, 48000, true, 6, 'uploads/products/sku-00358/studio-product.webp', 62700, false, false, true,
   'xylitol-lime-mint', 'Hũ 130.5g', 'Hũ 130.5g', NULL),

  ('sku-00341', 'Lotte Xylitol chanh bạc hà', 'Hũ 55.1g', 'Lotte Xylitol', 'Việt Nam', '18 tháng', '', '', '', '',
   'candy', '', 'Kẹo gum không đường Lotte Xylitol hương chanh bạc hà the mát hũ 55.1g.',
   30600, 26600, true, 6, 'uploads/products/sku-00341/studio-product.webp', NULL, false, false, true,
   'xylitol-lime-mint', 'Hũ 55.1g', 'Hũ 55.1g', NULL),

  ('sku-80022', 'Cool Air bạc hà khuynh diệp', 'Hũ 55.4g', 'Cool Air', 'Thái Lan / Việt Nam', '18 tháng', '', '', '', '',
   'candy', '', 'Kẹo gum Cool Air bạc hà khuynh diệp thông cổ mát họng hũ 55.4g.',
   29000, 25200, true, 6, 'uploads/products/sku-80022/studio-product.webp', NULL, false, false, true,
   NULL, NULL, 'Hũ 55.4g', NULL),

  ('sku-20219', 'Lotte Xylitol Cool', 'Hũ 55.1g', 'Lotte Xylitol', 'Việt Nam', '18 tháng', '', '', '', '',
   'candy', '', 'Kẹo gum không đường Lotte Xylitol Cool bạc hà mát lạnh sảng khoái hũ 55.1g.',
   31300, 27200, true, 6, 'uploads/products/sku-20219/studio-product.webp', NULL, false, false, true,
   NULL, NULL, 'Hũ 55.1g', NULL)
ON CONFLICT ("id") DO NOTHING;

-- 4. Product Units (17 rows: 15 single-unit SKUs + 2 units for TH true MILK Hilo 180ml)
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

-- 5. Opening Stock Receipt, Inventory & Stock Movements (exact physical quantities from the 3 orders)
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
ORDER BY CASE WHEN s.id = 'prod-staff-admin' THEN 0 ELSE 1 END, s.id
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
