import test from 'node:test'
import assert from 'node:assert/strict'
import {defaultOrderHistoryFilters, exactOrderPath, orderHistoryPath, ORDER_HISTORY_SIZE} from '../src/domain/orderHistory.ts'

test('history uses bounded server pagination with retained status, sort and encoded search',()=>{
 const path=new URL(orderHistoryPath({filter:'active',search:'  Sữa & trà  ',sort:'old',page:22}),'http://localhost')
 assert.equal(path.pathname,'/orders')
 assert.deepEqual(Object.fromEntries(path.searchParams),{meta:'1',page:'22',limit:String(ORDER_HISTORY_SIZE),status:'active',sort:'old',q:'Sữa & trà'})
 assert.equal(new URL(orderHistoryPath(defaultOrderHistoryFilters(),3),'http://localhost').searchParams.get('limit'),'3')
})
test('old order links and checkout recovery use exact scoped lookup rather than history page',()=>{
 assert.equal(exactOrderPath('id','order-old/123'),'/orders?id=order-old%2F123')
 assert.equal(exactOrderPath('checkoutKey','attempt+abc'),' /orders?checkoutKey=attempt%2Babc'.trim())
})
