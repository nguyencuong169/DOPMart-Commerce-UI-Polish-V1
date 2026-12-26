// Isolated origin test; never run against a shared DB or runtime media directory.
import assert from 'node:assert/strict';
import {mkdir, readFile, writeFile, symlink, rm} from 'node:fs/promises';
import {realpath, stat} from 'node:fs/promises';
import {dirname, join, resolve} from 'node:path';
const database=new URL(process.env.DATABASE_URL);
const endpoint=new URL(process.env.DOP_SECURITY_API);
const media=resolve(process.env.PRODUCT_IMAGES_ROOT||'');
assert.equal(process.env.DOP_SECURITY_FIXTURE,'1');
assert.match(database.pathname,/^\/dopmart_qa_guest_hardening_[a-z0-9_]+$/);
assert.equal(database.hostname,'127.0.0.1');
assert.equal(endpoint.hostname,'127.0.0.1');
assert.ok(media.startsWith('/tmp/'));
assert.equal(await realpath(media),media);
assert.ok(!(await stat(join(media,'sku-04990')).catch(()=>null)), 'Runtime media is not disposable/empty');
const base=endpoint.origin;
const bundled=await readFile('uploads/products/sku-04990/can.webp');
const other=await readFile('uploads/products/sku-00355/packshot.webp');
const can=join(media,'sku-04990','can.webp');
const cover=join(media,'qa-security','cover.webp');
const dummy=join(dirname(media),'qa-private-sentinel.txt');
try{
 await mkdir(dirname(can),{recursive:true});await mkdir(dirname(cover),{recursive:true});
 await writeFile(dummy,'test-only sentinel');
 await symlink(dummy,can);
 await symlink(dummy,join(dirname(cover),'linked.webp'));
 await writeFile(join(dirname(cover),'private.ts'),'test-only sentinel');
 const get=path=>fetch(base+path);
 // The first root cannot shadow safe bundled artwork with an unsafe link.
 let r=await get('/uploads/products/sku-04990/can.webp');
 assert.equal(r.status,200);
 assert.deepEqual(Buffer.from(await r.arrayBuffer()),bundled);
 for(const path of ['linked.webp','private.ts','%2eenv','missing.webp']){
  r=await get('/uploads/products/qa-security/'+path);
  assert.equal(r.status,404,path);
 }
 await writeFile(cover,bundled);
 r=await get('/uploads/products/qa-security/cover.webp');
 assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
 assert.deepEqual(Buffer.from(await r.arrayBuffer()),bundled);
 await writeFile(cover,other);
 r=await get('/uploads/products/qa-security/cover.webp');
 assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
 assert.deepEqual(Buffer.from(await r.arrayBuffer()),other);
 // Start with API_RATE_EXPENSIVE_READ_IP=2 and API_RATE_LOGIN_IP=1.
 // Spoofed forwarding input is ignored because TRUST_PROXY_CIDRS is unset.
 assert.equal((await get('/api/products')).status,200);
 assert.equal((await fetch(base+'/API/products',{method:'HEAD'})).status,200);
 r=await fetch(base+'/api/products',{headers:{'X-Forwarded-For':'203.0.113.2'}});
 assert.equal(r.status,429);assert.equal(r.headers.get('retry-after'),'60');
 assert.equal((await get('/api/categories')).status,200);
 const malformed=()=>fetch(base+'/api/customer/login',{method:'POST',headers:{'Content-Type':'application/json'},body:'{broken'});
 assert.equal((await malformed()).status,400);
 assert.equal((await malformed()).status,429);
 console.log('PASS safe upload roots + blocked symlink/source, stable cover bytes/no-store, mixed-case read budget and untrusted XFF, independent catalog lane, throttle before JSON parse');
}finally{
 await rm(join(media,'sku-04990'),{recursive:true,force:true});
 await rm(join(media,'qa-security'),{recursive:true,force:true});
 await rm(dummy,{force:true});
}
