-- UTF-8. Apply via psql to an existing DOP Mart database after a verified backup.
-- Example: psql -X -v ON_ERROR_STOP=1 -f apps/api/prisma/updates/20261215_short_catalog_names.sql
-- Set the authorized connection via PostgreSQL environment variables or service configuration.
-- This patch changes only Product.name for exact seed SKU + prior name matches.
-- Intentionally leaves archived/customized products and order snapshots untouched.
-- Re-running changes zero rows. Do not re-seed existing stock to apply these names.
BEGIN;
SET LOCAL client_encoding TO 'UTF8';
SET LOCAL lock_timeout TO '5s';

WITH names(sku, previous_name, catalog_name) AS (
  VALUES
    ('sku-00362', 'Lốc 4 hộp sữa TH true Milk ít đường 110ml', 'TH true MILK ít đường'),
    ('sku-00058', 'Lốc 4 sữa TH true Milk không đường 180ml', 'TH true MILK không đường'),
    ('sku-00355', 'Lốc 4 hộp sữa TH true Milk ít đường 180ml', 'TH true MILK ít đường'),
    ('sku-05823', 'Lô 4 Sữa chua Vinamilk không đường 100g', 'Sữa chua Vinamilk không đường'),
    ('sku-13828', 'Lô 4 Sữa chua Vinamilk ít đường 100g', 'Sữa chua Vinamilk ít đường'),
    ('sku-04990', 'Lô 6 nước tăng lực Red Bull lon 250ml', 'Red Bull'),
    ('sku-07617', 'Nước tăng lực Red Bull Extra lon 250ml', 'Red Bull Extra'),
    ('sku-42276', 'Snack Oishi Tôm Cay đặc biệt 68g', 'Snack Oishi tôm cay đặc biệt'),
    ('sku-26078', 'Snack Oishi Bắp ngọt 68g', 'Snack Oishi bắp ngọt'),
    ('sku-12880', 'Snack Oishi Bí Đỏ Vị Bò Nướng 68g', 'Snack Oishi bí đỏ bò nướng'),
    ('sku-12255', 'Snack Oishi tôm cay 68g', 'Snack Oishi tôm cay'),
    ('sku-26122', 'Snack pho mát miếng Oishi 68g', 'Snack Oishi phô mai'),
    ('sku-29031', 'Snack Marine Boy King vị tảo biển nori 56g', 'Marine Boy King tảo biển'),
    ('sku-23352', 'Snack Poca vị bắp ngọt xóc bơ 60g', 'Snack Poca bắp xóc bơ'),
    ('sku-24908', 'Snack cua Poca vị tảo biển 60g', 'Snack cua Poca tảo biển'),
    ('sku-75708', 'Xúc xích tiệt trùng Ponnie heo gói 4 cây x 70g', 'Xúc xích heo Ponnie'),
    ('sku-03188', 'Kẹo dẻo Zoo Jelly 100g', 'Kẹo dẻo Zoo Jelly'),
    ('sku-27976', 'Kẹo dẻo Boom vị đào 52.5g', 'Kẹo dẻo Boom đào'),
    ('sku-27990', 'Kẹo dẻo Boom vị dâu 52.5g', 'Kẹo dẻo Boom dâu'),
    ('sku-27983', 'Kẹo dẻo Boom vị nho 52.5g', 'Kẹo dẻo Boom nho'),
    ('sku-26191', 'Bánh gạo nướng Orion An vị tảo biển 111.3g', 'Bánh gạo Orion An tảo biển'),
    ('sku-09943', 'Bánh gạo Ichi 100g', 'Bánh gạo Ichi'),
    ('sku-00341', 'Kẹo gum không đường Lotte Xylitol Lime Mint hũ 55.1g', 'Lotte Xylitol chanh bạc hà'),
    ('sku-00334', 'Kẹo gum Lotte Xylitol việt quất 55.1g', 'Lotte Xylitol việt quất'),
    ('sku-00457', 'Kẹo gum không đường Lotte Xylitol hương strawberry mint 55.1g', 'Lotte Xylitol dâu bạc hà'),
    ('sku-20219', 'Kẹo gum Lotte XylitolCool hũ 55.1g', 'Lotte Xylitol Cool'),
    ('sku-80022', 'Kẹo gum CoolAir bạc hà khuynh diệp 55.4g', 'Cool Air bạc hà khuynh diệp'),
    ('sku-23291', 'Đậu phộng da cá Poca vị mực cay 68g', 'Đậu phộng Poca mực cay'),
    ('sku-22348', 'Đậu phộng da cá Poca vị nước cốt dừa 68g', 'Đậu phộng Poca cốt dừa')
)
UPDATE "Product" AS p
SET "name" = names.catalog_name
FROM names
WHERE p."id" = names.sku
  AND p."active"
  AND p."name" = names.previous_name
RETURNING p."id" AS sku, names.previous_name, p."name", p."unit";

COMMIT;
