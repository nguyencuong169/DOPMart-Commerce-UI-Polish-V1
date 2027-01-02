// Disposable PostgreSQL only: seed historical orders without touching real stock.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PrismaClient} from '@prisma/client';
import {hashPassword} from '../dist/src/security.js';
const dbUrl=new URL(process.env.DATABASE_URL),apiUrl=new URL(process.env.DOP_SECURITY_API);
assert.equal(process.env.DOP_SECURITY_FIXTURE,'1');
assert.equal(dbUrl.hostname,'127.0.0.1');assert.match(dbUrl.pathname,/^\/dopmart_qa_/);
assert.equal(apiUrl.hostname,'127.0.0.1');
const db=new PrismaClient(),api=apiUrl.href.replace(/\/$/,'');
async function call(path,token,body){
 const r=await fetch(api+path,{method:body===undefined?'GET':'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 return {status:r.status,data:await r.json()};
}
async function ok(...args){const r=await call(...args);assert.ok(r.status<300,JSON.stringify({path:args[0],status:r.status}));return r.data;}
try{
 const [marker]=await db.$queryRaw`SELECT obj_description(to_regnamespace('public'),'pg_namespace') AS marker`;
 assert.equal(marker.marker,'DOP Mart disposable demo database');
 const tag=randomUUID(),password='fixture-'+randomUUID(),email='pagination-'+tag+'@example.invalid';
 const owner=await db.customer.create({data:{name:'QA history',email,passwordHash:hashPassword(password)}});
 const outsider=await db.customer.create({data:{name:'QA other',email:'other-'+email,passwordHash:hashPassword(password)}});
 const product=await db.product.findFirstOrThrow({where:{active:true}});
 const start=Date.now()-125*60_000;
 for(let i=0;i<125;i++){
  const id=tag+'-'+String(i).padStart(3,'0');
  await db.order.create({data:{id,customerId:owner.id,checkoutKey:tag+'-checkout-'+i,total:12000,subtotal:12000,status:i%3===0?'completed':i%3===1?'pending':'cancelled',createdAt:new Date(start+i*60_000),items:{create:{productId:product.id,productNameAtSale:i===0?'Sữa chua ít đường QA':'Snack QA',quantity:1,unitPrice:12000}}}});
 }
 const token=(await ok('/customer/login',undefined,{email,password})).token;
 const other=(await ok('/customer/login',undefined,{email:outsider.email,password})).token;
 const path='/commerce/orders';
 const defaultPage=await ok(path,token);assert.equal(defaultPage.length,20);
 const all=[];for(let page=1;page<=7;page++){
  const p=await ok(path+'?page='+page+'&limit=20&meta=1',token);
  assert.equal(p.total,125);assert.equal(p.counts.all,125);assert.ok(p.items.length<=20);
  all.push(...p.items.map(row=>row.id));
 }
 assert.equal(all.length,125);assert.equal(new Set(all).size,125);assert.equal(all[0],tag+'-124');assert.equal(all.at(-1),tag+'-000');
 const oldest=await ok(path+'?sort=old&limit=1&meta=1',token);assert.equal(oldest.items[0].id,tag+'-000');
 const filter=await ok(path+'?status=delivered&limit=5&meta=1',token);assert.equal(filter.total,42);assert.ok(filter.items.every(o=>o.status==='completed'||o.status==='delivered'));
 const query=await ok(path+'?q=sua%20chua%20it%20duong%20qa&meta=1',token);assert.equal(query.total,1);assert.equal(query.items[0].id,tag+'-000');
 for(const p of ['?id='+tag+'-000','?checkoutKey='+tag+'-checkout-0']){
  const exact=await ok(path+p,token);assert.equal(exact.length,1);assert.equal(exact[0].id,tag+'-000');
  assert.deepEqual(await ok(path+p,other),[]);
 }
 assert.equal((await call(path+'?limit=101',token)).status,400);assert.equal((await call(path+'?id='+tag+'-000&checkoutKey=x',token)).status,400);
 console.log('PASS 125 historical orders, bounded default, all pages unique, old sort, Vietnamese search, status counts, exact old order/recovery and isolation');
}finally{await db.$disconnect();}
