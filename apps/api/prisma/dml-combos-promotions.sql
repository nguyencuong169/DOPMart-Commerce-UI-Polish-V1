-- All SQL source files are UTF-8; require UTF-8 client/server communication.
SET client_encoding TO 'UTF8';

-- DOPMart demo combos (8 offers: 2/3/4 items, diverse ending conditions) & demo vouchers (active and boundary-case promotions)
-- Fallback demo windows are relative to setup time.
-- Discount ceiling: 10% - 15% max across all combos and vouchers.
--
-- Prerequisites:
--   1. apps/api/prisma/ddl.sql, dml.sql, and dml-products.sql have been applied.
--
-- Safe to re-run (idempotent upsert by id/code).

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
    '1 lốc 4 hộp TH true Milk ít đường 180ml + 1 gói Bánh gạo Ichi 100g. Áp dụng khung giờ sáng 07:30–11:30 hằng ngày.',
    'active',
    0, 0,
    CURRENT_TIMESTAMP - INTERVAL '1 day',
    CURRENT_TIMESTAMP + INTERVAL '30 days',
    '07:30-11:30',
    59900, 10, true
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
    '1 lốc 4 Sữa chua Vinamilk ít đường + 1 Bánh gạo Orion An tảo biển + 1 Kẹo dẻo Zoo Jelly. Giới hạn 20 suất ưu đãi.',
    'active',
    20, 0,
    CURRENT_TIMESTAMP - INTERVAL '1 day',
    CURRENT_TIMESTAMP + INTERVAL '30 days',
    NULL,
    46900, 14, true
  ),
  -- 5. 3 sản phẩm | Kết thúc theo khung giờ hành chính (08:30-17:30) + giới hạn 15 suất
  (
    'combo-demo-deadline',
    'CB-DEADLINE-3',
    'Combo Chạy Deadline Tỉnh Táo',
    '1 lốc 6 Red Bull 250ml + 1 Xúc xích Ponnie heo + 1 hũ Gum Xylitol Lime Mint. Giới hạn 15 suất trong giờ hành chính 08:30–17:30.',
    'active',
    15, 0,
    CURRENT_TIMESTAMP - INTERVAL '1 day',
    CURRENT_TIMESTAMP + INTERVAL '30 days',
    '08:30-17:30',
    118700, 15, true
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
    '1 lốc 4 TH true Milk không đường 180ml + 1 Xúc xích Ponnie + 1 Snack pho mát Oishi + 1 Đậu phộng Poca cốt dừa. Giới hạn 10 suất khung 08:00–18:00.',
    'active',
    10, 0,
    CURRENT_TIMESTAMP - INTERVAL '1 day',
    CURRENT_TIMESTAMP + INTERVAL '30 days',
    '08:00-18:00',
    86100, 15, true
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
  "id", "code", "kind", "value", "minimum", "quantityLimit", "active", "startsAt", "endsAt"
) VALUES
  -- Giảm % không giới hạn lượt
  ('promo-demo-dop10',     'DOP10',     'percent', 10,     50000,  0,  true, CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '30 days'),
  -- Giảm % có giới hạn 50 lượt cho đơn văn phòng
  ('promo-demo-office12',  'OFFICE12',  'percent', 12,    120000, 50,  true, CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '30 days'),
  -- Giảm 15% tiệc cuối năm, giới hạn 30 lượt
  ('promo-demo-yearend15', 'YEAREND15', 'percent', 15,    200000, 30,  true, CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '30 days'),
  -- Giảm tiền cố định 10.000đ đơn từ 80.000đ (12.5%), không giới hạn lượt
  ('promo-demo-giam10k',   'GIAM10K',   'fixed',   10000,  80000,  0,  true, CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '30 days'),
  -- Giảm tiền cố định 15.000đ đơn từ 110.000đ (13.6%), giới hạn 40 lượt
  ('promo-demo-giam15k',   'GIAM15K',   'fixed',   15000, 110000, 40,  true, CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '30 days'),
  -- Giảm tiền cố định 20.000đ đơn từ 150.000đ (13.3%), giới hạn 25 lượt
  ('promo-demo-giam20k',   'GIAM20K',   'fixed',   20000, 150000, 25,  true, CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '30 days'),
  -- Giảm 12.000đ dịp Giáng Sinh đơn từ 90.000đ (13.3%), kết thúc sớm 25/12
  ('promo-demo-noel12k',   'NOEL12K',   'fixed',   12000,  90000, 30,  true, CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '7 days'),
  -- Giảm 30.000đ đơn nhóm lớn từ 220.000đ (13.6%), giới hạn 15 lượt
  ('promo-demo-team30k',   'TEAM30K',   'fixed',   30000, 220000, 15,  true, CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '30 days'),
  -- Exactly one redemption, made by the delivered combo fixture.
  ('promo-demo-used', 'DEMOHETLUOT', 'fixed', 10000, 80000, 1, true, NOW()-INTERVAL '7 days', NOW()+INTERVAL '7 days'),
  ('promo-demo-expired', 'DEMOHETHAN', 'percent', 10, 50000, 10, true, NOW()-INTERVAL '7 days', NOW()-INTERVAL '1 day'),
  ('promo-demo-upcoming', 'DEMOSAPMO', 'percent', 12, 60000, 12, true, NOW()+INTERVAL '1 day', NOW()+INTERVAL '8 days'),
  ('promo-demo-paused', 'DEMOTAMNGUNG', 'fixed', 8000, 60000, 8, false, NOW()-INTERVAL '1 day', NOW()+INTERVAL '7 days'),
  -- Internal shipping is already free; keep this legacy type inactive.
  ('promo-demo-shipping', 'DEMOVANCHUYEN', 'shipping', 0, 0, 10, false, NULL, NULL)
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
