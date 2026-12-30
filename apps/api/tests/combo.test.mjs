import assert from 'node:assert/strict';
import {test} from 'node:test';
import {comboAvailable,comboIsVisible,comboOrderLines,comboSummary,comboProduct,managedComboId} from '../src/combo-domain.ts';
const now=new Date('2026-12-06T10:00:00Z');
const make=()=>({id:'offer',name:'Lunch combo',desc:null,comboPrice:29999,isActive:true,status:'active',startDate:null,endDate:null,quantityLimit:4,quantitySold:1,items:[
 {productId:'a',qty:2,product:{id:'a',name:'A',price:10000,active:true,category:'snack',inventory:{quantity:8}}},
 {productId:'b',qty:1,product:{id:'b',name:'B',price:20000,active:true,category:'drink',inventory:{quantity:5}}}
]});
test('managed offer identity, retail and stock',()=>{
 const c=make(),p=comboProduct(c,now);
 assert.equal(managedComboId(p.id),c.id);assert.equal(managedComboId('legacy'),null);
 assert.equal(p.price,29999);assert.equal(p.oldPrice,40000);assert.equal(p.inventory.quantity,3);
 assert.deepEqual(p.comboItems,[{productId:'a',qty:2,lineNet:14999},{productId:'b',qty:1,lineNet:15000}]);
});
test('exact discounted price and physical stock expansion',()=>{
 const c=make(),lines=comboOrderLines(c,2,now);
 assert.equal(lines.reduce((s,l)=>s+l.quantity*l.unitPrice,0),59998);
 assert.equal(lines.filter(l=>l.productId==='a').reduce((s,l)=>s+l.quantity,0),4);
 assert.equal(lines.filter(l=>l.productId==='b').reduce((s,l)=>s+l.quantity,0),2);
 assert.throws(()=>comboOrderLines(c,4,now));
});
test('expired, scheduled, inactive, invalid or exhausted offers cannot be bought',()=>{
 for(const patch of [{isActive:false},{status:'paused'},{startDate:new Date('2027-01-01')},{endDate:new Date('2026-12-01')},{quantitySold:4}]){
  const c={...make(),...patch};assert.equal(comboAvailable(c,now),0);assert.throws(()=>comboOrderLines(c,1,now));
 }
 const c=make();c.items[0].product.active=false;assert.equal(comboIsVisible(c,now),false);
 c.items[0].product.active=true;c.items[0].qty=0;assert.equal(comboIsVisible(c,now),false);
});
test('daily windows follow Vietnam local time, including overnight windows',()=>{
 const c={...make(),dailyHours:'16:00 – 18:00'};
 assert.equal(comboAvailable(c,now),3);
 assert.equal(comboAvailable(c,new Date('2026-12-06T12:00:00Z')),0);
 assert.equal(comboAvailable({...c,dailyHours:'22:00 – 06:00'},new Date('2026-12-06T19:00:00Z')),3);
});

test('published combo price remains authoritative after component price changes',()=>{
 const c=make();c.items=c.items.map(i=>({...i,discountPct:10}));c.items[0].product.price=19000;
 const lines=comboOrderLines(c,2,now);
 assert.equal(lines.reduce((sum,l)=>sum+l.quantity*l.unitPrice,0),c.comboPrice*2);
});

test('cart selection preserves the full managed combo ID alongside sale-unit keys', async()=>{
 const { cartProductIdFromSelectionKey } = await import('../src/combo-domain.ts');
 assert.deepEqual(['combo:team-2','sku-123:loctet','sku-456'].map(cartProductIdFromSelectionKey),['combo:team-2','sku-123','sku-456']);
});

test('combo respects default pack multiplier for availability, fulfilled lines and exact total',()=>{
 const c=make();
 c.items[0].product.units=[
  {id:'a-box',name:'Hộp',multiplier:1,price:10000},
  {id:'a-pack',name:'Lốc 4 hộp',multiplier:4,price:38000,isDefault:true},
 ];
 c.items[0].product.inventory={quantity:7};
 assert.equal(comboAvailable(c,now),0);
 assert.throws(()=>comboOrderLines(c,1,now));
 c.items[0].product.inventory={quantity:18,reservedQuantity:2};
 assert.equal(comboAvailable(c,now),2);
 const lines=comboOrderLines(c,2,now);
 assert.equal(lines.filter(l=>l.productId==='a').reduce((s,l)=>s+l.quantity*l.unitMultiplier,0),16);
 assert.ok(lines.filter(l=>l.productId==='a').every(l=>l.unitId==='a-pack'&&l.unitName==='Lốc 4 hộp'));
 assert.equal(lines.reduce((s,l)=>s+l.quantity*l.unitPrice,0),2*c.comboPrice);
});

test('admin and public stock count all sets, cart is capped, and zero prices reconcile',()=>{
 const c=make();
 c.quantityLimit=0;
 for(const i of c.items){
  i.product.inventory={quantity:250,reservedQuantity:2};
  i.product.price=0;
 }
 const summary=comboSummary(c,now);
 assert.equal(summary.availableSets,124);
 assert.equal(comboProduct(c,now).inventory.quantity,99);
 assert.equal(summary.totalDiscount,0);
 assert.equal(summary.savePct,0);
 assert.equal(summary.itemsResolved.reduce((s,r)=>s+r.lineNet,0),c.comboPrice);
});

test('line net rounds half up and the published price survives repricing',()=>{
 const c=make();
 c.items[0].qty=1;
 c.items[0].product.price=9301;
 c.items[0].discountPct=50;
 c.items[1].discountPct=10;
 c.comboPrice=22651;
 assert.equal(comboSummary(c,now).itemsResolved[0].lineNet,4651);
 c.items[1].product.price=21000;
 const summary=comboSummary(c,now);
 assert.equal(summary.totalDiscount,7650);
 assert.deepEqual(summary.itemsResolved.map(i=>i.lineNet),comboOrderLines(c,1,now).map(i=>i.unitPrice));
});

test('H21 reviewed combo signature binds exact components, pack and prices, not stock-only changes',()=>{
 const c=make();
 const initial=comboProduct(c,now).comboPurchase;
 assert.equal(initial.signature,comboSummary(c,now).offerSignature);
 assert.equal(initial.components[0].availableBase,8);
 c.items[0].product.inventory.quantity=7;
 assert.equal(comboProduct(c,now).comboPurchase.signature,initial.signature);
 c.items[0].product.units=[{id:'a-pack',name:'Lốc 4',price:10000,multiplier:4,isDefault:true}];
 const pack=comboProduct(c,now).comboPurchase;
 assert.notEqual(pack.signature,initial.signature);
 assert.equal(pack.components[0].multiplier,4);
 c.items[0].productId='c';c.items[0].product.id='c';
 assert.notEqual(comboProduct(c,now).comboPurchase.signature,pack.signature);
});
