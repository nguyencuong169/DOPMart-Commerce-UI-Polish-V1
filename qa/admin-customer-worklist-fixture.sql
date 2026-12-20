DO $$BEGIN IF current_database() !~ '^dopmart_qa_[a-z_]+$' OR host(inet_server_addr()) <> '127.0.0.1' THEN RAISE EXCEPTION 'non-demo database'; END IF; END$$;
INSERT INTO "Customer"(id,name,email,phone)
VALUES ('aa-customer-ranking','Khách QA Xếp Hạng','qa-rank@example.test','0901234567'), ('zz-customer-hidden','Khách QA Sau Mốc 100','qa-hidden@example.test','0901234568');
INSERT INTO "Customer"(id,name,email)
SELECT 'test-cust-'||n,'Khách dữ liệu mẫu '||n,'qa-customer-'||n||'@example.test'
FROM generate_series(1,100) n;
INSERT INTO "Order"(id,"customerId",status,subtotal,total,"createdAt","completedAt")
SELECT 'test-ranking-order-'||n,'aa-customer-ranking',CASE WHEN n=10 THEN 'cancelled' ELSE 'completed' END,10000,10000,now()-interval '1 day',CASE WHEN n=10 THEN null ELSE now()-interval '12 hours' END
FROM generate_series(1,10) n;
