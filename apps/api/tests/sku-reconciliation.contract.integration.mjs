// Run after API build. No database required for deterministic reconciliation cases.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {reconcileSkuLines,summarizeSku,loadSkuReconciliation} from '../dist/src/sku-reconciliation.js';
const at=new Date('2026-12-26T02:00:00Z');
const source=(id,more={})=>({orderId:'order-1',recognizedAt:at,lineId:id,productId:id,productName:id,quantity:1,unitMultiplier:1,unitPrice:10000,unitCostAtSale:5000,sourceComboId:null,adjustment:0n,subtotal:30000,merchandiseDiscount:3000,shippingFee:5000,shippingDiscount:1000,total:31000,...more});
test('reconciles saved component prices, voucher, pack and adjustment without adding shipping',()=>{
 const lines=reconcileSkuLines([source('a',{unitPrice:10000,unitCostAtSale:6000,adjustment:2000n}),source('b',{unitPrice:20000,unitCostAtSale:10000,sourceComboId:'bundle',unitMultiplier:6})]);
 const [a,b]=summarizeSku(lines);assert.equal(a.net,'9000');assert.equal(a.originalCost,'6000');assert.equal(a.cost,'8000');assert.equal(a.profit,'1000');assert.equal(b.net,'18000');assert.equal(b.quantity,'6');assert.equal(b.profit,'8000');
});
test('missing subtotal evidence or cost remains unknown rather than guessed',()=>{
 const [a]=summarizeSku(reconcileSkuLines([source('a',{unitPrice:10000,unitCostAtSale:null})]));assert.equal(a.net,null);assert.equal(a.originalCost,null);assert.equal(a.profit,null);assert.equal(a.incompleteLines,1);
 const [b]=summarizeSku(reconcileSkuLines([source(null,{productId:null,productName:null,quantity:null,unitPrice:null,unitCostAtSale:null,unitMultiplier:null})]));assert.equal(b.productId,null);assert.equal(b.net,null);assert.equal(b.cost,null);
});
test('scope is applied before grouping; filters preserve full-period totals; detail binds ledger and receipt',async()=>{
 const rows=[source('a',{productName:'Đồ uống',unitPrice:10000,adjustment:2000n}),source('b',{unitPrice:20000})];
 const tx={$queryRaw:async()=>rows,orderCostAdjustment:{findMany:async()=>[{id:'adj',orderItemId:'a',amount:2000n,previousCost:5000n,correctedCost:7000n,createdAt:at,receiptItem:{receipt:{id:'r',reference:'PN-1'}},audit:{action:'STOCK_RECEIPT_CORRECT_COST:r:{"reason":"QA"}',staff:{name:'Admin'}}}]}};
 const period={gte:at,lt:new Date(+at+86400000)};const base={page:1,q:'do uong',sort:'profit',incomplete:false,all:false};
 const report=await loadSkuReconciliation(tx,period,base);assert.equal(report.total,1);assert.equal(report.rows[0].productId,'a');assert.equal(report.summary.net,'27000');assert.equal(report.summary.cost,'12000');assert.equal(report.summary.revenueReconciled,true);
 const detail=await loadSkuReconciliation(tx,period,{...base,productId:'a'});assert.equal(detail.rows[0].adjustments[0].receiptReference,'PN-1');assert.equal(detail.rows[0].adjustments[0].reason,'QA');
});
