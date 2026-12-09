-- All SQL source files are UTF-8; require UTF-8 client/server communication.
SET client_encoding TO 'UTF8';

-- DOPMart initial data
-- Inserts canonical taxonomy and six demo accounts. Safe to re-run: existing rows are not overwritten.
-- Passwords use the API's scrypt format (salt:hex-digest); change demo passwords after first login.

INSERT INTO "Category" ("id","name","sortOrder","icon") VALUES
('drinks','Đồ uống',1,'/uploads/catalogs/drinks.webp'),
('snacks','Snack',2,'/uploads/catalogs/snacks.webp'),
('noodles','Mì & Ăn liền',3,'/uploads/catalogs/noodles.webp'),
('candy','Kẹo & Gum',4,'/uploads/catalogs/candy.webp'),
('dry','Đồ khô',5,''),
('bakery','Bánh',6,'/uploads/catalogs/bakery.webp'),
('combo','Combo',7,''),
('sale','Ưu đãi',8,'')
ON CONFLICT ("id") DO NOTHING;

-- Keep existing databases in sync too: ON CONFLICT DO NOTHING above intentionally
-- protects category names/order, while artwork paths are safe to refresh on every DML run.
UPDATE "Category" SET "icon"='/uploads/catalogs/drinks.webp' WHERE "id"='drinks';
UPDATE "Category" SET "icon"='/uploads/catalogs/snacks.webp' WHERE "id"='snacks';
UPDATE "Category" SET "icon"='/uploads/catalogs/noodles.webp' WHERE "id"='noodles';
UPDATE "Category" SET "name"='Kẹo & Gum', "icon"='/uploads/catalogs/candy.webp' WHERE "id"='candy';
UPDATE "Category" SET "name"='Bánh', "icon"='/uploads/catalogs/bakery.webp', "sortOrder"=6 WHERE "id"='bakery';

INSERT INTO "Staff" ("id","email","name","role","passwordHash","active") VALUES
('seed-staff-1','tu.anh.admin@dopmart.vn','Tú Anh','SUPER_ADMIN','ed31f1a06947bec7548e090d697e8557:d5f19ff96f2e0e7e8ff78463e0f6d8e75c2fd1c97efc08594c1a05b176cc1528bde70dd200a3ce5f65fcd7a4c13bece9a3ed4f6a7322bf49351aa3d3bc27de95',true),
('seed-staff-2','hung.cuong.admin@dopmart.vn','Hùng Cường','STORE_MANAGER','63feb59a8e684aa3cfbc4b4a2169f874:36bcfc970a9b26e80f436ec7491896919372a23438f06fa03fbebdbebc2860b3608572d9aa23af38f4a08af3e5c74f48cb96e4e3e3fba244475e1b1272eccb5b',true),
('seed-staff-3','ngoc.anh.admin@dopmart.vn','Ngọc Anh','PRODUCT_MANAGER','4b081b27858e594d15dd6bcd7a8ad367:464c7403c3ceb169c8d30ef8a43e6f8cf072cb883d34a90a9588d81f2ef72ca59ea9b296d1a29825382ec7598e243683c1d4388832669e3eb13e0cd1f5fb7d87',true)
ON CONFLICT ("email") DO NOTHING;

INSERT INTO "Customer" ("id","email","name","passwordHash") VALUES
('seed-customer-1','customer01@dopmart.vn','Khách hàng kiểm thử 01','2cd4a5737b098715b2cdd62401bddb50:ea500b4207b7aa45bdf5559e1f08a7e7aa6c4dcfea34643aa6e9e5273cf6ceba269fa46357499ed68d18f08d14ff3d650e156754fb3bdb67dd4b41520fa77693'),
('seed-customer-2','customer02@dopmart.vn','Khách hàng kiểm thử 02','d605432a80bde29d378689b2f2e9735d:c75f2ae6908fec42a211ab4e69e0566abb97f48dcd2de3f1c5f765554eef6f2aa8bb57396b4a09857e64655b7e7f0b43fae408f5e36855bfeb3215e1d4a99f3d'),
('seed-customer-3','customer03@dopmart.vn','Khách hàng kiểm thử 03','35adda9a40138bbcb53bf66cf054655f:083b840001af082984e79f94d7a5ab2e5aed6780921cfc6b1ad3f265b4a7b88e6bdcf32a76eeb0215e8361ab3d3589441ad8d4ae344e163cd6f9eafa054d59fe')
ON CONFLICT ("email") DO NOTHING;
