-- All SQL source files are UTF-8; require UTF-8 client/server communication.
SET client_encoding TO 'UTF8';

-- DOPMart product catalog & opening stock DML (latest WinMart batch)
-- Contains 29 products (88 total units including Buy-XX-Get-YY promo items),
-- weighted-average import cost (costPrice), listed retail price = 115% of costPrice (rounded to 100 VND),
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
  ('sku-00362', 'Lốc 4 hộp sữa TH true Milk ít đường 110ml', 'Lốc 4 hộp 110ml', 'TH true Milk', 'Việt Nam', '6 tháng', '', '', '', '', 'drinks', 'Mới', 'Sữa tươi tiệt trùng TH true Milk ít đường hộp nhỏ tiện lợi 110ml, lốc 4 hộp.', 27400, 23800, true, 6, 'uploads/products/sku-00362/packshot.webp', NULL, true, false, true),
  ('sku-00058', 'Lốc 4 sữa TH true Milk không đường 180ml', 'Lốc 4 hộp 180ml', 'TH true Milk', 'Việt Nam', '6 tháng', '', '', '', '', 'drinks', 'Mới', 'Sữa tươi tiệt trùng TH true Milk không đường nguyên chất hộp 180ml, lốc 4 hộp.', 43700, 38000, true, 6, 'uploads/products/sku-00058/packshot.webp', NULL, true, false, true),
  ('sku-00355', 'Lốc 4 hộp sữa TH true Milk ít đường 180ml', 'Lốc 4 hộp 180ml', 'TH true Milk', 'Việt Nam', '6 tháng', '', '', '', '', 'drinks', 'Mới', 'Sữa tươi tiệt trùng TH true Milk ít đường thanh nhẹ hộp 180ml, lốc 4 hộp.', 43700, 38000, true, 6, 'uploads/products/sku-00355/packshot.webp', NULL, true, false, true),
  ('sku-05823', 'Lô 4 Sữa chua Vinamilk không đường 100g', 'Lốc 4 hộp 100g', 'Vinamilk', 'Việt Nam', '45 ngày', '', '', '', '', 'drinks', 'Mới', 'Sữa chua ăn Vinamilk không đường lên men tự nhiên, mịn mát, lốc 4 hộp x 100g.', 26100, 22700, true, 6, 'uploads/products/sku-05823/packshot.webp', NULL, true, false, true),
  ('sku-13828', 'Lô 4 Sữa chua Vinamilk ít đường 100g', 'Lốc 4 hộp 100g', 'Vinamilk', 'Việt Nam', '45 ngày', '', '', '', '', 'drinks', '', 'Sữa chua ăn Vinamilk ít đường dịu nhẹ, hỗ trợ tiêu hóa, lốc 4 hộp x 100g.', 26100, 22700, true, 6, 'uploads/products/sku-13828/packshot.webp', NULL, false, false, true),
  ('sku-04990', 'Lô 6 nước tăng lực Red Bull lon 250ml', 'Lốc 6 lon 250ml', 'Red Bull', 'Thái Lan / Việt Nam', '12 tháng', '', '', '', '', 'drinks', 'Nổi bật', 'Lốc 6 lon nước tăng lực Red Bull 250ml tiếp năng lượng tỉnh táo cho giờ làm việc.', 70700, 61500, true, 6, 'uploads/products/sku-04990/packshot.webp', NULL, false, true, true),
  ('sku-07617', 'Nước tăng lực Red Bull Extra lon 250ml', 'Lon 250ml', 'Red Bull', 'Việt Nam', '12 tháng', '', '', '', '', 'drinks', 'Nổi bật', 'Nước tăng lực Red Bull Extra lon 250ml giàu vitamin B giúp bừng tỉnh tức thì.', 11200, 9700, true, 12, 'uploads/products/sku-07617/packshot.webp', NULL, false, true, true),

  -- Snack (snacks — 8 SKUs, 28 units)
  ('sku-42276', 'Snack Oishi Tôm Cay đặc biệt 68g', 'Gói 68g', 'Oishi', 'Việt Nam', '6 tháng', '', '', '', '', 'snacks', 'Nổi bật', 'Snack Oishi Tôm Cay đặc biệt giòn tan, đậm vị tôm cay nồng hấp dẫn.', 8500, 7350, true, 10, 'uploads/products/sku-42276/packshot.webp', NULL, false, true, true),
  ('sku-26078', 'Snack Oishi Bắp ngọt 68g', 'Gói 68g', 'Oishi', 'Việt Nam', '6 tháng', '', '', '', '', 'snacks', 'Nổi bật', 'Snack Oishi Bắp ngọt thơm bơ bắp tự nhiên, giòn rụm dễ ăn.', 8500, 7350, true, 10, 'uploads/products/sku-26078/packshot.webp', NULL, false, true, true),
  ('sku-12880', 'Snack Oishi Bí Đỏ Vị Bò Nướng 68g', 'Gói 68g', 'Oishi', 'Việt Nam', '6 tháng', '', '', '', '', 'snacks', '', 'Snack Oishi bí đỏ vị bò nướng thơm lừng, giòn xốp đậm đà.', 8100, 7050, true, 10, 'uploads/products/sku-12880/packshot.webp', NULL, false, false, true),
  ('sku-12255', 'Snack Oishi tôm cay 68g', 'Gói 68g', 'Oishi', 'Việt Nam', '6 tháng', '', '', '', '', 'snacks', 'Nổi bật', 'Snack Oishi tôm cay truyền thống giòn ngon, cay nhẹ kích thích vị giác.', 8500, 7350, true, 10, 'uploads/products/sku-12255/packshot.webp', NULL, false, true, true),
  ('sku-26122', 'Snack pho mát miếng Oishi 68g', 'Gói 68g', 'Oishi', 'Việt Nam', '6 tháng', '', '', '', '', 'snacks', '', 'Snack Oishi pho mát miếng béo ngậy, thơm nồng vị phô mai.', 10800, 9400, true, 8, 'uploads/products/sku-26122/packshot.webp', NULL, false, false, true),
  ('sku-29031', 'Snack Marine Boy King vị tảo biển nori 56g', 'Gói 56g', 'Orion', 'Việt Nam', '6 tháng', '', '', '', '', 'snacks', '', 'Bánh cá nướng giòn Orion Marine Boy King phủ vị tảo biển nori thơm mặn.', 13900, 12100, true, 8, 'uploads/products/sku-29031/packshot.webp', NULL, false, false, true),
  ('sku-23352', 'Snack Poca vị bắp ngọt xóc bơ 60g', 'Gói 60g', 'Poca', 'Việt Nam', '6 tháng', '', '', '', '', 'snacks', 'Mới', 'Snack Poca bắp ngọt xóc bơ giòn rụm, thơm lừng vị bơ bắp.', 7700, 6733, true, 8, 'uploads/products/sku-23352/packshot.webp', NULL, true, false, true),
  ('sku-24908', 'Snack cua Poca vị tảo biển 60g', 'Gói 60g', 'Poca', 'Việt Nam', '6 tháng', '', '', '', '', 'snacks', 'Mới', 'Snack hình cua Poca vị tảo biển giòn tan, vui miệng cho giờ nghỉ.', 7600, 6600, true, 8, 'uploads/products/sku-24908/packshot.webp', NULL, true, false, true),

  -- Mì & Ăn liền (noodles — 1 SKU, 5 units)
  ('sku-75708', 'Xúc xích tiệt trùng Ponnie heo gói 4 cây x 70g', 'Gói 4 cây x 70g', 'Ponnie', 'Việt Nam', '4 tháng', '', '', '', '', 'noodles', 'Nổi bật', 'Xúc xích tiệt trùng Ponnie thịt heo thơm ngon ăn liền, gói lớn 4 cây x 70g.', 38300, 33300, true, 8, 'uploads/products/sku-75708/packshot.webp', NULL, false, true, true),

  -- Bánh kẹo (candy — 11 SKUs, 29 units)
  ('sku-03188', 'Kẹo dẻo Zoo Jelly 100g', 'Gói 100g', 'Orion', 'Việt Nam', '12 tháng', '', '', '', '', 'candy', 'Mới', 'Kẹo dẻo Orion Zoo Jelly hình thú ngộ nghĩnh vị trái cây chua ngọt gói 100g.', 10700, 9300, true, 8, 'uploads/products/sku-03188/packshot.webp', NULL, true, false, true),
  ('sku-27976', 'Kẹo dẻo Boom vị đào 52.5g', 'Gói 52.5g', 'Orion', 'Việt Nam', '12 tháng', '', '', '', '', 'candy', 'Mới', 'Kẹo dẻo Orion Boom Jelly UP! vị đào thơm ngọt mềm dẻo chứa 30% nước ép.', 10300, 8925, true, 8, 'uploads/products/sku-27976/packshot.webp', NULL, true, false, true),
  ('sku-27990', 'Kẹo dẻo Boom vị dâu 52.5g', 'Gói 52.5g', 'Orion', 'Việt Nam', '12 tháng', '', '', '', '', 'candy', 'Mới', 'Kẹo dẻo Orion Boom Jelly UP! vị dâu tây chua ngọt tươi mát gói 52.5g.', 10300, 8925, true, 8, 'uploads/products/sku-27990/packshot.webp', NULL, true, false, true),
  ('sku-27983', 'Kẹo dẻo Boom vị nho 52.5g', 'Gói 52.5g', 'Orion', 'Việt Nam', '12 tháng', '', '', '', '', 'candy', 'Mới', 'Kẹo dẻo Orion Boom Jelly UP! vị nho đậm đà thơm dịu gói 52.5g.', 10300, 8925, true, 8, 'uploads/products/sku-27983/packshot.webp', NULL, true, false, true),
  ('sku-26191', 'Bánh gạo nướng Orion An vị tảo biển 111.3g', 'Gói 111.3g', 'Orion', 'Việt Nam', '8 tháng', '', '', '', '', 'candy', '', 'Bánh gạo nướng giòn Orion An phủ tảo biển mặn ngọt hài hòa gói 111.3g.', 17700, 15400, true, 6, 'uploads/products/sku-26191/packshot.webp', NULL, false, false, true),
  ('sku-09943', 'Bánh gạo Ichi 100g', 'Gói 100g', 'Ichi', 'Việt Nam', '8 tháng', '', '', '', '', 'candy', '', 'Bánh gạo nướng Nhật Bản Ichi giòn tan vị mật ong nước tương gói 100g.', 22900, 19900, true, 6, 'uploads/products/sku-09943/packshot.webp', NULL, false, false, true),
  ('sku-00341', 'Kẹo gum không đường Lotte Xylitol Lime Mint hũ 55.1g', 'Hũ 55.1g', 'Lotte Xylitol', 'Việt Nam', '18 tháng', '', '', '', '', 'candy', '', 'Kẹo gum không đường Lotte Xylitol hương chanh bạc hà the mát hũ 55.1g.', 30600, 26600, true, 6, 'uploads/products/sku-00341/packshot.webp', NULL, false, false, true),
  ('sku-00334', 'Kẹo gum Lotte Xylitol việt quất 55.1g', 'Hũ 55.1g', 'Lotte Xylitol', 'Việt Nam', '18 tháng', '', '', '', '', 'candy', '', 'Kẹo gum không đường Lotte Xylitol hương việt quất thơm mát hũ 55.1g.', 27400, 23800, true, 6, 'uploads/products/sku-00334/packshot.webp', NULL, false, false, true),
  ('sku-00457', 'Kẹo gum không đường Lotte Xylitol hương strawberry mint 55.1g', 'Hũ 55.1g', 'Lotte Xylitol', 'Việt Nam', '18 tháng', '', '', '', '', 'candy', '', 'Kẹo gum không đường Lotte Xylitol hương dâu bạc hà thanh mát hũ 55.1g.', 27400, 23800, true, 6, 'uploads/products/sku-00457/packshot.webp', NULL, false, false, true),
  ('sku-20219', 'Kẹo gum Lotte XylitolCool hũ 55.1g', 'Hũ 55.1g', 'Lotte Xylitol', 'Việt Nam', '18 tháng', '', '', '', '', 'candy', '', 'Kẹo gum không đường Lotte Xylitol Cool bạc hà mát lạnh sảng khoái hũ 55.1g.', 27400, 23800, true, 6, 'uploads/products/sku-20219/packshot.webp', NULL, false, false, true),
  ('sku-80022', 'Kẹo gum CoolAir bạc hà khuynh diệp 55.4g', 'Hũ 55.4g', 'Cool Air', 'Thái Lan / Việt Nam', '18 tháng', '', '', '', '', 'candy', '', 'Kẹo gum Cool Air bạc hà khuynh diệp thông cổ mát họng hũ 55.4g.', 29000, 25200, true, 6, 'uploads/products/sku-80022/packshot.webp', NULL, false, false, true),

  -- Đồ khô (dry — 2 SKUs, 8 units)
  ('sku-23291', 'Đậu phộng da cá Poca vị mực cay 68g', 'Gói 68g', 'Poca', 'Việt Nam', '6 tháng', '', '', '', '', 'dry', 'Nổi bật', 'Đậu phộng da cá Poca giòn rụm phủ vị mực nướng cay đậm đà gói 68g.', 8500, 7425, true, 8, 'uploads/products/sku-23291/packshot.webp', NULL, false, true, true),
  ('sku-22348', 'Đậu phộng da cá Poca vị nước cốt dừa 68g', 'Gói 68g', 'Poca', 'Việt Nam', '6 tháng', '', '', '', '', 'dry', 'Mới', 'Đậu phộng da cá Poca thơm béo vị nước cốt dừa giòn bùi gói 68g.', 8500, 7425, true, 8, 'uploads/products/sku-22348/packshot.webp', NULL, true, false, true)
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
