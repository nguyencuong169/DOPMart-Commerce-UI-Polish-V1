import assert from 'node:assert/strict'
import { test } from 'node:test'
import { notificationTarget, prepaidFocusFromSearch } from '../src/domain/notificationTarget.ts'

test('translates canonical actions to native V43 routes',()=>{
 assert.deepEqual(notificationTarget('/orders?order=order%3A041'),{type:'order',id:'order:041',href:'#don-hang/order:041'})
 assert.deepEqual(notificationTarget('/group-order/c_42'),{type:'group',code:'c_42',href:'#tham-gia/c_42'})
 assert.deepEqual(notificationTarget('/deals'),{type:'offer',href:'#khuyen-mai'})
 assert.deepEqual(notificationTarget('/prepaid'),{type:'prepaid',href:'#the-tra-truoc'})
 assert.deepEqual(notificationTarget('/prepaid?purchase=purchase_200'),{type:'prepaid',href:'#the-tra-truoc?purchase=purchase_200',focus:{purchaseId:'purchase_200'}})
 assert.deepEqual(notificationTarget('/prepaid?card=card-200'),{type:'prepaid',href:'#the-tra-truoc?card=card-200',focus:{cardId:'card-200'}})
 assert.deepEqual(prepaidFocusFromSearch('purchase=purchase_200'),{purchaseId:'purchase_200'})
 assert.equal(prepaidFocusFromSearch('card=a&purchase=b'),null)
 assert.deepEqual(notificationTarget('/rao-vat'),{type:'ads',href:'#rao-vat'})
 assert.deepEqual(notificationTarget('/rao-vat?post=old&comment=reply'),{
  type:'ads',href:'#rao-vat?post=old&comment=reply',focus:{postId:'old',commentId:'reply'},
 })
 assert.deepEqual(notificationTarget('/my-store?order=seller-part_42'),{type:'seller',id:'seller-part_42',href:'#gian-hang-cua-toi?order=seller-part_42'})
})
test('links cannot leave the storefront or open a nonallowlisted route',()=>{
 for(const value of ['https://example.test/deals','//example.test/deals','/orders?order=a&next=%2Faccount','/group-order/a/b','/orders?order=%2Fadmin','/my-store?order=a&order=b','/my-store?order=%2Fadmin','/admin','/prepaid?purchase=a&card=b','/prepaid?card=%2Fadmin','/prepaid?claim=secret','/prepaid?purchase=a&purchase=b',null]){
  assert.equal(notificationTarget(value),null,String(value))
 }
})
test('wallet reminders keep the partner voucher ID, never the shared code',()=>{
 assert.deepEqual(notificationTarget('/account?tab=vouchers'),{type:'wallet',focus:null,href:'#vi-voucher'})
 const path='/account?tab=vouchers&partnerVoucher='
 assert.deepEqual(notificationTarget(path+'id_A-2'),{type:'wallet',focus:'id_A-2',href:'#vi-voucher?partnerVoucher=id_A-2'})
 for(const value of ['','a&partnerVoucher=b','a&next=/orders','%2Fadmin','a#x','x'.repeat(201)])assert.equal(notificationTarget(path+value),null)
})
