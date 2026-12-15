-- All SQL source files are UTF-8; require UTF-8 client/server communication.
SET client_encoding TO 'UTF8';

-- DOPMart product catalog & opening stock DML (latest WinMart batch)
-- Contains 29 products (88 total units including Buy-XX-Get-YY promo items),
-- weighted-average import cost (costPrice) per base inventory unit, and listed sale prices.
-- Default pack prices stay unchanged; their import cost is divided by 4 (milk/yogurt) or 6 (Red Bull).
-- matching Inventory rows, confirmed opening StockReceipt (PN-WINMART-LATEST-01),
-- StockReceiptItem rows, and opening StockMovement ledger entries.
--
-- Prerequisites:
--   1. apps/api/prisma/ddl.sql and apps/api/prisma/dml.sql have been applied.
--   2. Product images exist under apps/api/uploads/products/sku-*/packshot.webp.
--
-- Safe to re-run (idempotent upsert for Product, Inventory, StockReceiptItem; ON CONFLICT DO NOTHING for ledger rows).
-- Usage:
--   psql -h localhost -U dopmart -d dopmart -v ON_ERROR_STOP=1 --single-transaction -f apps/api/prisma/dml-products.sql

INSERT INTO "Product" (
  "id", "name", "unit", "brand", "origin", "shelfLife",
  "calories", "sugar", "sodium", "protein",
  "category", "badge", "desc", "price", "costPrice", "costKnown",
  "target", "imagePath", "oldPrice", "isNew", "isFeatured", "active"
) VALUES
  -- Đồ uống (drinks — 7 SKUs, 18 units)
  ('sku-00362', 'TH true MILK ít đường', 'Lốc 4 hộp 110ml', 'TH true Milk', 'Việt Nam', '6 tháng', '', '', '', '', 'drinks', 'Mới', 'Sữa tươi tiệt trùng TH true Milk ít đường hộp nhỏ tiện lợi 110ml, lốc 4 hộp.', 27400, 5950, true, 6, 'uploads/products/sku-00362/packshot.webp', NULL, true, false, true),
  ('sku-00058', 'TH true MILK không đường', 'Lốc 4 hộp 180ml', 'TH true Milk', 'Việt Nam', '6 tháng', '', '', '', '', 'drinks', 'Mới', 'Sữa tươi tiệt trùng TH true Milk không đường nguyên chất hộp 180ml, lốc 4 hộp.', 43700, 9500, true, 6, 'uploads/products/sku-00058/packshot.webp', NULL, true, false, true),
  ('sku-00355', 'TH true MILK ít đường', 'Lốc 4 hộp 180ml', 'TH true Milk', 'Việt Nam', '6 tháng', '', '', '', '', 'drinks', 'Mới', 'Sữa tươi tiệt trùng TH true Milk ít đường thanh nhẹ hộp 180ml, lốc 4 hộp.', 43700, 9500, true, 6, 'uploads/products/sku-00355/packshot.webp', NULL, true, false, true),
  ('sku-05823', 'Sữa chua Vinamilk không đường', 'Lốc 4 hộp 100g', 'Vinamilk', 'Việt Nam', '45 ngày', '', '', '', '', 'drinks', 'Mới', 'Sữa chua ăn Vinamilk không đường lên men tự nhiên, mịn mát, lốc 4 hộp x 100g.', 26100, 5675, true, 6, 'uploads/products/sku-05823/packshot.webp', NULL, true, false, true),
  ('sku-13828', 'Sữa chua Vinamilk ít đường', 'Lốc 4 hộp 100g', 'Vinamilk', 'Việt Nam', '45 ngày', '', '', '', '', 'drinks', '', 'Sữa chua ăn Vinamilk ít đường dịu nhẹ, hỗ trợ tiêu hóa, lốc 4 hộp x 100g.', 26100, 5675, true, 6, 'uploads/products/sku-13828/packshot.webp', NULL, false, false, true),
  ('sku-04990', 'Red Bull', 'Lốc 6 lon 250ml', 'Red Bull', 'Thái Lan / Việt Nam', '12 tháng', '', '', '', '', 'drinks', 'Nổi bật', 'Lốc 6 lon nước tăng lực Red Bull 250ml tiếp năng lượng tỉnh táo cho giờ làm việc.', 70700, 10250, true, 6, 'uploads/products/sku-04990/packshot.webp', NULL, false, true, true),
  ('sku-07617', 'Red Bull Extra', 'Lon 250ml', 'Red Bull', 'Việt Nam', '12 tháng', '', '', '', '', 'drinks', 'Nổi bật', 'Nước tăng lực Red Bull Extra lon 250ml giàu vitamin B giúp bừng tỉnh tức thì.', 11200, 9700, true, 12, 'uploads/products/sku-07617/packshot.webp', NULL, false, true, true),

  -- Snack (snacks — 8 SKUs, 28 units)
  ('sku-42276', 'Snack Oishi tôm cay đặc biệt', 'Gói 68g', 'Oishi', 'Việt Nam', '6 tháng', '', '', '', '', 'snacks', 'Nổi bật', 'Snack Oishi Tôm Cay đặc biệt giòn tan, đậm vị tôm cay nồng hấp dẫn.', 8500, 7350, true, 10, 'uploads/products/sku-42276/packshot.webp', NULL, false, true, true),
  ('sku-26078', 'Snack Oishi bắp ngọt', 'Gói 68g', 'Oishi', 'Việt Nam', '6 tháng', '', '', '', '', 'snacks', 'Nổi bật', 'Snack Oishi Bắp ngọt thơm bơ bắp tự nhiên, giòn rụm dễ ăn.', 8500, 7350, true, 10, 'uploads/products/sku-26078/packshot.webp', NULL, false, true, true),
  ('sku-12880', 'Snack Oishi bí đỏ bò nướng', 'Gói 68g', 'Oishi', 'Việt Nam', '6 tháng', '', '', '', '', 'snacks', '', 'Snack Oishi bí đỏ vị bò nướng thơm lừng, giòn xốp đậm đà.', 8100, 7050, true, 10, 'uploads/products/sku-12880/packshot.webp', NULL, false, false, true),
  ('sku-12255', 'Snack Oishi tôm cay', 'Gói 68g', 'Oishi', 'Việt Nam', '6 tháng', '', '', '', '', 'snacks', 'Nổi bật', 'Snack Oishi tôm cay truyền thống giòn ngon, cay nhẹ kích thích vị giác.', 8500, 7350, true, 10, 'uploads/products/sku-12255/packshot.webp', NULL, false, true, true),
  ('sku-26122', 'Snack Oishi phô mai', 'Gói 68g', 'Oishi', 'Việt Nam', '6 tháng', '', '', '', '', 'snacks', '', 'Snack Oishi pho mát miếng béo ngậy, thơm nồng vị phô mai.', 10800, 9400, true, 8, 'uploads/products/sku-26122/packshot.webp', NULL, false, false, true),
  ('sku-29031', 'Marine Boy King tảo biển', 'Gói 56g', 'Orion', 'Việt Nam', '6 tháng', '', '', '', '', 'snacks', '', 'Bánh cá nướng giòn Orion Marine Boy King phủ vị tảo biển nori thơm mặn.', 13900, 12100, true, 8, 'uploads/products/sku-29031/packshot.webp', NULL, false, false, true),
  ('sku-23352', 'Snack Poca bắp xóc bơ', 'Gói 60g', 'Poca', 'Việt Nam', '6 tháng', '', '', '', '', 'snacks', 'Mới', 'Snack Poca bắp ngọt xóc bơ giòn rụm, thơm lừng vị bơ bắp.', 7700, 6733, true, 8, 'uploads/products/sku-23352/packshot.webp', NULL, true, false, true),
  ('sku-24908', 'Snack cua Poca tảo biển', 'Gói 60g', 'Poca', 'Việt Nam', '6 tháng', '', '', '', '', 'snacks', 'Mới', 'Snack hình cua Poca vị tảo biển giòn tan, vui miệng cho giờ nghỉ.', 7600, 6600, true, 8, 'uploads/products/sku-24908/packshot.webp', NULL, true, false, true),

  -- Mì & Ăn liền (noodles — 1 SKU, 5 units)
  ('sku-75708', 'Xúc xích heo Ponnie', 'Gói 4 cây x 70g', 'Ponnie', 'Việt Nam', '4 tháng', '', '', '', '', 'noodles', 'Nổi bật', 'Xúc xích tiệt trùng Ponnie thịt heo thơm ngon ăn liền, gói lớn 4 cây x 70g.', 38300, 33300, true, 8, 'uploads/products/sku-75708/packshot.webp', NULL, false, true, true),

  -- Bánh kẹo (candy — 11 SKUs, 29 units)
  ('sku-03188', 'Kẹo dẻo Zoo Jelly', 'Gói 100g', 'Orion', 'Việt Nam', '12 tháng', '', '', '', '', 'candy', 'Mới', 'Kẹo dẻo Orion Zoo Jelly hình thú ngộ nghĩnh vị trái cây chua ngọt gói 100g.', 10700, 9300, true, 8, 'uploads/products/sku-03188/packshot.webp', NULL, true, false, true),
  ('sku-27976', 'Kẹo dẻo Boom đào', 'Gói 52.5g', 'Orion', 'Việt Nam', '12 tháng', '', '', '', '', 'candy', 'Mới', 'Kẹo dẻo Orion Boom Jelly UP! vị đào thơm ngọt mềm dẻo chứa 30% nước ép.', 10300, 8925, true, 8, 'uploads/products/sku-27976/packshot.webp', NULL, true, false, true),
  ('sku-27990', 'Kẹo dẻo Boom dâu', 'Gói 52.5g', 'Orion', 'Việt Nam', '12 tháng', '', '', '', '', 'candy', 'Mới', 'Kẹo dẻo Orion Boom Jelly UP! vị dâu tây chua ngọt tươi mát gói 52.5g.', 10300, 8925, true, 8, 'uploads/products/sku-27990/packshot.webp', NULL, true, false, true),
  ('sku-27983', 'Kẹo dẻo Boom nho', 'Gói 52.5g', 'Orion', 'Việt Nam', '12 tháng', '', '', '', '', 'candy', 'Mới', 'Kẹo dẻo Orion Boom Jelly UP! vị nho đậm đà thơm dịu gói 52.5g.', 10300, 8925, true, 8, 'uploads/products/sku-27983/packshot.webp', NULL, true, false, true),
  ('sku-26191', 'Bánh gạo Orion An tảo biển', 'Gói 111.3g', 'Orion', 'Việt Nam', '8 tháng', '', '', '', '', 'candy', '', 'Bánh gạo nướng giòn Orion An phủ tảo biển mặn ngọt hài hòa gói 111.3g.', 17700, 15400, true, 6, 'uploads/products/sku-26191/packshot.webp', NULL, false, false, true),
  ('sku-09943', 'Bánh gạo Ichi', 'Gói 100g', 'Ichi', 'Việt Nam', '8 tháng', '', '', '', '', 'candy', '', 'Bánh gạo nướng Nhật Bản Ichi giòn tan vị mật ong nước tương gói 100g.', 22900, 19900, true, 6, 'uploads/products/sku-09943/packshot.webp', NULL, false, false, true),
  ('sku-00341', 'Lotte Xylitol chanh bạc hà', 'Hũ 55.1g', 'Lotte Xylitol', 'Việt Nam', '18 tháng', '', '', '', '', 'candy', '', 'Kẹo gum không đường Lotte Xylitol hương chanh bạc hà the mát hũ 55.1g.', 30600, 26600, true, 6, 'uploads/products/sku-00341/packshot.webp', NULL, false, false, true),
  ('sku-00334', 'Lotte Xylitol việt quất', 'Hũ 55.1g', 'Lotte Xylitol', 'Việt Nam', '18 tháng', '', '', '', '', 'candy', '', 'Kẹo gum không đường Lotte Xylitol hương việt quất thơm mát hũ 55.1g.', 27400, 23800, true, 6, 'uploads/products/sku-00334/packshot.webp', NULL, false, false, true),
  ('sku-00457', 'Lotte Xylitol dâu bạc hà', 'Hũ 55.1g', 'Lotte Xylitol', 'Việt Nam', '18 tháng', '', '', '', '', 'candy', '', 'Kẹo gum không đường Lotte Xylitol hương dâu bạc hà thanh mát hũ 55.1g.', 27400, 23800, true, 6, 'uploads/products/sku-00457/packshot.webp', NULL, false, false, true),
  ('sku-20219', 'Lotte Xylitol Cool', 'Hũ 55.1g', 'Lotte Xylitol', 'Việt Nam', '18 tháng', '', '', '', '', 'candy', '', 'Kẹo gum không đường Lotte Xylitol Cool bạc hà mát lạnh sảng khoái hũ 55.1g.', 27400, 23800, true, 6, 'uploads/products/sku-20219/packshot.webp', NULL, false, false, true),
  ('sku-80022', 'Cool Air bạc hà khuynh diệp', 'Hũ 55.4g', 'Cool Air', 'Thái Lan / Việt Nam', '18 tháng', '', '', '', '', 'candy', '', 'Kẹo gum Cool Air bạc hà khuynh diệp thông cổ mát họng hũ 55.4g.', 29000, 25200, true, 6, 'uploads/products/sku-80022/packshot.webp', NULL, false, false, true),

  -- Đồ khô (dry — 2 SKUs, 8 units)
  ('sku-23291', 'Đậu phộng Poca mực cay', 'Gói 68g', 'Poca', 'Việt Nam', '6 tháng', '', '', '', '', 'dry', 'Nổi bật', 'Đậu phộng da cá Poca giòn rụm phủ vị mực nướng cay đậm đà gói 68g.', 8500, 7425, true, 8, 'uploads/products/sku-23291/packshot.webp', NULL, false, true, true),
  ('sku-22348', 'Đậu phộng Poca cốt dừa', 'Gói 68g', 'Poca', 'Việt Nam', '6 tháng', '', '', '', '', 'dry', 'Mới', 'Đậu phộng da cá Poca thơm béo vị nước cốt dừa giòn bùi gói 68g.', 8500, 7425, true, 8, 'uploads/products/sku-22348/packshot.webp', NULL, true, false, true)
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
  "isNew" = EXCLUDED."isNew",
  "isFeatured" = EXCLUDED."isFeatured",
  "active" = EXCLUDED."active";

INSERT INTO "Inventory" ("productId", "quantity", "reservedQuantity", "updatedAt") VALUES
  ('sku-00362', 2, 0, NOW()),
  ('sku-00058', 2, 0, NOW()),
  ('sku-00355', 2, 0, NOW()),
  ('sku-05823', 1, 0, NOW()),
  ('sku-13828', 3, 0, NOW()),
  ('sku-04990', 2, 0, NOW()),
  ('sku-07617', 6, 0, NOW()),
  ('sku-42276', 4, 0, NOW()),
  ('sku-26078', 4, 0, NOW()),
  ('sku-12880', 4, 0, NOW()),
  ('sku-12255', 4, 0, NOW()),
  ('sku-26122', 3, 0, NOW()),
  ('sku-29031', 3, 0, NOW()),
  ('sku-23352', 3, 0, NOW()),
  ('sku-24908', 3, 0, NOW()),
  ('sku-75708', 5, 0, NOW()),
  ('sku-03188', 4, 0, NOW()),
  ('sku-27976', 4, 0, NOW()),
  ('sku-27990', 4, 0, NOW()),
  ('sku-27983', 4, 0, NOW()),
  ('sku-26191', 2, 0, NOW()),
  ('sku-09943', 2, 0, NOW()),
  ('sku-00341', 2, 0, NOW()),
  ('sku-00334', 2, 0, NOW()),
  ('sku-00457', 2, 0, NOW()),
  ('sku-20219', 2, 0, NOW()),
  ('sku-80022', 1, 0, NOW()),
  ('sku-23291', 4, 0, NOW()),
  ('sku-22348', 4, 0, NOW())
ON CONFLICT ("productId") DO UPDATE SET
  "quantity" = EXCLUDED."quantity",
  "updatedAt" = NOW();

INSERT INTO "StockReceipt" ("id", "reference", "supplierName", "notes", "status", "createdBy", "createdAt", "confirmedAt")
SELECT
  'rcpt-winmart-latest-01',
  'PN-WINMART-LATEST-01',
  'WinMart',
  'Nhập lô hàng mới nhất từ đơn WinMart (29 mặt hàng, 88 đơn vị gồm chính + khuyến mãi tặng kèm, giá vốn bình quân gia quyền).',
  'CONFIRMED',
  s."id",
  NOW(),
  NOW()
FROM "Staff" s
ORDER BY CASE WHEN s."id" = 'seed-staff-1' THEN 0 ELSE 1 END, s."id"
LIMIT 1
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "StockReceiptItem" ("id", "receiptId", "productId", "quantity", "unitCost")
SELECT
  'sri-latest-' || p."id",
  'rcpt-winmart-latest-01',
  p."id",
  i."quantity",
  p."costPrice"
FROM "Product" p
JOIN "Inventory" i ON i."productId" = p."id"
WHERE EXISTS (SELECT 1 FROM "StockReceipt" r WHERE r."id" = 'rcpt-winmart-latest-01')
  AND p."id" IN (
    'sku-00362','sku-00058','sku-00355','sku-05823','sku-13828','sku-04990','sku-07617',
    'sku-42276','sku-26078','sku-12880','sku-12255','sku-26122','sku-29031','sku-23352','sku-24908',
    'sku-75708',
    'sku-03188','sku-27976','sku-27990','sku-27983','sku-26191','sku-09943','sku-00341','sku-00334','sku-00457','sku-20219','sku-80022',
    'sku-23291','sku-22348'
  )
ON CONFLICT ("receiptId", "productId") DO UPDATE SET
  "quantity" = EXCLUDED."quantity",
  "unitCost" = EXCLUDED."unitCost";

INSERT INTO "StockMovement" ("id", "productId", "delta", "reason", "staffId", "receiptId", "createdAt")
SELECT
  'sm-latest-' || p."id",
  p."id",
  i."quantity",
  'OPENING_STOCK_RECEIPT',
  r."createdBy",
  r."id",
  NOW()
FROM "Product" p
JOIN "Inventory" i ON i."productId" = p."id"
JOIN "StockReceipt" r ON r."id" = 'rcpt-winmart-latest-01'
WHERE p."id" IN (
    'sku-00362','sku-00058','sku-00355','sku-05823','sku-13828','sku-04990','sku-07617',
    'sku-42276','sku-26078','sku-12880','sku-12255','sku-26122','sku-29031','sku-23352','sku-24908',
    'sku-75708',
    'sku-03188','sku-27976','sku-27990','sku-27983','sku-26191','sku-09943','sku-00341','sku-00334','sku-00457','sku-20219','sku-80022',
    'sku-23291','sku-22348'
  )
ON CONFLICT ("id") DO NOTHING;

-- Synchronized multi-unit packaging & per-unit studio packshots for drink/dairy SKUs
INSERT INTO "ProductUnit" (
  "id", "productId", "name", "multiplier", "price", "oldPrice", "imagePath", "isDefault", "sortOrder"
) VALUES
  -- sku-00362: TH true Milk ít đường 110ml
  ('unit-00362-box',    'sku-00362', 'Hộp 110ml',     1,   7000,  NULL, 'uploads/products/sku-00362/box.jpg',       false, 0),
  ('unit-00362-pack',   'sku-00362', 'Lốc 4 hộp',     4,  27400,  NULL, 'uploads/products/sku-00362/packshot.webp', true,  1),
  ('unit-00362-carton', 'sku-00362', 'Thùng 48 hộp', 48, 319000,  NULL, 'uploads/products/sku-00362/carton.jpg',    false, 2),

  -- sku-00058: TH true Milk không đường 180ml
  ('unit-00058-box',    'sku-00058', 'Hộp 180ml',     1,  11500,  NULL, 'uploads/products/sku-00058/box.webp',       false, 0),
  ('unit-00058-pack',   'sku-00058', 'Lốc 4 hộp',     4,  43700,  NULL, 'uploads/products/sku-00058/pack.webp',     true,  1),
  ('unit-00058-carton', 'sku-00058', 'Thùng 48 hộp', 48, 505000,  NULL, 'uploads/products/sku-00058/carton.jpg',    false, 2),

  -- sku-00355: TH true Milk ít đường 180ml
  ('unit-00355-box',    'sku-00355', 'Hộp 180ml',     1,  11500,  NULL, 'uploads/products/sku-00355/box.webp',       false, 0),
  ('unit-00355-pack',   'sku-00355', 'Lốc 4 hộp',     4,  43700,  NULL, 'uploads/products/sku-00355/pack.jpg',      true,  1),
  ('unit-00355-carton', 'sku-00355', 'Thùng 48 hộp', 48, 505000,  NULL, 'uploads/products/sku-00355/carton.jpg',    false, 2),

  -- sku-05823: Sữa chua Vinamilk không đường 100g
  ('unit-05823-cup',    'sku-05823', 'Hộp 100g',      1,   7000,  NULL, 'uploads/products/sku-05823/cup.jpg',       false, 0),
  ('unit-05823-pack',   'sku-05823', 'Lốc 4 hộp',     4,  26100,  NULL, 'uploads/products/sku-05823/packshot.webp', true,  1),
  ('unit-05823-carton', 'sku-05823', 'Thùng 48 hộp', 48, 299000,  NULL, 'uploads/products/sku-05823/carton.jpg',    false, 2),

  -- sku-13828: Sữa chua Vinamilk ít đường 100g
  ('unit-13828-cup',    'sku-13828', 'Hộp 100g',      1,   7000,  NULL, 'uploads/products/sku-13828/cup.jpg',       false, 0),
  ('unit-13828-pack',   'sku-13828', 'Lốc 4 hộp',     4,  26100,  NULL, 'uploads/products/sku-13828/packshot.webp', true,  1),
  ('unit-13828-carton', 'sku-13828', 'Thùng 48 hộp', 48, 299000,  NULL, 'uploads/products/sku-13828/carton.jpg',    false, 2),

  -- sku-04990: Nước tăng lực Red Bull lon 250ml
  ('unit-04990-can',    'sku-04990', 'Lon 250ml',     1,  12500,  NULL, 'uploads/products/sku-04990/can.webp',       false, 0),
  ('unit-04990-pack',   'sku-04990', 'Lốc 6 lon',     6,  70700,  NULL, 'uploads/products/sku-04990/pack.webp',     true,  1),
  ('unit-04990-carton', 'sku-04990', 'Thùng 24 lon', 24, 275000,  NULL, 'uploads/products/sku-04990/carton.jpg',    false, 2),

  -- sku-07617: Nước tăng lực Red Bull Extra lon 250ml
  ('unit-07617-can',    'sku-07617', 'Lon 250ml',     1,  11200,  NULL, 'uploads/products/sku-07617/can.webp',      true,  0),
  ('unit-07617-pack',   'sku-07617', 'Lốc 6 lon',     6,  65000,  NULL, 'uploads/products/sku-07617/pack.webp',     false, 1),
  ('unit-07617-carton', 'sku-07617', 'Thùng 24 lon', 24, 252000,  NULL, 'uploads/products/sku-07617/carton.jpg',    false, 2)
ON CONFLICT ("productId", "name") DO UPDATE SET
  "multiplier" = EXCLUDED."multiplier",
  "price" = EXCLUDED."price",
  "oldPrice" = EXCLUDED."oldPrice",
  "imagePath" = EXCLUDED."imagePath",
  "isDefault" = EXCLUDED."isDefault",
  "sortOrder" = EXCLUDED."sortOrder";
