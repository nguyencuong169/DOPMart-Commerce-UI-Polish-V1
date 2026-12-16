SET LOCAL search_path TO public;
INSERT INTO "Staff" ("id","email","name","role","passwordHash","active") VALUES
('seed-staff-1','tu.anh.admin@dopmart.vn','Tú Anh','SUPER_ADMIN',NULL,true),
('seed-staff-2','hung.cuong.admin@dopmart.vn','Hùng Cường','STORE_MANAGER',NULL,true),
('seed-staff-3','ngoc.anh.admin@dopmart.vn','Ngọc Anh','PRODUCT_MANAGER',NULL,true)
ON CONFLICT ("email") DO NOTHING;

INSERT INTO "Customer" ("id","email","name","passwordHash") VALUES
('seed-customer-1','customer01@dopmart.vn','Khách hàng kiểm thử 01',NULL),
('seed-customer-2','customer02@dopmart.vn','Khách hàng kiểm thử 02',NULL),
('seed-customer-3','customer03@dopmart.vn','Khách hàng kiểm thử 03',NULL)
ON CONFLICT ("email") DO NOTHING;
