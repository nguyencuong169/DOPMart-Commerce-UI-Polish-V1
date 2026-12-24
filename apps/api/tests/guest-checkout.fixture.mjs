// Run after the API build, on an empty, dedicated local database. Never reset an existing schema.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Client} from 'pg';
import {hashPassword} from '../dist/src/security.js';

const url = new URL(process.env.DATABASE_URL);
assert.equal(process.env.DOP_GUEST_FIXTURE, '1');
assert.equal(url.protocol, 'postgresql:');
assert.equal(url.hostname, '127.0.0.1');
assert.match(url.pathname, /^\/dopmart_qa_guest_[a-z0-9_]+$/);
assert.equal(url.search, '');
const {DOP_GUEST_STAFF_EMAIL: email, DOP_GUEST_STAFF_PASSWORD: password} = process.env;
assert.ok(email && password);
const db = new Client({connectionString: url.href});
await db.connect();
try {
  const {rows} = await db.query('SELECT current_database() AS name, (SELECT count(*) FROM pg_tables WHERE schemaname=\'public\') AS tables');
  assert.equal(rows[0].name, url.pathname.slice(1));
  assert.equal(Number(rows[0].tables), 0);
  await db.query('BEGIN');
  await db.query(await readFile(new URL('../prisma/ddl.sql', import.meta.url), 'utf8'));
  await db.query(`INSERT INTO "Staff" (id,email,name,role,"passwordHash",active)
    VALUES ('qa-staff',$1,'QA','SUPER_ADMIN',$2,true)`, [email,hashPassword(password)]);
  await db.query(`
    INSERT INTO "Category" (id,name) VALUES ('drinks','Đồ uống');
    INSERT INTO "PartnerStore" (id,name) VALUES ('fixture-partner','Gian hàng QA');
    INSERT INTO "Product" (id,name,unit,brand,origin,"shelfLife",calories,sugar,sodium,protein,
      category,badge,"desc",price,"costKnown","costPrice","imagePath","partnerStoreId")
    SELECT id,name,'Lon','Red Bull','','','','','','','drinks','','',12000,true,7000,
      'uploads/products/sku-04990/can.webp',partner FROM (VALUES
      ('GUEST-QA','Red Bull 250ml',NULL),('GUEST-OTHER','Món chưa chọn',NULL),
      ('GUEST-PARTNER-QA','Món liên kết','fixture-partner')) AS p(id,name,partner);
    INSERT INTO "ProductUnit" (id,"productId",name,price,"isDefault")
      VALUES ('guest-unit','GUEST-QA','Lon',12000,true);
    INSERT INTO "Inventory" ("productId",quantity,"updatedAt") SELECT id,40,now() FROM "Product";
  `);
  await db.query('COMMIT');
} finally {
  await db.end();
}
