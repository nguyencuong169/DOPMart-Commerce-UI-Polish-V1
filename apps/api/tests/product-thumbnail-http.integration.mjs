// Run after API build against an explicitly disposable loopback QA server.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import sharp from 'sharp';
import http from 'node:http';
assert.equal(process.env.DOP_DISPOSABLE_IMAGE_QA,'1');
const api=new URL(process.env.DOP_IMAGE_QA_ORIGIN??'http://127.0.0.1:3000');
assert.equal(api.hostname,'127.0.0.1');
const name=new URL(process.env.DATABASE_URL??'postgresql://invalid/');
assert.equal(name.hostname,'127.0.0.1');assert.match(name.pathname,/^\/dopmart_qa_/);
const path='/uploads/products/sku-00355/packshot.webp',original=await readFile(new URL('../uploads/products/sku-00355/packshot.webp',import.meta.url));
const source=await fetch(api.origin+path);
assert.equal(source.status,200);assert.deepEqual(Buffer.from(await source.arrayBuffer()),original);
const metadata=await sharp(original).metadata();
for(const width of [320,640]){
 const url=api.origin+path+'?w='+width;
 const response=await fetch(url);assert.equal(response.status,200);
 assert.match(response.headers.get('content-type'),/image\/webp/);
 const bytes=Buffer.from(await response.arrayBuffer()),m=await sharp(bytes).metadata();
 assert.equal(m.width,width);assert.equal(m.height,Math.round(metadata.height*width/metadata.width));
 assert.equal(m.hasAlpha,metadata.hasAlpha);assert.ok(bytes.length<original.length);
 assert.match(response.headers.get('cache-control'),/must-revalidate/);
 const etag=response.headers.get('etag');assert.ok(etag);
 const conditional=await new Promise((resolve,reject)=>http.get(url,{headers:{'if-none-match':etag}},res=>{res.resume();res.on('end',()=>resolve(res.statusCode));}).on('error',reject));
 assert.equal(conditional,304);
 assert.equal((await fetch(url,{method:'HEAD'})).status,200);
 // Generated generation-specific name must never be exposed as a public path.
 const generatedName=etag.replaceAll('"','');
 assert.equal((await fetch(api.origin+'/uploads/products/.thumbnails/'+generatedName)).status,404);
 console.log('HTTP thumbnail',width,original.length,bytes.length);
}
// Unsupported hints leave the exact original; no arbitrary input can trigger a resize.
for(const q of ['?w=999','?w=320&w=640']){
 const response=await fetch(api.origin+path+q);
 // A stricter ingress/API may reject invalid queries rather than serve originals.
 assert.ok([200,400].includes(response.status));
 if(response.status===200)assert.deepEqual(Buffer.from(await response.arrayBuffer()),original);
}
console.log('PASS real HTTP: original, two responsive sizes, generation ETag/304, HEAD, hidden cache, bounded width.');
