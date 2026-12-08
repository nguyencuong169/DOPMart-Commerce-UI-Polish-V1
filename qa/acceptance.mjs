import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const base=process.env.API_BASE||'http://localhost:3000/api';
async function call(path,method='GET',body,token,status){const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:body===undefined?undefined:JSON.stringify(body)});const data=await r.json();if(status)assert.equal(r.status,status,`${method} ${path}`);else assert.ok(r.ok,`${method} ${path}: ${r.status} ${JSON.stringify(data)}`);return data;}
assert.equal(process.env.QA_DISPOSABLE_DB,'yes','Use disposable QA database only');
const id=randomUUID(), email=`qa-${id}@example.test`, password='QA-only-password-2026!';
await call('/health'); await call('/admin/orders','GET',undefined,undefined,401);
const staff=(await call('/auth/login','POST',{email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD})).accessToken;
await call('/admin/security','GET',undefined,staff);
await call('/customer/register','POST',{email,password,name:'QA customer'});
const token=(await call('/customer/login','POST',{email,password})).token;
await call('/admin/orders','GET',undefined,token,401);
const category='qa-'+id, product='qa-product-'+id;
async function uploadProductImage(productId, bytes, mime = 'image/png') {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type: mime }), 'product-image.' + (mime === 'image/jpeg' ? 'jpg' : 'png'));
  const response = await fetch(base + '/admin/products/' + encodeURIComponent(productId) + '/images', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + staff },
    body: form,
  });
  const data = await response.json();
  assert.ok(response.ok, 'product image upload: ' + response.status + ' ' + JSON.stringify(data));
  return data;
}
async function imageResponse(path) {
  const origin = base.replace(/\/api\/?$/i, '');
  return fetch(origin + path);
}
await call('/admin/categories','POST',{id:category,name:'QA category'},staff);
await call('/admin/products','POST',{id:product,name:'QA product',category,price:25000,active:true},staff);
const firstImage = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010804000000b51c0c020000000b4944415478da63fcff1f0003030200efbfd5640000000049454e44ae426082', 'hex');
const firstImageResult = await uploadProductImage(product, firstImage);
assert.match(firstImageResult.imagePath, /^\/uploads\/products\//);
assert.deepEqual([...new Uint8Array(await (await imageResponse(firstImageResult.imagePath)).arrayBuffer())], [...firstImage]);
const firstImagePath = firstImageResult.imagePath;
const publicDetail = await call('/products/'+product);
assert.equal(publicDetail.imagePath,firstImagePath,'public product detail must return the current API image path');
assert.equal(Object.hasOwn(publicDetail,'imageData'),false,'API must not expose legacy Base64 image fields');
const publicCatalogProduct = (await call('/products')).find(p=>p.id===product);
assert.equal(publicCatalogProduct.imagePath,firstImagePath,'public catalog must return the current API image path');
assert.equal(Object.hasOwn(publicCatalogProduct,'imageData'),false,'catalog API must not expose legacy Base64 image fields');
await call('/admin/products/'+product,'PATCH',{name:'QA product metadata updated',category,price:25000,active:true},staff);
const adminCatalogProduct = (await call('/admin/products','GET',undefined,staff)).find(p=>p.id===product);
assert.equal(adminCatalogProduct.imagePath,firstImagePath,'metadata edits must preserve the stored image path');
assert.equal(Object.hasOwn(adminCatalogProduct,'imageData'),false,'admin API must not expose legacy Base64 image fields');
const secondImage = Buffer.from('ffd8ffe000104a46494600010100000100010000ffdb004300ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffdb004301ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffc00011080001000103012200021101031101ffc4001500010100000000000000000000000000000006ffc40014100100000000000000000000000000000000ffda000c030100021003100000017fffc40014100100000000000000000000000000000000ffda00080101000105027fffc40014110100000000000000000000000000000000ffda0008010301013f017fffc40014110100000000000000000000000000000000ffda0008010201013f017fffc40014100100000000000000000000000000000000ffda0008010100063f027fffc40014100100000000000000000000000000000000ffda0008010100013f217fffd9', 'hex');
const secondImageResult = await uploadProductImage(product, secondImage, 'image/jpeg');
assert.notEqual(secondImageResult.imagePath,firstImagePath,'replace must create a new immutable file path');
assert.equal((await imageResponse(firstImagePath)).status,404,'replaced image file must be removed after the DB path changes');
assert.equal((await imageResponse(secondImageResult.imagePath)).status,200);
assert.equal((await call('/products/'+product)).imagePath,secondImageResult.imagePath,'public product detail must expose replacement path');
const invalidImageForm = new FormData();
invalidImageForm.append('file',new Blob(['not an image'],{type:'image/png'}),'invalid.png');
const invalidImageResponse = await fetch(base+'/admin/products/'+encodeURIComponent(product)+'/images',{method:'POST',headers:{Authorization:'Bearer '+staff},body:invalidImageForm});
assert.equal(invalidImageResponse.status,400,'invalid image signatures must be rejected');
await call(`/admin/inventory/${product}/movements`,'POST',{delta:3,reason:'QA'},staff);
const stock=async()=> (await call('/products/'+product)).inventory.quantity;
assert.equal(await stock(),3);
await call('/commerce/cart/'+product,'PUT',{quantity:2},token);
const q=await call('/commerce/quote','POST',{},token);assert.equal(q.total,65000);
const body={key:id,address:'QA address',phone:'0900000000',recipient:'QA customer',payment:'cod'};
const order=await call('/commerce/checkout','POST',body,token);
assert.equal(order.total,q.total);assert.equal(await stock(),1);
const again=await call('/commerce/checkout','POST',body,token);assert.equal(again.id,order.id);assert.equal(await stock(),1);
assert.ok((await call('/commerce/orders','GET',undefined,token)).some(o=>o.id===order.id));
await call('/admin/orders/'+order.id,'PATCH',{status:'cancelled'},staff);assert.equal(await stock(),3);
await call('/admin/orders/'+order.id,'PATCH',{status:'cancelled'},staff,409);assert.equal(await stock(),3);


// Managed combos created by staff must be discoverable and purchasable as a catalog item.
const product2=product+'-second';
await call('/admin/products','POST',{id:product2,name:'QA second product',category,price:12000,active:true},staff);
await call(`/admin/inventory/${product2}/movements`,'POST',{delta:4,reason:'QA combo'},staff);
const comboBody={code:'QA-'+id,name:'QA managed combo',items:[{productId:product,qty:2},{productId:product2,qty:1}],comboPrice:34999,quantityLimit:1};
await call('/combos','POST',comboBody,undefined,401);
await call('/admin/combos','POST',comboBody,token,401);
const combo=await call('/admin/combos','POST',comboBody,staff);
assert.equal(combo.itemsResolved.find(i=>i.productId===product).imagePath,secondImageResult.imagePath,'combo component must expose the current product image path');
const thirdImage = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010804000000b51c0c020000000b4944415478da63fcff1f0003030200efbfd5640000000049454e44ae426082', 'hex');
const thirdImageResult = await uploadProductImage(product, thirdImage);
const comboAfterReplace = await call('/admin/combos/'+combo.id,'GET',undefined,staff);
assert.equal(comboAfterReplace.itemsResolved.find(i=>i.productId===product).imagePath,thirdImageResult.imagePath,'combo image mapping must follow the latest component product path');
assert.equal((await imageResponse(secondImageResult.imagePath)).status,404);
await call('/admin/products/'+product+'/images','DELETE',undefined,staff);
assert.equal((await call('/admin/products','GET',undefined,staff)).find(p=>p.id===product).imagePath,null);
assert.equal((await call('/products/'+product)).imagePath,null,'public product detail must clear the deleted path');
assert.equal((await call('/admin/combos/'+combo.id,'GET',undefined,staff)).itemsResolved.find(i=>i.productId===product).imagePath,null,'combo must reflect the cleared component product image path');
assert.equal((await imageResponse(thirdImageResult.imagePath)).status,404);
const offerId='combo:'+combo.id, offerPath=encodeURIComponent(offerId);
const offer=await call('/products/'+offerPath);
assert.equal(offer.price,34999);assert.equal(offer.oldPrice,62000);assert.equal(offer.inventory.quantity,1);
assert.equal(offer.comboItems.length,2);
assert.ok((await call('/products')).some(p=>p.id===offerId));
await call('/commerce/wishlist/'+offerPath,'PUT',undefined,token);
assert.ok((await call('/commerce/wishlist','GET',undefined,token)).some(i=>i.productId===offerId&&i.product.price===34999));
await call('/commerce/cart/'+offerPath,'PUT',{quantity:2},token,409);
await call('/commerce/cart/'+offerPath,'PUT',{quantity:1},token);
assert.equal((await call('/commerce/cart','GET',undefined,token)).find(i=>i.productId===offerId).product.inventory.quantity,1);
// A standalone item and a combo share stock; overcommit must be rejected.
await call('/commerce/cart/'+product,'PUT',{quantity:2},token);
await call('/commerce/quote','POST',{},token,409);
await call('/commerce/cart/'+product,'PUT',{quantity:0},token);
const cq=await call('/commerce/quote','POST',{productIds:[offerId]},token);
assert.equal(cq.subtotal,34999);
const cb={...body,key:id+'-combo',productIds:[offerId]};
const co=await call('/commerce/checkout','POST',cb,token);
assert.equal(co.total,cq.total);
assert.deepEqual(co.combos.map(({comboId,name,quantity,unitPrice})=>({comboId,name,quantity,unitPrice})),[{comboId:combo.id,name:combo.name,quantity:1,unitPrice:34999}]);
assert.ok((await call('/admin/orders','GET',undefined,staff)).find(o=>o.id===co.id).combos.some(c=>c.comboId===combo.id));
assert.ok((await call('/commerce/orders','GET',undefined,token)).find(o=>o.id===co.id).combos.some(c=>c.comboId===combo.id));assert.equal(await stock(),1);
assert.equal((await call('/products/'+product2)).inventory.quantity,3);
assert.ok(co.items.every(i=>i.sourceComboId===combo.id));
assert.equal(co.items.reduce((s,i)=>s+i.quantity*i.unitPrice,0),34999);
assert.equal((await call('/commerce/checkout','POST',cb,token)).id,co.id);
assert.equal((await call('/products/'+offerPath)).inventory.quantity,0);
assert.equal((await call('/admin/combos/'+combo.id,'GET',undefined,staff)).quantitySold,1);
await call('/admin/orders/'+co.id,'PATCH',{status:'cancelled'},staff);
assert.equal(await stock(),3);
assert.equal((await call('/products/'+product2)).inventory.quantity,4);
assert.equal((await call('/admin/combos/'+combo.id,'GET',undefined,staff)).quantitySold,0);
assert.equal((await call('/products/'+offerPath)).inventory.quantity,1);
await call('/admin/orders/'+co.id,'PATCH',{status:'cancelled'},staff,409);
assert.equal((await call('/admin/combos/'+combo.id,'GET',undefined,staff)).quantitySold,0);
await call('/admin/combos/'+combo.id,'PUT',{status:'paused'},staff);
await call('/products/'+offerPath,'GET',undefined,undefined,404);
assert.ok(!(await call('/products')).some(p=>p.id===offerId));
// Explicit per-component discounts must be preserved in saved OrderItem revenue
// allocations so SKU-level gross profit matches the combo editor's line net values.
const marginA=product+'-margin-a',marginB=product+'-margin-b';
await call('/admin/products','POST',{id:marginA,name:'QA margin A',category,price:100000,costPrice:20000,initialStock:5,active:true},staff);
await call('/admin/products','POST',{id:marginB,name:'QA margin B',category,price:100000,costPrice:20000,initialStock:5,active:true},staff);
const marginCombo=await call('/admin/combos','POST',{name:'QA explicit component discounts',items:[{productId:marginA,qty:1,discountPct:50},{productId:marginB,qty:1,discountPct:0}],comboPrice:150000},staff);
assert.deepEqual(marginCombo.itemsResolved.map(i=>i.lineNet),[50000,100000]);
const marginOffer='combo:'+marginCombo.id;
await call('/commerce/cart/'+encodeURIComponent(marginOffer),'PUT',{quantity:1},token);
const marginOrder=await call('/commerce/checkout','POST',{...body,key:id+'-explicit-margin',productIds:[marginOffer]},token);
assert.deepEqual(marginOrder.items.map(i=>({productId:i.productId,unitPrice:i.unitPrice,unitCostAtSale:i.unitCostAtSale})).sort((x,y)=>x.productId.localeCompare(y.productId)),[
 {productId:marginA,unitPrice:50000,unitCostAtSale:20000},
 {productId:marginB,unitPrice:100000,unitCostAtSale:20000},
].sort((x,y)=>x.productId.localeCompare(y.productId)));
assert.equal(marginOrder.items.reduce((sum,i)=>sum+i.quantity*i.unitPrice,0),150000);
await call('/admin/orders/'+marginOrder.id,'PATCH',{status:'cancelled'},staff);
await call('/admin/combos/'+marginCombo.id,'PUT',{comboPrice:140000},staff,400);
console.log('PASS: explicit combo discounts match persisted SKU sale prices and reject inconsistent combo price edits');

// Voucher quote breakdown and immutable checkout-time promotion snapshots.
const voucherProduct=product+'-voucher-snapshot';
await call('/admin/products','POST',{id:voucherProduct,name:'QA voucher snapshot product',category,price:100000,active:true},staff);
await call(`/admin/inventory/${voucherProduct}/movements`,'POST',{delta:2,reason:'QA voucher snapshot'},staff);
await call('/commerce/cart/'+voucherProduct,'PUT',{quantity:1},token);
const shippingQuote=await call('/commerce/quote','POST',{productIds:[voucherProduct],code:'DEMOFREE'},token);
assert.equal(shippingQuote.discount,15000);assert.equal(shippingQuote.merchandiseDiscount,0);assert.equal(shippingQuote.shippingDiscount,15000);
const shippingOrder=await call('/commerce/checkout','POST',{...body,key:id+'-shipping-voucher',productIds:[voucherProduct],code:'DEMOFREE'},token);
assert.equal(shippingOrder.promotionCode,'DEMOFREE');assert.equal(shippingOrder.promotionKind,'shipping');assert.equal(shippingOrder.promotionValue,15000);
assert.equal(shippingOrder.merchandiseDiscount,0);assert.equal(shippingOrder.shippingDiscount,15000);assert.equal(shippingOrder.discount,15000);
await call('/admin/orders/'+shippingOrder.id,'PATCH',{status:'cancelled'},staff);
await call('/commerce/cart/'+voucherProduct,'PUT',{quantity:1},token);
const fixedQuote=await call('/commerce/quote','POST',{productIds:[voucherProduct],code:'DEMO20K'},token);
assert.equal(fixedQuote.merchandiseDiscount,20000);assert.equal(fixedQuote.shippingDiscount,0);
const fixedOrder=await call('/commerce/checkout','POST',{...body,key:id+'-fixed-voucher',productIds:[voucherProduct],code:'DEMO20K'},token);
assert.equal(fixedOrder.promotionCode,'DEMO20K');assert.equal(fixedOrder.promotionKind,'fixed');assert.equal(fixedOrder.promotionValue,20000);assert.equal(fixedOrder.merchandiseDiscount,20000);assert.equal(fixedOrder.shippingDiscount,0);
await call('/admin/orders/'+fixedOrder.id,'PATCH',{status:'cancelled'},staff);
const voucherGroup=await call('/commerce/group-orders','POST',{name:'QA group voucher snapshot',durationMinutes:30},token);
await call('/commerce/group-orders/'+voucherGroup.id+'/items/'+voucherProduct,'PUT',{quantity:1},token);
await call('/commerce/group-orders/'+voucherGroup.id+'/close','POST',{},token);
const voucherGroupQuote=await call('/commerce/group-orders/'+voucherGroup.id+'/quote','POST',{code:'DEMOFREE'},token);
assert.equal(voucherGroupQuote.shippingDiscount,15000);assert.equal(voucherGroupQuote.merchandiseDiscount,0);
const voucherGroupOrder=await call('/commerce/group-orders/'+voucherGroup.id+'/checkout','POST',{key:id+'-group-shipping-voucher',address:'QA group address',phone:'0900000000',recipient:'QA group owner',payment:'cod',code:'DEMOFREE',expectedTotal:voucherGroupQuote.total},token);
assert.equal(voucherGroupOrder.promotionCode,'DEMOFREE');assert.equal(voucherGroupOrder.promotionKind,'shipping');assert.equal(voucherGroupOrder.shippingDiscount,15000);assert.equal(voucherGroupOrder.merchandiseDiscount,0);
await call('/admin/orders/'+voucherGroupOrder.id,'PATCH',{status:'cancelled'},staff);
console.log('PASS: voucher breakdown and immutable snapshots for shipping and fixed vouchers');

// Stock receipt draft/confirm lifecycle: draft must not affect stock; confirm exactly once.
const receiptRef='QA-RECEIPT-'+id;
const beforeReceiptStock=await stock();
const draft=await call('/admin/inventory/receipts','POST',{reference:receiptRef,supplierName:'QA supplier',notes:'acceptance',items:[{productId:product,quantity:2,unitCost:15000}]},staff);
assert.equal(draft.status,'DRAFT');
assert.equal(await stock(),beforeReceiptStock);
assert.ok((await call('/admin/inventory/receipts','GET',undefined,staff)).some(r=>r.id===draft.id));
const confirmed=await call('/admin/inventory/receipts/'+draft.id+'/confirm','POST',{},staff);
assert.equal(confirmed.status,'CONFIRMED');
assert.equal(await stock(),beforeReceiptStock+2);
await call('/admin/inventory/receipts/'+draft.id+'/confirm','POST',{},staff,409);
assert.equal(await stock(),beforeReceiptStock+2);
const receiptMovements=await call('/admin/inventory/movements','GET',undefined,staff);
assert.ok(receiptMovements.some(m=>m.receiptId===draft.id&&m.delta===2));
await call('/admin/inventory/receipts','POST',{reference:receiptRef,supplierName:'Duplicate',items:[{productId:product,quantity:1,unitCost:1}]},staff,409);
console.log('PASS: stock receipt draft, confirm, duplicate protection and stock movement');
console.log('PASS: managed combo catalog, authorization, discounted checkout, shared stock and limits');

// Two independently available combos share the same physical SKU. Each combo
// fits the current stock alone, but their combined checkout must be rejected.
const sharedSku=product+'-combo-shared';
const sharedPartA=product+'-combo-part-a';
const sharedPartB=product+'-combo-part-b';
for (const [sku,name,qty] of [[sharedSku,'QA shared combo SKU',3],[sharedPartA,'QA combo part A',2],[sharedPartB,'QA combo part B',2]]) {
  await call('/admin/products','POST',{id:sku,name,category,price:10000,active:true},staff);
  await call(`/admin/inventory/${sku}/movements`,'POST',{delta:qty,reason:'QA shared combo stock'},staff);
}
const sharedComboA=await call('/admin/combos','POST',{code:'QA-SHARED-A-'+id,name:'QA shared stock combo A',items:[{productId:sharedSku,qty:2},{productId:sharedPartA,qty:1}],comboPrice:15000},staff);
const sharedComboB=await call('/admin/combos','POST',{code:'QA-SHARED-B-'+id,name:'QA shared stock combo B',items:[{productId:sharedSku,qty:2},{productId:sharedPartB,qty:1}],comboPrice:15000},staff);
const sharedPathA=encodeURIComponent('combo:'+sharedComboA.id);
const sharedPathB=encodeURIComponent('combo:'+sharedComboB.id);
assert.equal((await call('/products/'+sharedPathA)).inventory.quantity,1);
assert.equal((await call('/products/'+sharedPathB)).inventory.quantity,1);
await call('/commerce/cart/'+sharedPathA,'PUT',{quantity:1},token);
await call('/commerce/cart/'+sharedPathB,'PUT',{quantity:1},token);
await call('/commerce/quote','POST',{},token,409);
assert.equal((await call('/products/'+sharedSku)).inventory.quantity,3);
await call('/commerce/cart/'+sharedPathA,'PUT',{quantity:0},token);
await call('/commerce/cart/'+sharedPathB,'PUT',{quantity:0},token);

// The group-order planner must aggregate shared component demand in the same way.
const sharedGroup=await call('/commerce/group-orders','POST',{name:'QA shared combo stock group',durationMinutes:30},token);
await call('/commerce/group-orders/'+sharedGroup.id+'/items/'+sharedPathA,'PUT',{quantity:1},token);
await call('/commerce/group-orders/'+sharedGroup.id+'/items/'+sharedPathB,'PUT',{quantity:1},token);
await call('/commerce/group-orders/'+sharedGroup.id+'/close','POST',{},token);
await call('/commerce/group-orders/'+sharedGroup.id+'/quote','POST',{},token,409);
assert.equal((await call('/products/'+sharedSku)).inventory.quantity,3);
console.log('PASS: multiple combos sharing one SKU cannot overcommit stock in cart or group checkout');

// The legacy /combos writer must reject the same invalid status and date range
// that the current /admin/combos writer rejects.
await call('/combos','POST',{code:'QA-INVALID-'+id,name:'QA invalid combo status',items:[],comboPrice:1000,status:'bogus'},staff,400);
const legacyValidationCombo=await call('/admin/combos','POST',{name:'QA legacy validation combo',items:[{productId:sharedPartA,qty:1},{productId:sharedPartB,qty:1}],comboPrice:10000,startDate:'2027-01-01T00:00:00.000Z',endDate:'2027-01-02T00:00:00.000Z'},staff);
await call('/combos/'+legacyValidationCombo.id,'PUT',{endDate:'2026-12-31T00:00:00.000Z'},staff,400);
await call('/combos/'+legacyValidationCombo.id,'PUT',{status:'bogus'},staff,400);
console.log('PASS: legacy combo API rejects invalid status and partial date-range updates');

// Group order: owner creates a timed group, members contribute separate quantities,
// only the owner can lock and pay once, and stock is deducted once for the aggregate.
const groupCustomerEmail=`qa-group-${id}@example.test`;
await call('/customer/register','POST',{email:groupCustomerEmail,password,name:'QA group member'});
const groupToken=(await call('/customer/login','POST',{email:groupCustomerEmail,password})).token;
const beforeGroupStock=await stock();
const group=await call('/commerce/group-orders','POST',{name:'QA group order',durationMinutes:30},token);
assert.equal(group.status,'OPEN');assert.equal(group.isOwner,true);assert.ok(group.inviteCode);
await call('/commerce/group-orders/invite/'+group.inviteCode,'GET',undefined,groupToken);
await call('/commerce/group-orders/join','POST',{inviteCode:group.inviteCode},groupToken);
await call('/commerce/group-orders/'+group.id+'/items/'+product,'PUT',{quantity:2},token);
await call('/commerce/group-orders/'+group.id+'/items/'+product,'PUT',{quantity:1},groupToken);
await call('/commerce/group-orders/'+group.id+'/close','POST',{},groupToken,401);
const locked=await call('/commerce/group-orders/'+group.id+'/close','POST',{},token);
assert.equal(locked.status,'LOCKED');assert.equal(locked.itemCount,3);
await call('/commerce/group-orders/'+group.id+'/items/'+product,'PUT',{quantity:3},groupToken,409);
const groupQuote=await call('/commerce/group-orders/'+group.id+'/quote','POST',{},token);
assert.equal(groupQuote.subtotal,75000);
const groupCheckoutBody={key:id+'-group',address:'QA group address',phone:'0900000000',recipient:'QA group owner',payment:'cod',expectedTotal:groupQuote.total+1};
await call('/commerce/group-orders/'+group.id+'/checkout','POST',groupCheckoutBody,token,409);
groupCheckoutBody.expectedTotal=groupQuote.total;
const groupOrder=await call('/commerce/group-orders/'+group.id+'/checkout','POST',groupCheckoutBody,token);
assert.equal(groupOrder.total,groupQuote.total);assert.equal(await stock(),beforeGroupStock-3);
const groupOrderAgain=await call('/commerce/group-orders/'+group.id+'/checkout','POST',groupCheckoutBody,token);
assert.equal(groupOrderAgain.id,groupOrder.id);assert.equal(await stock(),beforeGroupStock-3);
const groupSnapshot=await call('/commerce/group-orders/invite/'+group.inviteCode,'GET',undefined,groupToken);
assert.equal(groupSnapshot.status,'ORDERED');assert.equal(groupSnapshot.orderId,groupOrder.id);
assert.ok((await call('/commerce/orders','GET',undefined,token)).some(o=>o.id===groupOrder.id));
// Managed combos remain a single group selection but expand to component stock at checkout.
const groupCombo=await call('/admin/combos','POST',{code:'QA-GROUP-'+id,name:'QA group combo',items:[{productId:product,qty:1},{productId:product2,qty:1}],comboPrice:30000,quantityLimit:1},staff);
const groupComboPath=encodeURIComponent('combo:'+groupCombo.id);
await call('/commerce/cart/'+groupComboPath,'PUT',{quantity:1},token);
const comboGroup=await call('/commerce/group-orders','POST',{name:'QA combo group',durationMinutes:30},token);
assert.ok(comboGroup.items.some(i=>i.productId==='combo:'+groupCombo.id));
await call('/commerce/group-orders/'+comboGroup.id+'/close','POST',{},token);
const comboGroupQuote=await call('/commerce/group-orders/'+comboGroup.id+'/quote','POST',{},token);
assert.equal(comboGroupQuote.subtotal,30000);
const comboGroupOrder=await call('/commerce/group-orders/'+comboGroup.id+'/checkout','POST',{key:id+'-group-combo',address:'QA combo address',phone:'0900000000',recipient:'QA group owner',payment:'cod',expectedTotal:comboGroupQuote.total},token);
assert.equal(comboGroupOrder.combos[0].comboId,groupCombo.id);
assert.equal(await stock(),beforeGroupStock-4);
await call('/admin/orders/'+comboGroupOrder.id,'PATCH',{status:'cancelled'},staff);
assert.equal(await stock(),beforeGroupStock-3);
assert.equal((await call('/admin/combos/'+groupCombo.id,'GET',undefined,staff)).quantitySold,0);
console.log('PASS: group invite, member carts, owner lock, quoted single checkout and stock deduction');
// Concurrency regression: two different groups compete for the final unit.
// Exactly one checkout may win; the other must receive a conflict and leave stock untouched.
const raceProduct=product+'-race-stock';
await call('/admin/products','POST',{id:raceProduct,name:'QA race stock product',category,price:19000,active:true},staff);
await call(`/admin/inventory/${raceProduct}/movements`,'POST',{delta:1,reason:'QA concurrent group checkout'},staff);
await call('/commerce/cart/'+raceProduct,'PUT',{quantity:1},token);
await call('/commerce/cart/'+raceProduct,'PUT',{quantity:1},groupToken);
const raceGroupA=await call('/commerce/group-orders','POST',{name:'QA stock race A',durationMinutes:30},token);
const raceGroupB=await call('/commerce/group-orders','POST',{name:'QA stock race B',durationMinutes:30},groupToken);
assert.equal(raceGroupA.itemCount,1);assert.equal(raceGroupB.itemCount,1);
await call('/commerce/group-orders/'+raceGroupA.id+'/close','POST',{},token);
await call('/commerce/group-orders/'+raceGroupB.id+'/close','POST',{},groupToken);
const raceQuoteA=await call('/commerce/group-orders/'+raceGroupA.id+'/quote','POST',{},token);
const raceQuoteB=await call('/commerce/group-orders/'+raceGroupB.id+'/quote','POST',{},groupToken);
const raceBodyA={key:id+'-race-a',address:'QA race address',phone:'0900000000',recipient:'QA owner A',payment:'cod',expectedTotal:raceQuoteA.total};
const raceBodyB={key:id+'-race-b',address:'QA race address',phone:'0900000001',recipient:'QA owner B',payment:'cod',expectedTotal:raceQuoteB.total};
const raceResponses=await Promise.all([
 fetch(base+'/commerce/group-orders/'+raceGroupA.id+'/checkout',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(raceBodyA)}),
 fetch(base+'/commerce/group-orders/'+raceGroupB.id+'/checkout',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+groupToken},body:JSON.stringify(raceBodyB)}),
]);
const raceResults=await Promise.all(raceResponses.map(async r=>({status:r.status,data:await r.json()})));
assert.deepEqual(raceResults.map(r=>r.status).sort((a,b)=>a-b),[201,409],JSON.stringify(raceResults));
assert.equal((await call('/products/'+raceProduct)).inventory.quantity,0);
const raceOrders=[await call('/commerce/orders','GET',undefined,token),await call('/commerce/orders','GET',undefined,groupToken)].flat();
assert.equal(raceOrders.filter(o=>o.checkoutKey?.includes(id+'-race-')).length,1);

// Concurrency regression: member edit races with owner lock.
// The edit may commit before lock or be rejected after lock, but it must never
// mutate a locked group or leak an unhandled serialization error.
const editRaceProduct=product+'-race-edit';
await call('/admin/products','POST',{id:editRaceProduct,name:'QA race edit product',category,price:11000,active:true},staff);
await call(`/admin/inventory/${editRaceProduct}/movements`,'POST',{delta:2,reason:'QA concurrent group edit'},staff);
await call('/commerce/cart/'+editRaceProduct,'PUT',{quantity:1},token);
const editRaceGroup=await call('/commerce/group-orders','POST',{name:'QA member edit race',durationMinutes:30},token);
await call('/commerce/group-orders/invite/'+editRaceGroup.inviteCode,'GET',undefined,groupToken);
await call('/commerce/group-orders/join','POST',{inviteCode:editRaceGroup.inviteCode},groupToken);
const concurrentEdit=fetch(base+'/commerce/group-orders/'+editRaceGroup.id+'/items/'+editRaceProduct,{method:'PUT',headers:{'Content-Type':'application/json',Authorization:'Bearer '+groupToken},body:JSON.stringify({quantity:1})});
const concurrentLock=fetch(base+'/commerce/group-orders/'+editRaceGroup.id+'/close',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:'{}'});
const [editResponse,lockResponse]=await Promise.all([concurrentEdit,concurrentLock]);
const [editResult,lockResult]=await Promise.all([editResponse.json(),lockResponse.json()]);
assert.ok([200,409].includes(editResponse.status),`concurrent edit should succeed or conflict, got ${editResponse.status}: ${JSON.stringify(editResult)}`);
assert.equal(lockResponse.status,201,JSON.stringify(lockResult));
const lockedAfterRace=await call('/commerce/group-orders/'+editRaceGroup.id,'GET',undefined,token);
assert.equal(lockedAfterRace.status,'LOCKED');
await call('/commerce/group-orders/'+editRaceGroup.id+'/items/'+editRaceProduct,'PUT',{quantity:2},groupToken,409);
console.log('PASS: concurrent group checkouts cannot oversell the final stock unit');
console.log('PASS: member item update racing with owner lock returns a safe result');
// A normal fulfillment lifecycle must not touch inventory after checkout.
// Cancellation is no longer allowed once the order has entered shipping.
const stockBeforeFulfillment=await stock();
await call('/commerce/cart/'+product,'PUT',{quantity:1},token);
const fulfillmentOrder=await call('/commerce/checkout','POST',{...body,key:id+'-fulfillment'},token);
assert.equal(await stock(),stockBeforeFulfillment-1);
await call('/admin/orders/'+fulfillmentOrder.id,'PATCH',{status:'confirmed'},staff);
assert.equal(await stock(),stockBeforeFulfillment-1);
await call('/admin/orders/'+fulfillmentOrder.id,'PATCH',{status:'shipping'},staff);
assert.equal(await stock(),stockBeforeFulfillment-1);
await call('/admin/orders/'+fulfillmentOrder.id,'PATCH',{status:'cancelled'},staff,409);
assert.equal(await stock(),stockBeforeFulfillment-1);
await call('/admin/orders/'+fulfillmentOrder.id,'PATCH',{status:'completed'},staff);
assert.equal(await stock(),stockBeforeFulfillment-1);
await call('/admin/orders/'+fulfillmentOrder.id,'PATCH',{status:'cancelled'},staff,409);
assert.equal(await stock(),stockBeforeFulfillment-1);
console.log('PASS: fulfillment status transitions do not mutate stock and shipping orders cannot be cancelled');

await call('/commerce/logout','POST',undefined,groupToken);
await call('/commerce/logout','POST',undefined,token);await call('/commerce/profile','GET',undefined,token,401);
console.log('PASS: API commerce, authorization, idempotency and stock restoration');
