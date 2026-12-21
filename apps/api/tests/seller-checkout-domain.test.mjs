import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSellerBuckets,combinedSellerStatus} from '../src/seller-checkout-domain.ts';
const ownerShop={id:'quay-a',name:'Quầy A',ownerCustomerId:'a'};
const legacyShop={id:'quay-b',name:'Quầy B',ownerCustomerId:null};
const stores=new Map([['a',ownerShop],['b',legacyShop]]);
test('exact sale units are sliced by seller without including a DOP combo in its legacy supplier subtotal',()=>{
 const parts=buildSellerBuckets([{productId:'a',quantity:2,unitPrice:9000},{productId:'b',quantity:1,unitPrice:4000,sourceComboId:'c'},{productId:'b',quantity:1,unitPrice:7000},{productId:'dop',quantity:3,unitPrice:5000}],stores);
 assert.deepEqual(parts.map(p=>[p.partnerStoreId,p.subtotal,p.managedBySeller]),[[null,19000,false],['quay-a',18000,true],['quay-b',7000,false]]);
 assert.throws(()=>buildSellerBuckets([{productId:'a',quantity:1,unitPrice:1,sourceComboId:'c'}],stores),/PARTNER_COMBO/);
});
test('separate fulfillment preserves unfinished siblings and reports an all-cancelled receipt correctly',()=>{
 assert.equal(combinedSellerStatus(['completed','pending']),'shipping');
 assert.equal(combinedSellerStatus(['cancelled','pending']),'pending');
 assert.equal(combinedSellerStatus(['completed','cancelled']),'completed');
 assert.equal(combinedSellerStatus(['cancelled','cancelled']),'cancelled');
});
