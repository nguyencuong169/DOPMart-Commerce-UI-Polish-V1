import assert from 'node:assert/strict'
import test from 'node:test'
import { groupCheckoutPath, readGroupCheckoutPath } from '../src/storefront/groupCheckoutRoute.ts'

test('group receiving and payment routes carry the same room code',()=>{
 for(const step of ['receiving','payment'] as const){
  const expected={code:'room_ab-C1',step}
  const path=groupCheckoutPath(expected.code,step)
  assert.deepEqual(readGroupCheckoutPath('#'+path),expected)
  assert.deepEqual(readGroupCheckoutPath('#/'+path),expected)
 }
})
test('personal checkout, invitations and malformed fragments are not group checkout routes',()=>{
 for(const hash of ['#nhan-hang','#thanh-toan','#tham-gia/code','#dat-nhom//nhan-hang','#dat-nhom/%2F/nhan-hang','#dat-nhom/code/unknown','#dat-nhom/code/nhan-hang/extra']){
  assert.equal(readGroupCheckoutPath(hash),null)
 }
 assert.throws(()=>groupCheckoutPath('../code','receiving'))
})
