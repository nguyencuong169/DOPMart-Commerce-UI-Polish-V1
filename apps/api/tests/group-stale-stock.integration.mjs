// Run against a fresh guest-checkout.fixture.mjs database, never a populated DB.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PrismaClient} from '@prisma/client';
const url=new URL(process.env.DATABASE_URL),base=new URL(process.env.DOP_GUEST_API);
assert.equal(process.env.DOP_GUEST_FIXTURE,'1');
assert.equal(url.hostname,'127.0.0.1');assert.match(url.pathname,/^\/dopmart_qa_guest_[a-z0-9_]+$/);
assert.equal(base.hostname,'127.0.0.1');
const db=new PrismaClient(),sku='GUEST-QA',unit='guest-unit',groups='/commerce/group-orders';
async function call(path,method='GET',body,token){
 const response=await fetch(base.href.replace(/\/$/,'')+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 return {status:response.status,data:await response.json()};
}
async function ok(...args){const r=await call(...args);assert.ok(r.status>=200&&r.status<300,args[0]+' '+r.status);return r.data;}
async function customer(name){const c={name,email:randomUUID()+'@example.test',password:'fixture-'+randomUUID()};await ok('/customer/register','POST',c);return (await ok('/customer/login','POST',c)).token;}
const owner=await customer('Group stock owner'),member=await customer('Group stock member');
const {accessToken:staff}=await ok('/auth/login','POST',{email:process.env.DOP_GUEST_STAFF_EMAIL,password:process.env.DOP_GUEST_STAFF_PASSWORD});
const stock=()=>db.inventory.findUniqueOrThrow({where:{productId:sku}});
const adjust=delta=>ok('/admin/inventory/'+sku+'/movements','POST',{delta,reason:'Local group stock test'},staff);
const ready=(g,token)=>ok(groups+'/'+g.id+'/ready','POST',{},token);
const read=(g)=>ok(groups+'/'+g.id,'GET',undefined,owner);
const add=(g,quantity,expectedQuantity)=>ok(groups+'/'+g.id+'/items/'+sku,'PUT',{unitId:unit,quantity,expectedQuantity},owner);
try{
 const initial=await stock();assert.equal(initial.reservedQuantity,0);assert.ok(initial.quantity>=5);
 for(const action of ['ready','remove']){
   const g=await ok(groups,'POST',{name:"Nhóm kiểm thử tồn kho",durationMinutes:30,key:randomUUID()},owner);
   await ok(groups+'/join','POST',{inviteCode:g.inviteCode},member);
   await add(g,5,0);await ready(g,owner);
   await adjust(2-initial.quantity);
   try{
     if(action==='ready')assert.equal((await call(groups+'/'+g.id+'/ready','POST',{},member)).status,409);
     else{
       const id=(await read(g)).members.find(m=>!m.isMe).id;
       await ok(groups+'/'+g.id+'/members/'+id,'DELETE',undefined,owner);
     }
     const state=await read(g);assert.equal(state.status,'OPEN');assert.ok(state.members.every(m=>m.readyAt===null));
     for(const n of [4,3,2]){await add(g,n,n+1);assert.equal((await read(g)).members.find(m=>m.isMe).items[0].quantity,n);}
     assert.equal((await call(groups+'/'+g.id+'/items/'+sku,'PUT',{unitId:unit,quantity:3,expectedQuantity:2},owner)).status,409);
     const ownerReady=await ready(g,owner);if(action==='ready')await ready(g,member);else assert.equal(ownerReady.status,'LOCKED');
     const locked=await read(g);assert.equal(locked.status,'LOCKED');
     const quote=await ok(groups+'/'+g.id+'/quote','POST',{},owner);
     assert.equal(quote.total,24000);
     assert.deepEqual(quote.cartLines.map(row=>[row.id,row.quantity,row.unitPrice]),[[locked.items[0].id,2,12000]]);
     assert.equal((await stock()).reservedQuantity,0);
     await ok(groups+'/'+g.id+'/cancel','POST',{},owner);
   }finally{await adjust(initial.quantity-2);}
   assert.equal((await stock()).quantity,initial.quantity);assert.equal((await stock()).reservedQuantity,0);
 }
 // V1 recovery is opt-in. Legacy clients keep the old locked-room contract.
 for(const phase of ['quote','checkout']){
   const g=await ok(groups,'POST',{name:"Nhóm kiểm thử tồn kho",durationMinutes:30,key:randomUUID()},owner);
   await ok(groups+'/join','POST',{inviteCode:g.inviteCode},member);
   await add(g,5,0);await ready(g,owner);await ready(g,member);
   const path=groups+'/'+g.id;
   const before=await ok(path+'/quote','POST',{reopenOnStockConflict:true},owner);
   const body={key:randomUUID(),recipient:'QA',phone:'0900000000',address:'Bàn QA',payment:'cod',expectedTotal:before.total,reviewToken:before.reviewToken,groupRevision:before.groupRevision};
   await adjust(2-initial.quantity);
   try{
     assert.equal((await call(path+'/quote','POST',{},owner)).status,409);
     assert.equal((await read(g)).status,'LOCKED','old clients do not reopen');
     assert.equal((await call(path+'/quote','POST',{reopenOnStockConflict:true},member)).status,403);
     const result=await call(path+'/'+phase,'POST',{...body,reopenOnStockConflict:true},owner);
     assert.equal(result.status,409);assert.equal(result.data.code,'GROUP_STOCK_REOPENED');
     const reopened=await read(g);assert.equal(reopened.status,'OPEN');assert.ok(reopened.members.every(m=>m.readyAt===null));
     assert.equal(reopened.items[0].quantity,5);assert.equal((await stock()).reservedQuantity,0);
     await add(g,2,5);await ready(g,owner);assert.equal((await read(g)).status,'OPEN');
     await ready(g,member);assert.equal((await read(g)).status,'LOCKED');
     assert.equal((await call(path+'/checkout','POST',{...body,reopenOnStockConflict:true},owner)).data.code,'CHECKOUT_REVIEW_REQUIRED');
     const fresh=await ok(path+'/quote','POST',{reopenOnStockConflict:true},owner);assert.equal(fresh.total,24000);assert.ok(fresh.groupRevision>before.groupRevision);
     await ok(path+'/cancel','POST',{},owner);
   }finally{await adjust(initial.quantity-2);}
   assert.equal((await stock()).reservedQuantity,0);
 }
 // V1 group recovery also covers a partner store closing after the room locks.
 const partnerSku='GUEST-PARTNER-QA';
 const shop='/admin/partner-stores/fixture-partner';
 const partnerStock=()=>db.inventory.findUniqueOrThrow({where:{productId:partnerSku}});
 for(const phase of ['quote','checkout','outside-hours']){
   const g=await ok(groups,'POST',{name:'Nhóm gian hàng tạm nghỉ',durationMinutes:30,key:randomUUID()},owner);
   const path=groups+'/'+g.id;
   await ok(groups+'/join','POST',{inviteCode:g.inviteCode},member);
   await add(g,1,0);
   await ok(path+'/items/'+partnerSku,'PUT',{quantity:1,expectedQuantity:0},member);
   await ready(g,owner);await ready(g,member);
   const before=await ok(path+'/quote','POST',{reopenOnStockConflict:true},owner);
   const body={key:randomUUID(),recipient:'QA',phone:'0900000000',address:'Bàn QA',payment:'cod',expectedTotal:before.total,reviewToken:before.reviewToken,groupRevision:before.groupRevision};
   const inventoryBefore=await Promise.all([stock(),partnerStock()]);
   const orderCount=await db.order.count();
   if(phase==='outside-hours'){
     const vn=new Date(Date.now()+7*3600000),hour=(vn.getUTCHours()+12)%24;
     const hh=String(hour).padStart(2,'0');
     await ok(shop,'PATCH',{dailyHours:hh+':00 - '+hh+':01'},staff);
   }else await ok(shop+'/status','PATCH',{status:'PAUSED',expectedStatus:'ACTIVE'},staff);
   try{
     const endpoint=path+'/'+(phase==='checkout'?'checkout':'quote');
     const legacy=await call(endpoint,'POST',body,owner);
     assert.equal(legacy.status,409);assert.equal(legacy.data.code,'STORE_CLOSED');
     assert.equal((await read(g)).status,'LOCKED');
     assert.equal((await call(path+'/quote','POST',{reopenOnStockConflict:true},member)).status,403);
     const result=await call(endpoint,'POST',{...body,reopenOnStockConflict:true},owner);
     assert.equal(result.status,409);assert.equal(result.data.code,'GROUP_STOCK_REOPENED');
     const reopened=await read(g);
     assert.equal(reopened.status,'OPEN');assert.equal(reopened.revision,before.groupRevision+1);
     assert.ok(reopened.members.every(m=>m.readyAt===null));
     assert.equal(reopened.items.length,2);assert.ok(reopened.items.every(i=>i.quantity===1));
     const duplicate=await call(endpoint,'POST',{...body,reopenOnStockConflict:true},owner);
     assert.equal(duplicate.status,409);assert.equal((await read(g)).revision,reopened.revision);
     assert.equal(await db.order.count(),orderCount);
     assert.deepEqual((await Promise.all([stock(),partnerStock()])).map(i=>[i.quantity,i.reservedQuantity]),inventoryBefore.map(i=>[i.quantity,i.reservedQuantity]));
     await ok(path+'/items/'+partnerSku,'PUT',{quantity:0,expectedQuantity:1},member);
     await ready(g,owner);await ready(g,member);
     const fresh=await ok(path+'/quote','POST',{reopenOnStockConflict:true},owner);
     assert.equal(fresh.total,12000);assert.ok(fresh.groupRevision>before.groupRevision);
     assert.equal((await call(path+'/checkout','POST',{...body,reopenOnStockConflict:true},owner)).data.code,'CHECKOUT_REVIEW_REQUIRED');
     await ok(path+'/cancel','POST',{},owner);
   }finally{
     if(phase==='outside-hours')await ok(shop,'PATCH',{dailyHours:null},staff);
     else await ok(shop+'/status','PATCH',{status:'ACTIVE',expectedStatus:'PAUSED'},staff);
   }
 }
 console.log('PASS V1 paused and outside-hours partner store recovery from quote/checkout, old clients unchanged');
 // A discontinued unit must be removable one step at a time after reopening.
 const unavailable=await ok(groups,'POST',{name:"Nhóm kiểm thử tồn kho",durationMinutes:30,key:randomUUID()},owner);
 await ok(groups+'/join','POST',{inviteCode:unavailable.inviteCode},member);
 await add(unavailable,3,0);
 await ok(groups+'/'+unavailable.id+'/items/GUEST-OTHER','PUT',{quantity:1},member);
 await ready(unavailable,owner);await ready(unavailable,member);
 await db.product.update({where:{id:sku},data:{active:false}});
 try{
   const r=await call(groups+'/'+unavailable.id+'/quote','POST',{reopenOnStockConflict:true},owner);
   assert.equal(r.data.code,'GROUP_STOCK_REOPENED');
   assert.equal((await read(unavailable)).status,'OPEN');
   await add(unavailable,2,3);
   assert.equal((await call(groups+'/'+unavailable.id+'/items/'+sku,'PUT',{unitId:unit,quantity:3,expectedQuantity:2},owner)).status,404);
   await add(unavailable,1,2);await add(unavailable,0,1);
   assert.equal((await read(unavailable)).items.length,1);
   await ready(unavailable,owner);await ready(unavailable,member);
   assert.equal((await read(unavailable)).status,'LOCKED');
   await ok(groups+'/'+unavailable.id+'/cancel','POST',{},owner);
 }finally{await db.product.update({where:{id:sku},data:{active:true}});}
 // HOME-01 H21: a public reviewed combo signature is shared by group reads
 // and the transactional increase. Stock-only changes are not signed.
 const third='H21-'+randomUUID();
 let offer,roomH21,roomShared;
 try{
   await ok('/admin/products','POST',{id:third,name:'H21 món thay thế',category:'drinks',price:12000,unit:'Lon',initialStock:40,active:true},staff);
   offer=await ok('/admin/combos','POST',{name:'H21 kiểm tra combo',comboPrice:20000,items:[{productId:sku,qty:1},{productId:'GUEST-OTHER',qty:1}]},staff);
   const cid='combo:'+offer.id;
   const publicOffer=()=>ok('/products/'+encodeURIComponent(cid));
   const before=await publicOffer();
   assert.equal(before.comboPurchase.signature,(await ok('/combos/'+offer.id)).offerSignature);
   roomH21=await ok(groups,'POST',{name:'H21 điều khoản',durationMinutes:30,key:randomUUID()},owner);
   await ok(groups+'/join','POST',{inviteCode:roomH21.inviteCode},member);
   const path=groups+'/'+roomH21.id+'/items/'+encodeURIComponent(cid);
   await ok(path,'PUT',{quantity:1},member); // legacy caller
   const snapshot=await read(roomH21);
   assert.equal(snapshot.members.find(m=>!m.isMe).items[0].product.comboPurchase.signature,before.comboPurchase.signature);
   await ok('/admin/combos/'+offer.id,'PUT',{comboPrice:20000,items:[{productId:third,qty:1},{productId:'GUEST-OTHER',qty:1}]},staff);
   const after=await publicOffer();
   assert.deepEqual([before.name,before.price,before.oldPrice,before.inventory.quantity],[after.name,after.price,after.oldPrice,after.inventory.quantity]);
   assert.notEqual(after.comboPurchase.signature,before.comboPurchase.signature);
   const stale=await call(path,'PUT',{quantity:1,expectedQuantity:0,expectedOfferSignature:before.comboPurchase.signature},owner);
   assert.equal(stale.status,409);assert.equal(stale.data.code,'COMBO_OFFER_CHANGED');
   assert.equal((await read(roomH21)).members.find(m=>m.isMe).items.length,0);
   assert.equal((await db.groupOrderItem.count({where:{groupId:roomH21.id}})),1);
   // PRODUCT-LIST-02: the same reviewed terms are enforced transactionally
   // for a personal cart, not just rooms. No row on stale or malformed terms.
   const personal='/commerce/cart/'+encodeURIComponent(cid);
   const bad=await call(personal,'PUT',{quantity:1,expectedQuantity:0,reviewedBrowse:true,expectedOfferSignature:'invalid'},owner);
   assert.equal(bad.status,400);
   const personalStale=await call(personal,'PUT',{quantity:1,expectedQuantity:0,reviewedBrowse:true,expectedOfferSignature:before.comboPurchase.signature},owner);
   assert.equal(personalStale.status,409);assert.equal(personalStale.data.code,'COMBO_OFFER_CHANGED');
   assert.equal(await db.cartItem.count({where:{productId:cid}}),0);
   await ok(personal,'PUT',{quantity:2,expectedQuantity:0,reviewedBrowse:true,expectedOfferSignature:after.comboPurchase.signature},owner);
   assert.equal((await ok('/commerce/cart','GET',undefined,owner)).find(r=>r.productId===cid).quantity,2);
   // Personal safe decrease uses the exact existing row even if the offer changes.
   await ok(personal,'PUT',{quantity:1,expectedQuantity:2,reviewedBrowse:true,expectedOfferSignature:before.comboPurchase.signature},owner);
   assert.equal((await ok('/commerce/cart','GET',undefined,owner)).find(r=>r.productId===cid).quantity,1);
   await ok(personal,'PUT',{quantity:0,expectedQuantity:1,reviewedBrowse:true},owner);
   assert.equal(await db.cartItem.count({where:{productId:cid}}),0);

   await ok(path,'PUT',{quantity:1,expectedQuantity:0,expectedOfferSignature:after.comboPurchase.signature},owner);
   assert.equal((await read(roomH21)).members.find(m=>m.isMe).items[0].quantity,1);
   // Even stale tokens cannot prevent a legitimate decrement.
   await ok(path,'PUT',{quantity:0,expectedQuantity:1,expectedOfferSignature:before.comboPurchase.signature},owner);
   await ok(groups+'/'+roomH21.id+'/cancel','POST',{},owner);
   roomH21=undefined;
   await ok('/admin/combos/'+offer.id,'PUT',{comboPrice:30000,items:[{productId:sku,qty:2},{productId:'GUEST-OTHER',qty:1}]},staff);
   const beforeStock=await stock();await adjust(2-beforeStock.quantity);
   try{
     const scarce=await publicOffer();
     roomShared=await ok(groups,'POST',{name:'H21 tồn kho chung',durationMinutes:30,key:randomUUID()},owner);
     await ok(groups+'/join','POST',{inviteCode:roomShared.inviteCode},member);
     const sharedPath=groups+'/'+roomShared.id+'/items/'+encodeURIComponent(cid);
     await ok(sharedPath,'PUT',{quantity:1,expectedQuantity:0,expectedOfferSignature:scarce.comboPurchase.signature},member);
     const attempt=await call(groups+'/'+roomShared.id+'/items/'+sku,'PUT',{unitId:unit,quantity:1,expectedQuantity:0},owner);
     assert.equal(attempt.status,409);assert.equal(attempt.data.code,'INSUFFICIENT_STOCK');
     assert.equal((await read(roomShared)).members.find(m=>m.isMe).items.length,0);
     await ok(sharedPath,'PUT',{quantity:0,expectedQuantity:1},member);
     await add(roomShared,1,0);
     assert.equal((await read(roomShared)).members.find(m=>m.isMe).items[0].quantity,1);
     assert.equal((await stock()).reservedQuantity,0);

     // C03: ordinary sale terms, independent carts, complete physical demand.
     const retail='/commerce/cart/'+sku;
     const retailOffer=()=>ok('/products/'+sku);
     const asTerms=(p,u)=>JSON.stringify([p.id,p.name,p.partnerStoreId??null,u.id,u.name,u.multiplier,u.price,u.oldPrice??null]);
     const shown=await retailOffer(),oldUnit=shown.units.find(u=>u.id===unit),oldTerms=asTerms(shown,oldUnit);
     const changedData={price:oldUnit.price+1000,name:oldUnit.name+' mới',oldPrice:oldUnit.price+2000};
     await db.productUnit.update({where:{id:unit},data:changedData});
     try{
       const r=await call(retail,'PUT',{unitId:unit,quantity:1,expectedQuantity:0,reviewedBrowse:true,expectedSaleTerms:oldTerms},owner);
       assert.equal(r.status,409);assert.equal(r.data.code,'SALE_OFFER_CHANGED');
       assert.equal((await ok('/commerce/cart','GET',undefined,owner)).length,0);
       const groupStale=await call(groups+'/'+roomShared.id+'/items/'+sku,'PUT',{unitId:unit,quantity:2,expectedQuantity:1,expectedSaleTerms:oldTerms},owner);
       assert.equal(groupStale.status,409);assert.equal(groupStale.data.code,'SALE_OFFER_CHANGED');
       assert.equal((await read(roomShared)).members.find(m=>m.isMe).items[0].quantity,1);
       const fresh=await retailOffer(),freshTerms=asTerms(fresh,fresh.units.find(u=>u.id===unit));
       const body={unitId:unit,quantity:1,expectedQuantity:0,reviewedBrowse:true,expectedSaleTerms:freshTerms};
       const invalid=await call(retail,'PUT',{...body,expectedSaleTerms:'[]'},owner);assert.equal(invalid.status,400);
       await adjust(1); // a stock-only change is not a different sale offer
       try{await ok(retail,'PUT',body,owner);}finally{await adjust(-1);}
       // A non-default pack may be edited without removing the required base unit.
       const packId='c03-pack-'+randomUUID();
       await db.productUnit.create({data:{id:packId,productId:sku,name:'Lốc QA',multiplier:2,price:20000,isDefault:false}});
       try{
         const packView=await retailOffer(),pack=packView.units.find(u=>u.id===packId),packTerms=asTerms(packView,pack);
         await db.productUnit.update({where:{id:packId},data:{multiplier:3}});
         const packBody={unitId:packId,quantity:1,expectedQuantity:0,reviewedBrowse:true,expectedSaleTerms:packTerms};
         for(const endpoint of [retail,groups+'/'+roomShared.id+'/items/'+sku]){
           const r=await call(endpoint,'PUT',packBody,owner);assert.equal(r.status,409);assert.equal(r.data.code,'SALE_OFFER_CHANGED');
         }
         assert.equal(await db.cartItem.count({where:{unitId:packId}}),0);
         assert.equal(await db.groupOrderItem.count({where:{unitId:packId}}),0);
       }finally{await db.productUnit.delete({where:{id:packId}});}
       const actual=(await ok('/commerce/cart','GET',undefined,owner)).find(r=>r.productId===sku);
       assert.equal(actual.unitPrice,changedData.price);assert.equal(actual.unitName,changedData.name);
       const nowCombo=await publicOffer(),comboBody={quantity:1,expectedQuantity:0,reviewedBrowse:true,expectedOfferSignature:nowCombo.comboPurchase.signature};
       const over=await call(personal,'PUT',comboBody,owner);assert.equal(over.status,409);assert.equal(over.data.code,'INSUFFICIENT_STOCK');
       assert.equal(await db.cartItem.count({where:{productId:cid}}),0);
       await ok(retail,'PUT',{unitId:unit,quantity:0,expectedQuantity:1,reviewedBrowse:true},owner);
       await ok(personal,'PUT',comboBody,owner);
       const over2=await call(retail,'PUT',body,owner);assert.equal(over2.status,409);assert.equal(over2.data.code,'INSUFFICIENT_STOCK');
       // The unrelated SKU is still purchasable (no cross-basket block).
       await ok('/commerce/cart/'+third,'PUT',{quantity:1,expectedQuantity:0,reviewedBrowse:true},owner);
       const q=await ok('/commerce/quote','POST',{productIds:[cid]},owner);assert.equal(q.total,30000);
       await ok('/commerce/cart/'+third,'PUT',{quantity:0,expectedQuantity:1,reviewedBrowse:true},owner);
       await ok(personal,'PUT',{quantity:0,expectedQuantity:1,reviewedBrowse:true},owner);
       const race=await Promise.all([call(personal,'PUT',comboBody,owner),call(retail,'PUT',body,owner)]);
       assert.equal(race.filter(r=>r.status===200).length,1);assert.equal(race.filter(r=>r.status===409).length,1);
       const saved=await ok('/commerce/cart','GET',undefined,owner);assert.equal(saved.length,1);
       for(const row of saved)await ok('/commerce/cart/'+encodeURIComponent(row.productId),'PUT',{unitId:row.unitId,quantity:0,expectedQuantity:row.quantity,reviewedBrowse:true},owner);
       assert.equal((await stock()).reservedQuantity,0);
       console.log('PASS C03 ordinary offer stale/fresh personal and group; combined combo/SKU stock both directions, independent SKU/group and concurrent writes');
     }finally{await db.productUnit.update({where:{id:unit},data:{price:oldUnit.price,name:oldUnit.name,oldPrice:oldUnit.oldPrice}});}
     await ok(groups+'/'+roomShared.id+'/cancel','POST',{},owner);roomShared=undefined;
   }finally{await adjust(beforeStock.quantity-2);}
   const finalOffer=await publicOffer();
   await ok(personal,'PUT',{quantity:2,expectedQuantity:0,reviewedBrowse:true,expectedOfferSignature:finalOffer.comboPurchase.signature},owner);
   await ok('/admin/combos/'+offer.id+'/selling-status','PATCH',{status:'paused'},staff);
   await ok(personal,'PUT',{quantity:1,expectedQuantity:2,reviewedBrowse:true},owner);
   assert.equal((await db.cartItem.findFirst({where:{productId:cid}})).quantity,1);
   await ok(personal,'PUT',{quantity:0,expectedQuantity:1,reviewedBrowse:true},owner);
   assert.equal(await db.cartItem.count({where:{productId:cid}}),0);
   console.log('PASS C02 personal stale combo signature, exact fresh consent and paused reduction');
 }finally{
   for(const room of [roomH21,roomShared])if(room)await call(groups+'/'+room.id+'/cancel','POST',{},owner);
   if(offer)await ok('/admin/combos/'+offer.id+'/selling-status','PATCH',{status:'paused'},staff);
   await call('/admin/products/'+third,'DELETE',undefined,staff);
 }
 console.log('PASS H21 same-price composition change rejected transactionally, explicit fresh consent, shared physical stock and safe decrement');
 console.log('PASS V1 quote/checkout stock conflict reopens exactly once, preserves shares, requires every member to re-ready and rejects the old quote');
 console.log('PASS failed last-ready and remove-idle reset ready state; safe decrement, rejected growth, lock/quote exact lines; no reserved stock');
}finally{await db.$disconnect();}
