import assert from 'node:assert/strict'
import { test } from 'node:test'
import { notificationTarget } from '../src/domain/notificationTarget.ts'

test('translates canonical actions to native V43 routes',()=>{
 assert.deepEqual(notificationTarget('/orders?order=order%3A041'),{type:'order',id:'order:041',href:'#don-hang/order:041'})
 assert.deepEqual(notificationTarget('/group-order/c_42'),{type:'group',code:'c_42',href:'#tham-gia/c_42'})
 assert.deepEqual(notificationTarget('/deals'),{type:'offer',href:'#khuyen-mai'})
 assert.deepEqual(notificationTarget('/rao-vat'),{type:'ads',href:'#rao-vat'})
 assert.deepEqual(notificationTarget('/rao-vat?post=old&comment=reply'),{
  type:'ads',href:'#rao-vat?post=old&comment=reply',focus:{postId:'old',commentId:'reply'},
 })
 assert.deepEqual(notificationTarget('/my-store?order=seller-part_42'),{type:'seller',id:'seller-part_42',href:'#gian-hang-cua-toi?order=seller-part_42'})
})
test('links cannot leave the storefront or open a nonallowlisted route',()=>{
 for(const value of ['https://example.test/deals','//example.test/deals','/orders?order=a&next=%2Faccount','/group-order/a/b','/orders?order=%2Fadmin','/my-store?order=a&order=b','/my-store?order=%2Fadmin','/admin',null]){
  assert.equal(notificationTarget(value),null,String(value))
 }
})
