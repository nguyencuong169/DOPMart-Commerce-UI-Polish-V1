// Durable guest cart transfer and guest-order reconciliation, isolated guest fixture only.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {PrismaClient} from '@prisma/client';
import {digest,randomToken} from '../dist/src/security.js';
const url=new URL(process.env.DATABASE_URL),base=new URL(process.env.DOP_SECURITY_API);
assert.equal(process.env.DOP_SECURITY_FIXTURE,'1');
assert.equal(url.hostname,'127.0.0.1');assert.match(url.pathname,/^\/dopmart_qa_guest_[a-z0-9_]+$/);
assert.equal(base.hostname,'127.0.0.1');assert.equal(url.search,'');
const db=new PrismaClient(),sku='CLAIM-QA',other='CLAIM-OTHER',unit='claim-lon',pack='claim-four',combo='claim-combo';
async function account(){const c=await db.customer.create({data:{name:'QA claim',email:randomUUID()+'@example.invalid'}});const token=randomToken();await db.customerSession.create({data:{hash:digest(token),customerId:c.id,expiresAt:new Date(Date.now()+3600000)}});return {...c,token};}
async function call(c,path,method='GET',body){
 const r=await fetch(base.href.replace(/\/$/,'')+path,{method,headers:{...(c?{Authorization:'Bearer '+c.token}:{}),'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 return {status:r.status,body:await r.json()};
}
const claim=(c,b)=>call(c,'/commerce/cart/claim','POST',b);
const set=(c,id,quantity,unitId='')=>call(c,'/commerce/cart/'+encodeURIComponent(id),'PUT',{quantity,unitId});
const rows=c=>db.cartItem.findMany({where:{customerId:c.id},select:{productId:true,unitId:true,quantity:true},orderBy:[{productId:'asc'},{unitId:'asc'}]});
const request=(quantity=2,productId=sku,unitId=unit,unitMultiplier=1)=>({requestId:randomUUID(),productId,unitId,unitMultiplier,quantity});
const guest=async()=>{
 const key=randomBytes(32).toString('hex'),lines=[{productId:sku,unitId:unit,quantity:1}];
 const q=await call(null,'/commerce/guest/quote','POST',{key,lines});assert.equal(q.status,201);
 return {body:{key,lines,delivery:{method:'pickup'},reviewToken:q.body.reviewToken,expectedTotal:q.body.total},proof:{recoveryId:q.body.recoveryId,recoveryProof:q.body.recoveryProof}};
};
const reconcile=(proof,abandon=false)=>call(null,'/commerce/guest/reconcile','POST',{...proof,abandon});
const postGuest=b=>call(null,'/commerce/guest/checkout','POST',b);
try{
 const common={unit:'Lon',brand:'QA',origin:'',shelfLife:'',calories:'',sugar:'',sodium:'',protein:'',category:'drinks',badge:'',desc:'',price:12000,active:true,inventory:{create:{quantity:40}}};
 for(const id of [sku,other])await db.product.create({data:{id,name:id,...common}});
 await db.productUnit.createMany({data:[{id:unit,productId:sku,name:'Lon',price:12000,multiplier:1,isDefault:true},{id:pack,productId:sku,name:'Lốc 4',price:44000,multiplier:4}]});
 const c=await account(),b=request();
 assert.equal((await claim(null,b)).status,401);
 assert.equal((await set(c,sku,3,'')).status,200);
 const concurrent=await Promise.all([claim(c,b),claim(c,b)]);
 assert.deepEqual(concurrent.map(r=>r.status),[201,201]);
 assert.equal(concurrent.filter(r=>r.body.replayed).length,1);
 assert.deepEqual(await rows(c),[{productId:sku,unitId:unit,quantity:5}]);
 assert.equal((await claim(c,{...b,quantity:3})).status,409);
 await set(c,sku,0,unit);
 assert.equal((await claim(c,b)).body.replayed,true);assert.deepEqual(await rows(c),[]);
 assert.deepEqual((await claim(c,request(1,sku,pack,6))).body,{added:0,replayed:false});
 const unavailable=request(1,sku,'deleted-unit');
 assert.deepEqual((await claim(c,unavailable)).body,{added:0,replayed:false});
 await db.productUnit.create({data:{id:'deleted-unit',productId:sku,name:'New unit',price:12000,multiplier:1}});
 assert.deepEqual((await claim(c,unavailable)).body,{added:0,replayed:true});
 assert.deepEqual(await rows(c),[]);
 console.log('PASS same-key concurrency, owner auth, alias merge, exact replay after cart cleared, wrong payload rejected and unavailable unit terminal');
 await db.combo.create({data:{id:combo,code:'CLAIM-QA-COMBO',name:'Combo QA claim',comboPrice:18000,items:{create:[{productId:sku,qty:1},{productId:other,qty:1}]}}});
 await db.inventory.update({where:{productId:sku},data:{quantity:7}});
 const mixed=await account();
 assert.equal((await claim(mixed,request(1,sku,pack,4))).body.added,1);
 assert.equal((await claim(mixed,request(2,'combo:'+combo,'',1))).body.added,2);
 const partial=request(4);assert.equal((await claim(mixed,partial)).body.added,1);
 assert.equal((await claim(mixed,partial)).body.added,1);
 assert.equal((await call(mixed,'/commerce/quote','POST',{})).status,201);
 assert.equal((await db.inventory.findUnique({where:{productId:sku}})).reservedQuantity,0);
 await db.inventory.update({where:{productId:sku},data:{quantity:40}});
 console.log('PASS shared physical stock including pack + combo + single, partial count replay, no stock hold');
 const pending=await guest();
 assert.equal((await reconcile({...pending.proof,recoveryProof:'0'.repeat(64)},true)).status,400);
 assert.equal((await reconcile(pending.proof)).body.outcome,'pending');
 const abandoned=await reconcile(pending.proof,true);assert.deepEqual(abandoned.body,{outcome:'retained'});
 assert.equal((await postGuest(pending.body)).body.code,'GUEST_RECONCILED');
 assert.equal((await reconcile(pending.proof)).body.outcome,'retained');
 const committed=await guest(),order=await postGuest(committed.body);assert.equal(order.status,201);
 assert.deepEqual((await reconcile(committed.proof,true)).body,{outcome:'consumed'});
 assert.equal((await postGuest(committed.body)).body.id,order.body.id);
 assert.equal(await db.order.count({where:{id:order.body.id}}),1);
 console.log('PASS outcome-only proof, tamper rejected, abandoned attempt fenced, committed receipt never cancelled');
 for(let i=0;i<4;i++){
   const race=await guest(),[sent,settled]=await Promise.all([postGuest(race.body),reconcile(race.proof,true)]);
   assert.equal(settled.status,201);
   const status=await reconcile(race.proof);
   if(status.body.outcome==='consumed'){
     assert.equal(settled.body.outcome,'consumed');
     assert.equal((await postGuest(race.body)).status,201);
   }else{
     assert.equal(settled.body.outcome,'retained');
     assert.notEqual(sent.status,201);
     assert.equal((await postGuest(race.body)).body.code,'GUEST_RECONCILED');
   }
 }
 console.log('PASS concurrent guest checkout versus abandon: either one committed order or no late write');
}finally{await db.$disconnect();}
