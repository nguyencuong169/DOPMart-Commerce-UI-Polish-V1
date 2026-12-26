// Dedicated local fixture only. Start API with GUEST_MAX_PENDING_ORDERS=1.
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {PrismaClient} from '@prisma/client';
const url=new URL(process.env.DATABASE_URL),base=new URL(process.env.DOP_GUEST_API);
assert.equal(process.env.DOP_GUEST_FIXTURE,'1');
assert.equal(url.hostname,'127.0.0.1');assert.match(url.pathname,/^\/dopmart_qa_guest_[a-z0-9_]+$/);
assert.equal(url.search,'');assert.equal(base.hostname,'127.0.0.1');
const db=new PrismaClient(),endpoint=base.href.replace(/\/$/,'');
const digest=x=>createHash('sha256').update(x).digest('hex');
async function call(path,body,token,method='POST'){
 const r=await fetch(endpoint+path,{method,headers:{...(body instanceof FormData?{}:{'content-type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:body instanceof FormData?body:JSON.stringify(body)});
 return {status:r.status,data:await r.json().catch(()=>null)};
}
async function ok(...args){const r=await call(...args);assert.ok(r.status<300,JSON.stringify(r));return r.data;}
try{
 assert.equal(await db.order.count(),0);
 const staff=(await ok('/auth/login',{email:process.env.DOP_GUEST_STAFF_EMAIL,password:process.env.DOP_GUEST_STAFF_PASSWORD})).accessToken;
 async function draft(productId,unitId){
  const lines=[{productId,unitId,quantity:2}];
  const key=randomBytes(32).toString('hex');
  const q=await ok('/commerce/guest/quote',{key,lines});
  return {key,lines,delivery:{method:'pickup'},reviewToken:q.reviewToken,expectedTotal:q.total};
 }
 const [one,two]=await Promise.all([draft('GUEST-QA','guest-unit'),draft('GUEST-OTHER','')]);
 const results=await Promise.all([one,two].map(b=>call('/commerce/guest/checkout',b)));
 assert.equal(results.filter(r=>r.status===201).length,1,JSON.stringify(results));
 assert.ok(results.some(r=>[429,409].includes(r.status)));
 const winner=results[0].status===201?0:1,orders=[one,two];
 const id=results[winner].data.id;
 const winnerProduct=orders[winner].lines[0].productId;
 const loserProduct=orders[1-winner].lines[0].productId;
 assert.equal((await call('/commerce/guest/checkout',orders[1-winner])).status,429);
 assert.equal((await ok('/commerce/guest/checkout',orders[winner])).id,id);
 assert.equal(await db.order.count(),1);
 assert.equal((await db.inventory.findUnique({where:{productId:winnerProduct}})).reservedQuantity,2);
 assert.equal((await db.inventory.findUnique({where:{productId:loserProduct}})).reservedQuantity,0);
 await ok('/admin/orders/'+id,{status:'cancelled',expectedStatus:'pending'},staff,'PATCH');
 assert.equal((await db.inventory.findUnique({where:{productId:winnerProduct}})).reservedQuantity,0);
 await ok('/commerce/guest/checkout',orders[1-winner]);
 console.log('PASS guest active pending cap, concurrent keys, replay while capped, manual cancel admits new request');
 const actors=[];
 for(const n of ['owner','other']){
  const c=await db.customer.create({data:{name:n,email:n+'@example.invalid'}});
  const token=randomBytes(32).toString('hex');
  await db.customerSession.create({data:{hash:digest(token),customerId:c.id,expiresAt:new Date(Date.now()+3600000)}});
  actors.push({id:c.id,token});
 }
 const p=await db.classifiedPost.create({data:{ownerId:actors[0].id,requestId:randomBytes(16).toString('hex'),type:'Cần bán',title:'QA',body:'QA',contact:'QA',expiresAt:new Date(Date.now()+3600000)}});
 const product=await db.product.findUniqueOrThrow({where:{id:'GUEST-PARTNER-QA'}});
 await db.partnerStore.update({where:{id:product.partnerStoreId},data:{ownerCustomerId:actors[0].id,status:'ACTIVE'}});
 const malformed=async(path,token)=>fetch(endpoint+path,{method:'POST',headers:{'content-type':'multipart/form-data',...(token?{Authorization:'Bearer '+token}:{})},body:'invalid multipart without boundary'});
 const route='/commerce/classifieds/'+p.id+'/images';
 const seller='/seller/products/'+product.id+'/image';
 for(const path of [route,seller,'/seller/logo','/admin/products/GUEST-OTHER/images','/admin/categories/drinks/images'])assert.equal((await malformed(path)).status,401,path);
 assert.equal((await malformed(route,actors[1].token)).status,404);
 assert.equal((await malformed(seller,actors[1].token)).status,404);
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2ZsAAAAASUVORK5CYII=','base64');
 const form=()=>{const f=new FormData();f.append('file',new Blob([png],{type:'image/png'}),'qa.png');return f;};
 assert.equal((await call(route,form(),actors[0].token)).status,201);
 assert.equal((await call(seller,form(),actors[0].token)).status,201);
 assert.equal((await call('/seller/logo',form(),actors[0].token)).status,201);
 assert.equal((await call('/admin/products/GUEST-OTHER/images',form(),staff)).status,201);
 assert.equal((await call('/admin/categories/drinks/images',form(),staff)).status,201);
 const extra=form();extra.append('ignored','value');
 assert.equal((await call(route,extra,actors[0].token)).status,400);
 console.log('PASS authorization & ownership before invalid multipart parse; five valid uploads; unexpected field rejected');
 await db.order.createMany({data:[1,2,3].map(i=>({customerId:actors[0].id,total:i,status:'completed',createdAt:new Date(Date.now()+i*1000)}))});
 const full=await ok('/commerce/orders',undefined,actors[0].token,'GET');
 const page=await ok('/commerce/orders?page=2&limit=1',undefined,actors[0].token,'GET');
 assert.equal(full.length,3);assert.equal(page.length,1);assert.equal(page[0].id,full[1].id);
 assert.equal((await call('/commerce/orders?limit=101',undefined,actors[0].token,'GET')).status,400);
 console.log('PASS customer history array response, bounded page, invalid limit');
}finally{await db.$disconnect();}
