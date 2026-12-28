import test from 'node:test';
import assert from 'node:assert/strict';
import { hasPrepaidVoucherConflict, planPrepaid, prepaidOrderAmounts } from '../src/prepaid-domain.ts';

test('prepaid credit is capped at eligible DOP merchandise and consumes cards in ledger order',()=>{
  const cards=[{id:'older',balance:20000},{id:'newer',balance:90000}];
  assert.deepEqual(planPrepaid(cards,80000,true),{balance:110000,eligible:80000,applied:80000,remaining:30000,
    debits:[{cardId:'older',previousBalance:20000,amount:20000},{cardId:'newer',previousBalance:90000,amount:60000}]});
  assert.deepEqual(planPrepaid(cards,80000,false),{balance:110000,eligible:80000,applied:0,remaining:110000,debits:[]});
  assert.equal(planPrepaid(cards,0,true).applied,0);
  assert.equal(planPrepaid(cards,125000,true).remaining,0);
});
test('only cancellation of the eligible DOP portion restores card credit',()=>{
  const order={total:100000,prepaidAmount:70000,status:'pending',sellerOrders:[
    {partnerStoreId:null,total:80000,status:'pending'},
    {partnerStoreId:'seller-a',total:20000,status:'pending'},
  ]};
  assert.deepEqual(prepaidOrderAmounts(order),{amountDue:30000,remainingAmountDue:30000,prepaidRefunded:0});
  order.sellerOrders[0].status='cancelled';
  assert.deepEqual(prepaidOrderAmounts(order),{amountDue:30000,remainingAmountDue:20000,prepaidRefunded:70000});
  order.sellerOrders[0].status='pending';order.sellerOrders[1].status='cancelled';
  assert.deepEqual(prepaidOrderAmounts(order),{amountDue:30000,remainingAmountDue:10000,prepaidRefunded:0});
  order.status='cancelled';
  assert.deepEqual(prepaidOrderAmounts(order),{amountDue:30000,remainingAmountDue:0,prepaidRefunded:70000});
});

test('Gift excludes DOP, auto and any seller voucher regardless of available balance',()=>{
  for(const voucher of [{code:'DOP10'},{autoVoucher:true},{sellerVoucherCodes:{shop:'SALE'}},{code:'DOP10',sellerVoucherCodes:{shop:'SALE'}}]){
    assert.equal(hasPrepaidVoucherConflict({usePrepaid:true,...voucher}),true);
    assert.equal(hasPrepaidVoucherConflict({usePrepaid:false,...voucher}),false);
    assert.equal(hasPrepaidVoucherConflict(voucher),false);
  }
  for(const empty of [undefined,{}, {autoVoucher:false,code:'',sellerVoucherCodes:{}},{sellerVoucherCodes:{shop:''}}])
    assert.equal(hasPrepaidVoucherConflict({usePrepaid:true,...empty}),false);
});

test('discount-purchased cards share full-price scope; old cards cover the noneligible remainder without double allocation',()=>{
 const restricted={id:'restricted',balance:200000,fullPriceOnly:true};
 const old={id:'legacy',balance:40000};
 assert.equal(planPrepaid([restricted],53400,true,0).applied,0);
 assert.equal(planPrepaid([restricted],100000,true,30000).applied,30000);
 for(const cards of [[restricted,old],[old,restricted]]){
  const plan=planPrepaid(cards,100000,true,30000);
  assert.equal(plan.applied,70000);
  assert.equal(plan.eligible,70000);
  assert.equal(plan.debits.find(d=>d.cardId==='restricted').amount,30000);
 }
 assert.equal(planPrepaid([{...restricted,balance:1000}],100000,true,30000).eligible,30000);
 assert.equal(planPrepaid([restricted,{...restricted,id:'second'}],100000,true,30000).applied,30000);
 assert.equal(planPrepaid([old],53400,true,0).applied,40000);
});
