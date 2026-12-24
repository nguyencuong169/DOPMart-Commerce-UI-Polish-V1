// Run only against a dedicated, freshly created fixture with SKU GUEST-QA.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {PrismaClient} from '@prisma/client';
const url=new URL(process.env.DATABASE_URL);
const base=new URL(process.env.DOP_GUEST_API);
assert.equal(process.env.DOP_GUEST_FIXTURE,'1');
assert.equal(url.hostname,'127.0.0.1');
assert.match(url.pathname,/^\/dopmart_qa_guest_/);
assert.equal(base.hostname,'127.0.0.1');
const db=new PrismaClient();
const endpoint=base.href.replace(/\/$/,'');
async function req(path,method='GET',body,token){
 const r=await fetch(endpoint+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 return {status:r.status,body:await r.json()};
}
async function ok(...args){const r=await req(...args);assert.ok(r.status>=200&&r.status<300,args[0]+' '+r.status+' '+JSON.stringify(r.body));return r.body;}
const key=()=>randomBytes(32).toString('hex');
const line={productId:'GUEST-QA',unitId:'guest-unit',quantity:2};
const quote=async(k,lines=[line])=>ok('/commerce/guest/quote','POST',{key:k,lines});
try{
 const inventory=()=>db.inventory.findUniqueOrThrow({where:{productId:line.productId}});
 const start=await inventory();assert.equal(start.reservedQuantity,0);
 const k=key(),q=await quote(k);assert.equal(q.total,24000);assert.equal(q.items[0].unitPrice,12000);
 const orderBody={key:k,lines:[line],delivery:{method:'pickup'},reviewToken:q.reviewToken,expectedTotal:q.total};
 const wrong=await req('/commerce/guest/checkout','POST',{...orderBody,expectedTotal:1});
 assert.equal(wrong.status,409);assert.equal((await inventory()).reservedQuantity,0);
 const results=await Promise.all([ok('/commerce/guest/checkout','POST',orderBody),ok('/commerce/guest/checkout','POST',orderBody)]);
 assert.equal(results[0].id,results[1].id);assert.deepEqual(Object.keys(results[0]).sort(),['id','method','status','total']);
 assert.equal((await inventory()).reservedQuantity,2);
 const pickup=await db.order.findUniqueOrThrow({where:{id:results[0].id},include:{customer:true,items:true}});
 assert.equal(pickup.phone,'');assert.equal(pickup.address,'Tự đến lấy tại DOP Mart');assert.equal(pickup.customer.passwordHash,null);
 assert.equal(await db.customerNotification.count({where:{customerId:pickup.customerId}}),0);
 assert.equal(await db.staffNotification.count({where:{kind:'order_placed'}}),1);
 assert.equal((await req('/commerce/orders')).status,401);
 const login=await req('/customer/login','POST',{email:pickup.customer.email,password:'test-password-long'});
 assert.equal(login.status,401);
 const register=await req('/customer/register','POST',{email:'reserved@dopmart.invalid',name:'QA',password:'test-password-long'});
 assert.equal(register.status,400);
 const k2=key(),q2=await quote(k2);
 assert.equal((await req('/commerce/guest/checkout','POST',{key:k2,lines:[line],delivery:{method:'delivery',name:'QA',floor:'15'},reviewToken:q2.reviewToken,expectedTotal:q2.total})).status,400);
 const d=await ok('/commerce/guest/checkout','POST',{key:k2,lines:[line],delivery:{method:'delivery',name:'Người nhận QA',floor:'20',note:'Bàn QA',phone:''},reviewToken:q2.reviewToken,expectedTotal:q2.total});
 const delivery=await db.order.findUniqueOrThrow({where:{id:d.id}});
 assert.notEqual(delivery.customerId,pickup.customerId);assert.equal(delivery.phone,'');assert.equal(delivery.address,'DOP giao hàng · Tầng 20 · Ghi chú: Bàn QA');
 assert.equal(delivery.recipient,'Người nhận QA');assert.equal((await inventory()).reservedQuantity,4);
 const noPartner=await req('/commerce/guest/quote','POST',{key:key(),lines:[{productId:'GUEST-PARTNER-QA',unitId:'',quantity:1}]});
 assert.equal(noPartner.status,400);assert.equal(noPartner.body.code,'GUEST_PARTNER_LOGIN');
 const {accessToken:staff}=await ok('/auth/login','POST',{email:process.env.DOP_GUEST_STAFF_EMAIL,password:process.env.DOP_GUEST_STAFF_PASSWORD});
 const detail=await ok('/admin/orders/'+pickup.id,'GET',undefined,staff); assert.equal(detail.guestFulfillment,'pickup');
 await ok('/admin/orders/'+pickup.id,'PATCH',{status:'confirmed',expectedStatus:'pending'},staff);
 assert.equal((await req('/admin/orders/'+pickup.id,'PATCH',{status:'shipping',expectedStatus:'confirmed'},staff)).status,409);
 await ok('/admin/orders/'+pickup.id,'PATCH',{status:'completed',expectedStatus:'confirmed'},staff);
 assert.equal((await inventory()).quantity,start.quantity-2);assert.equal((await inventory()).reservedQuantity,2);
 await ok('/admin/orders/'+delivery.id,'PATCH',{status:'cancelled',expectedStatus:'pending'},staff);
 assert.equal((await inventory()).reservedQuantity,0);
 assert.equal(await db.order.count({where:{sourceChannel:'dop_app',customerId:{startsWith:'dop-guest-order-'}}}),2);
 const worklist=await ok('/admin/customers/worklist','GET',undefined,staff);assert.equal(worklist.summary.registered,0);
 // An abandoned, already-confirmed pickup remains actionable across shifts.
 // This mutation is limited to the explicitly guarded disposable fixture.
 await db.inventory.update({where:{productId:line.productId},data:{quantity:1}});
 const single=[{...line,quantity:1}];
 const from=new Date(Date.now()-3600000).toISOString(),to=new Date(Date.now()+3600000).toISOString();
 const finance=()=>ok('/admin/reports/revenue?'+new URLSearchParams({from,to}),'GET',undefined,staff);
 const before=(await finance()).summary;
 async function placeSingle(){
   const k=key(),q=await quote(k,single);
   return ok('/commerce/guest/checkout','POST',{key:k,lines:single,delivery:{method:'pickup'},reviewToken:q.reviewToken,expectedTotal:q.total});
 }
 const missed=await placeSingle();
 await ok('/admin/orders/'+missed.id,'PATCH',{status:'confirmed',expectedStatus:'pending'},staff);
 await db.order.update({where:{id:missed.id},data:{createdAt:new Date(Date.now()-48*3600000)}});
 const stock=await inventory();assert.equal(stock.quantity,1);assert.equal(stock.reservedQuantity,1);
 const backlog=await ok('/admin/orders/worklist?'+new URLSearchParams({scope:'backlog',q:missed.id}),'GET',undefined,staff);
 assert.equal(backlog.rows.length,1);assert.equal(backlog.rows[0].id,missed.id);assert.equal(backlog.rows[0].guestFulfillment,'pickup');
 await ok('/admin/orders/'+missed.id,'PATCH',{status:'cancelled',expectedStatus:'confirmed'},staff);
 const released=await inventory();assert.equal(released.quantity,1);assert.equal(released.reservedQuantity,0);
 assert.deepEqual((await finance()).summary,before);
 const collected=await placeSingle();
 assert.notEqual(collected.id,missed.id);
 await ok('/admin/orders/'+collected.id,'PATCH',{status:'confirmed',expectedStatus:'pending'},staff);
 await ok('/admin/orders/'+collected.id,'PATCH',{status:'completed',expectedStatus:'confirmed'},staff);
 assert.equal((await inventory()).quantity,0);assert.equal((await inventory()).reservedQuantity,0);
 const after=(await finance()).summary;
 assert.equal(after.completedOrders,before.completedOrders+1);
 assert.equal(after.completedOrderRevenue,before.completedOrderRevenue+12000);
 console.log('PASS old confirmed no-show found by full guest code; cancel releases last unit without revenue; collection records precisely one sale');
 console.log('PASS guest quote + pickup + delivery + optional phone + retry concurrency + partner rejection + staff inbox + pickup handoff + cancellation + registered customer isolation');
}finally{await db.$disconnect();}
