// Run only against a disposable guest fixture; exact review + replay uses the real API and DB.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PrismaClient} from '@prisma/client';
import {digest,randomToken} from '../dist/src/security.js';
const url=new URL(process.env.DATABASE_URL),base=new URL(process.env.DOP_SECURITY_API);
assert.equal(process.env.DOP_SECURITY_FIXTURE,'1');
assert.equal(url.hostname,'127.0.0.1');assert.match(url.pathname,/^\/dopmart_qa_guest_[a-z0-9_]+$/);
assert.equal(base.hostname,'127.0.0.1');
const db=new PrismaClient(),sku='REBUY-QA',other='REBUY-OTHER',newSku='REBUY-NEW',unit='rebuy-lon',combo='rebuy-combo';
async function account(){const c=await db.customer.create({data:{name:'QA',email:randomUUID()+'@example.invalid'}});const token=randomToken();await db.customerSession.create({data:{hash:digest(token),customerId:c.id,expiresAt:new Date(Date.now()+3600000)}});return {...c,token};}
async function call(c,path,method='GET',body){
 const r=await fetch(base.href.replace(/\/$/,'')+path,{method,headers:{Authorization:'Bearer '+c.token,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 return {status:r.status,body:await r.json()};
}
const add=(c,body)=>call(c,'/commerce/cart/rebuy','POST',body);
const set=(c,id,quantity,unitId='',expectedQuantity)=>call(c,'/commerce/cart/'+encodeURIComponent(id),'PUT',{quantity,unitId,...(expectedQuantity===undefined?{}:{expectedQuantity})});
const rows=c=>db.cartItem.findMany({where:{customerId:c.id},select:{productId:true,unitId:true,quantity:true},orderBy:{productId:'asc'}});
const sum=async c=>(await rows(c)).reduce((n,r)=>n+r.quantity,0);
const single=(quantity=1)=>({productId:sku,unitId:unit,unitName:'Lon',unitMultiplier:1,quantity,unitPrice:12000});
const line=(quantity=1)=>({productId:sku,unitId:unit,quantity,unitMultiplier:1,unitPrice:12000});
const oldCombo=(quantity=1)=>[{...single(quantity),sourceComboId:combo},{productId:other,unitName:'Lon',unitMultiplier:1,quantity,unitPrice:6000,sourceComboId:combo}];
const signature=JSON.stringify([[other,'','Lon',1,1],[sku,unit,'Lon',1,1]].sort((a,b)=>JSON.stringify(a.slice(0,4))<JSON.stringify(b.slice(0,4))?-1:1));
const comboLine=(quantity=1)=>({productId:'combo:'+combo,unitId:'',quantity,unitMultiplier:1,unitPrice:18000,comboSignature:signature});
async function old(c,items,withCombo=false){return db.order.create({data:{customerId:c.id,status:'completed',total:items.reduce((n,i)=>n+i.quantity*i.unitPrice,0),items:{create:items},...(withCombo?{combos:{create:[{comboId:combo,name:'Combo QA',quantity:items.find(i=>i.sourceComboId).quantity,unitPrice:18000}]}}:{})}});}
const body=(o,lines,groupId=null)=>({requestId:randomUUID(),orderId:o.id,lines,groupId});
try{
 const common={unit:'Lon',brand:'QA',origin:'',shelfLife:'',calories:'',sugar:'',sodium:'',protein:'',category:'drinks',badge:'',desc:'',price:12000,active:true,inventory:{create:{quantity:10}}};
 for(const id of [sku,other,newSku])await db.product.create({data:{id,name:id,...common}});
 await db.productUnit.create({data:{id:unit,productId:sku,name:'Lon',price:12000,multiplier:1,isDefault:true}});
 await db.combo.create({data:{id:combo,code:'REBUY-INTEGRATION',name:'Combo QA',comboPrice:18000,items:{create:[{productId:sku,qty:1},{productId:other,qty:1}]}}});
 const c=await account(),o=await old(c,[single(2)]),b=body(o,[line(2)]);
 assert.equal((await set(c,sku,1,unit)).status,200);
 // A second tab's successful edit must not be overwritten by the additive operation.
 assert.equal((await set(c,sku,2,unit,1)).status,200);
 const concurrent=await Promise.all([add(c,b),add(c,b)]);
 assert.deepEqual(concurrent.map(r=>r.status),[201,201]);assert.equal(concurrent.filter(r=>r.body.replayed).length,1);
 assert.equal(await sum(c),4);assert.equal(await db.cartRebuy.count({where:{customerId:c.id}}),1);
 assert.equal((await set(c,sku,3,unit,2)).status,409);assert.equal(await sum(c),4);
 assert.equal((await set(c,sku,0,unit,4)).status,200);assert.equal(await sum(c),0);
 assert.equal((await add(c,b)).body.replayed,true);assert.equal(await sum(c),0);
 assert.equal((await add(c,{...b,lines:[line(3)]})).status,409);
 assert.equal((await add(await account(),b)).status,404);
 assert.equal((await add(c,body(o,[{productId:newSku,unitId:'',quantity:1,unitMultiplier:1,unitPrice:12000}]))).status,409);
 console.log('PASS concurrent same key, additive fresh stock, CAS stale write rejected, cleared-cart replay, payload binding and owner isolation');
 const alias=await account(),a=await old(alias,[single(2)]);
 await db.inventory.update({where:{productId:sku},data:{quantity:200}});
 assert.equal((await set(alias,sku,98,'')).status,200);
 assert.equal((await add(alias,body(a,[line(2)]))).status,409);assert.equal(await sum(alias),98);
 assert.equal((await add(alias,body(a,[line(1)]))).status,201);
 assert.deepEqual(await rows(alias),[{productId:sku,unitId:unit,quantity:99}]);
 console.log('PASS canonical default alias, 99 cap, no partial change on rejected batch');
 const mixed=await account(),m=await old(mixed,[...oldCombo(3),single(3)],true);
 await db.inventory.update({where:{productId:sku},data:{quantity:4}});
 assert.equal((await add(mixed,body(m,[comboLine(3),line(3)]))).status,409);assert.equal(await sum(mixed),0);
 assert.equal((await add(mixed,body(m,[comboLine(3),line(1)]))).status,201);assert.equal(await sum(mixed),4);
 assert.equal((await call(mixed,'/commerce/quote','POST',{})).status,201);
 await db.comboItem.updateMany({where:{comboId:combo,productId:other},data:{productId:newSku}});
 const changed=await account(),ch=await old(changed,oldCombo(1),true);
 assert.equal((await add(changed,body(ch,[comboLine(1)]))).status,409);assert.equal(await sum(changed),0);
 await db.comboItem.updateMany({where:{comboId:combo,productId:newSku},data:{productId:other}});
 console.log('PASS shared combo/base stock, rejected atomic selection, and changed combo at unchanged price');
 const g=await account(),go=await old(g,[single(1)]);
 const room=(await call(g,'/commerce/group-orders','POST',{name:'QA',durationMinutes:30})).body;
 const gb=body(go,[line(1)],room.id);
 assert.equal((await add(g,gb)).status,201);assert.equal(await sum(g),0);
 assert.equal(await db.groupOrderItem.count({where:{groupId:room.id}}),1);
 await call(g,'/commerce/group-orders/'+room.id+'/ready','POST',{});
 assert.equal((await add(g,body(go,[line(1)],room.id))).status,409);
 assert.equal((await add(g,gb)).body.replayed,true);assert.equal(await sum(g),0);
 console.log('PASS group target, ready blocked, original replay remains acknowledged without personal fallback');
}finally{await db.$disconnect();}
