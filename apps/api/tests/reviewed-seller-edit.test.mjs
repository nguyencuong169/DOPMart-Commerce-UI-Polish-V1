import assert from 'node:assert/strict';
import { test } from 'node:test';
import { requireSellerReviewFields, reviewedSellerEdit } from '../src/reviewed-seller-edit.ts';

test('reviewed independent fields never overwrite current name, pause, or sale state',()=>{
  const expected={name:'Old',paused:false,contact:'Old'};
  assert.deepEqual(reviewedSellerEdit(expected,{...expected,contact:'New'},{...expected,name:'New',paused:true}),{contact:'New'});
});
test('same reviewed write is a no-op after successful persistence',()=>{
  const expected={name:'Old',contact:'A'};
  assert.deepEqual(reviewedSellerEdit(expected,{...expected,name:'New'},{name:'New',contact:'B'}),{});
});
test('coupled prices and unit list conflict atomically; independent metadata still merges',()=>{
  const before={price:15,units:[{id:'unit',price:15}],desc:'Old'};
  const now={price:17,units:[{id:'unit',price:17}],desc:'Old'};
  assert.deepEqual(reviewedSellerEdit(before,{...before,desc:'New'},now,[['price','units']]),{desc:'New'});
  assert.throws(()=>reviewedSellerEdit(before,{...before,price:18,desc:'New'},now,[['price','units']]),
    error=>error.getStatus()===409&&error.getResponse().code==='SELLER_EDIT_CHANGED');
});
test('review fields require matching full form and reject a partial baseline',()=>{
  assert.throws(()=>requireSellerReviewFields({name:'A'},{name:'B',active:false},['name','active']), e=>e.getStatus()===400);
  assert.doesNotThrow(()=>requireSellerReviewFields({name:'A'},{name:'B'},['name','units'],['units']));
});
