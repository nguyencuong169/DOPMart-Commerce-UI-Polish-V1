import assert from 'node:assert/strict';
import test from 'node:test';
import {customerOrderPage,customerOrderFilter,customerOrderCounts} from '../src/customer-order-page.ts';
test('history page is bounded by default and rejects malformed input',()=>{
 assert.deepEqual(customerOrderPage(undefined,undefined),{skip:0,take:20});
 assert.deepEqual(customerOrderPage('2',undefined),{skip:20,take:20});
 assert.deepEqual(customerOrderPage(undefined,'100'),{skip:0,take:100});
 for(const [p,l] of [['0','1'],['-1','1'],['2147483649','1'],['1','101'],[['1','2'],'1'],['1','1.5']])
   assert.throws(()=>customerOrderPage(p,l));
});

test('history can cross 100 records, filter normalized Vietnamese search, and look up exact keys',()=>{
 assert.equal(customerOrderPage('22','5').skip,105);
 assert.deepEqual(customerOrderFilter({status:'active',sort:'old',q:' Điện THOẠI ',meta:'1'}),{id:'',checkoutKey:'',status:'active',sort:'old',meta:true,q:'dien thoai',skip:0,take:20});
 assert.equal(customerOrderFilter({checkoutKey:'previous-key'}).checkoutKey,'previous-key');
 assert.throws(()=>customerOrderFilter({id:'a',checkoutKey:'b'}));
 assert.throws(()=>customerOrderFilter({q:['a','b']}));
 assert.deepEqual(customerOrderCounts([{status:'completed',count:101},{status:'pending',count:3},{status:'shipping',count:1}]),{all:105,active:4,pending:3,confirmed:0,shipping:1,delivered:101,completed:101,cancelled:0});
});
