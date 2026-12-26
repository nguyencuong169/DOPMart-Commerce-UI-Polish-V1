// Run on a fresh, empty, explicitly marked loopback database, using the baseline
// DDL without OrderCostAdjustment and its unchanged canonical DML.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import pg from 'pg';
const url=new URL(process.env.DATABASE_URL);
assert.equal(process.env.DOP_GROUP_PARITY_FIXTURE,'1');
assert.equal(url.hostname,'127.0.0.1');
assert.match(url.pathname,/^\/dopmart_qa_[a-z0-9_]+$/);
const db=new pg.Client({connectionString:url.href});await db.connect();
try {
 const q=async(sql)=>(await db.query(sql)).rows;
 const [identity]=await q("SELECT current_database() AS db,(SELECT COUNT(*) FROM pg_tables WHERE schemaname='public') AS tables");
 assert.equal(identity.db,url.pathname.slice(1));assert.equal(Number(identity.tables),0);
 const canonical=readFileSync(new URL('../prisma/ddl.sql',import.meta.url),'utf8');
 const sections=canonical.split('-- BEGIN ORDER_COST_ADJUSTMENT_DDL');
 const ends=sections[1]?.split('-- END ORDER_COST_ADJUSTMENT_DDL');
 assert.equal(sections.length,2);assert.equal(ends?.length,2);
 const addition=ends[0].trim();
 assert.ok(addition.startsWith('CREATE TABLE "OrderCostAdjustment"'));
 const migration='BEGIN;\n'+addition+'\nCOMMIT;';
 await db.query('BEGIN');
 await db.query(canonical.replace(addition,''));
 await db.query(readFileSync(new URL('../prisma/dml.sql',import.meta.url),'utf8'));
 await db.query('COMMIT');
 // Use a stable ordered digest for preexisting data.
 const verify=()=>q('SELECT (SELECT md5(string_agg(to_jsonb(i)::text,\'|\' ORDER BY id)) FROM "OrderItem" i) AS items,(SELECT md5(string_agg(to_jsonb(p)::text,\'|\' ORDER BY id)) FROM "Product" p) AS products,(SELECT md5(string_agg(to_jsonb(m)::text,\'|\' ORDER BY id)) FROM "StockMovement" m) AS movements');
 const before=await verify();await db.query(migration);assert.deepEqual(await verify(),before);
 assert.equal(Number((await q('SELECT count(*) FROM "OrderCostAdjustment"'))[0].count),0);
 console.log('PASS additive migration preserves existing products, stock movements and saved order items');
} finally {await db.end();}
