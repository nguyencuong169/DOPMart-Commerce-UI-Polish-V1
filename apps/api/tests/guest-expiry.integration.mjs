// Run only on a disposable local guest fixture, API built and started with the same DB.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { GuestOrderExpiry,expireGuestOrder } from '../dist/src/guest-order-expiry.js';
const dbUrl=new URL(process.env.DATABASE_URL),base=new URL(process.env.DOP_GUEST_API);
assert.equal(process.env.DOP_GUEST_FIXTURE,'1');
assert.equal(dbUrl.hostname,'127.0.0.1');assert.match(dbUrl.pathname,/^\/dopmart_qa_guest_[a-z0-9_]+$/);
assert.equal(dbUrl.search,'');assert.equal(base.hostname,'127.0.0.1');
const db=new PrismaClient(), endpoint=base.href.replace(/\/$/,'');
const key=()=>randomBytes(32).toString('hex');
async function call(path,body,token,method='POST'){
 const r=await fetch(endpoint+path,{method,headers:{'content-type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 return {status:r.status,data:await r.json().catch(()=>null)};
}
async function ok(...args){const r=await call(...args);assert.ok(r.status<300,JSON.stringify(r));return r.data;}
const inventory=productId=>db.inventory.findUniqueOrThrow({where:{productId}});
async function make(lines){
 const k=key(),q=await ok('/commerce/guest/quote',{key:k,lines});
 const body={key:k,lines,delivery:{method:'pickup'},reviewToken:q.reviewToken,expectedTotal:q.total};
 return {body,order:await ok('/commerce/guest/checkout',body)};
}
const old=new Date(Date.now()-61*60_000),cutoff=new Date(Date.now()-60*60_000);
const age=id=>db.order.update({where:{id},data:{createdAt:old}});
try{
 assert.equal(await db.order.count(),0);
 const staff=(await ok('/auth/login',{email:process.env.DOP_GUEST_STAFF_EMAIL,password:process.env.DOP_GUEST_STAFF_PASSWORD})).accessToken;
 await db.productUnit.create({data:{id:'guest-pack',productId:'GUEST-QA',name:'Vỉ 4',price:48000,multiplier:4,isDefault:false}});
 await db.combo.create({data:{id:'guest-combo',code:'QA-COMBO-EXPIRY',name:'Combo QA',comboPrice:20000,quantityLimit:10,items:{create:[{productId:'GUEST-QA',qty:1},{productId:'GUEST-OTHER',qty:1}]}}});
 const expired=await make([{productId:'combo:guest-combo',unitId:'',quantity:1},{productId:'GUEST-QA',unitId:'guest-pack',quantity:2}]);
 const confirmed=await make([{productId:'GUEST-QA',unitId:'guest-unit',quantity:1}]);
 await ok('/admin/orders/'+confirmed.order.id,{status:'confirmed',expectedStatus:'pending'},staff,'PATCH');
 const normal=await db.customer.create({data:{name:'QA',email:'normal@example.invalid'}});
 const normalOrder=await db.order.create({data:{customerId:normal.id,checkoutKey:'normal-qa',sourceChannel:'dop_app',total:1000,status:'pending'}});
 assert.equal((await inventory('GUEST-QA')).reservedQuantity,10);
 assert.equal((await inventory('GUEST-OTHER')).reservedQuantity,1);
 assert.equal((await db.combo.findUnique({where:{id:'guest-combo'}})).quantitySold,1);
 const pendingStatus=await ok('/commerce/guest/status',{key:expired.body.key});
 assert.equal(pendingStatus.status,'pending');assert.ok(pendingStatus.expiresAt);
 assert.deepEqual(Object.keys(pendingStatus).sort(),['expiresAt','id','method','status','total']);
 assert.equal((await call('/commerce/guest/status',{key:key()})).status,404);
 await Promise.all([expired.order.id,confirmed.order.id,normalOrder.id].map(age));
 const attempts=await Promise.all([expireGuestOrder(db,expired.order.id,cutoff),expireGuestOrder(db,expired.order.id,cutoff)]);
 assert.deepEqual(attempts.sort(),[false,true]);
 assert.equal((await inventory('GUEST-QA')).reservedQuantity,1);
 assert.equal((await inventory('GUEST-QA')).quantity,40);
 assert.equal((await inventory('GUEST-OTHER')).reservedQuantity,0);
 assert.equal((await db.combo.findUnique({where:{id:'guest-combo'}})).quantitySold,0);
 assert.equal((await db.order.findUnique({where:{id:confirmed.order.id}})).status,'confirmed');
 assert.equal((await db.order.findUnique({where:{id:normalOrder.id}})).status,'pending');
 assert.equal(await expireGuestOrder(db,confirmed.order.id,cutoff),false);
 assert.equal(await expireGuestOrder(db,normalOrder.id,cutoff),false);
 assert.equal(await db.auditLog.count({where:{action:'GUEST_ORDER_EXPIRED:'+expired.order.id,staffId:null}}),1);
 assert.equal(await db.staffNotification.count({where:{kind:'guest_order_expired',href:'/orders?order='+expired.order.id}}),1);
 const admin=await ok('/admin/orders/'+expired.order.id,undefined,staff,'GET');
 assert.equal(admin.status,'cancelled');assert.equal(admin.statusHistory.find(e=>e.status==='cancelled').staffName,'Hệ thống · hết thời gian chờ');
 const status=await ok('/commerce/guest/status',{key:expired.body.key});
 assert.equal(status.status,'cancelled');assert.equal(status.expiresAt,null);
 const replay=await ok('/commerce/guest/checkout',expired.body);
 assert.deepEqual(replay,{...expired.order,status:'cancelled'});
 assert.equal((await call('/admin/orders/'+expired.order.id,{status:'confirmed',expectedStatus:'pending'},staff,'PATCH')).status,409);
 console.log('PASS pending-only expiry, exact pack/combo stock restore, quota restore, one audit/notification, replay and private status');
 const raced=await make([{productId:'GUEST-OTHER',unitId:'',quantity:1}]);
 await age(raced.order.id);
 const [expiry,staffResult]=await Promise.all([expireGuestOrder(db,raced.order.id,cutoff),call('/admin/orders/'+raced.order.id,{status:'confirmed',expectedStatus:'pending'},staff,'PATCH')]);
 const final=(await db.order.findUnique({where:{id:raced.order.id}})).status;
 assert.ok(['confirmed','cancelled'].includes(final));
 if(final==='cancelled'){assert.equal(expiry,true);assert.equal(staffResult.status,409);assert.equal((await inventory('GUEST-OTHER')).reservedQuantity,0);}
 else{assert.equal(expiry,false);assert.equal(staffResult.status,200);assert.equal((await inventory('GUEST-OTHER')).reservedQuantity,1);}
 console.log('PASS staff confirmation versus expiry CAS; exactly one winner');
 const scheduled=await make([{productId:'GUEST-QA',unitId:'guest-unit',quantity:1}]);
 await age(scheduled.order.id);
 const reaper=new GuestOrderExpiry(db); reaper.onModuleInit();
 try {
  for(let i=0;i<50;i++){
   if((await db.order.findUnique({where:{id:scheduled.order.id}})).status==='cancelled')break;
   await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.equal((await db.order.findUnique({where:{id:scheduled.order.id}})).status,'cancelled');
  assert.equal((await inventory('GUEST-QA')).reservedQuantity,1);
 }finally{await reaper.onModuleDestroy();}
 console.log('PASS scheduled worker starts, releases stale pending order, stops safely');
}finally{await db.$disconnect();}
