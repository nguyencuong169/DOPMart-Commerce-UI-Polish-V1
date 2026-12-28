import assert from 'node:assert/strict'
import test from 'node:test'
import { findCatalog, itemFor, knownItem, variantId } from '../src/domain/catalog.ts'
import { allocations, voucherEligibleTotal } from '../src/domain/cart.ts'
import { decodeSession } from '../src/domain/session.ts'

test('search ignores Vietnamese accents and links a product to its combo', () => {
 assert.deepEqual(findCatalog('tra dao', 0, null), { products: [1], sets: ['combo-5'] })
 assert.deepEqual(findCatalog('tra dao', 0, 1), { products: [1], sets: [] })
 assert.deepEqual(findCatalog('tra dao', 1, null), { products: [], sets: [] })
})

test('size selections preserve a stable SKU and the expected amount', () => {
 assert.equal(variantId(8, 1), 8)
 assert.equal(itemFor(variantId(8, 2)).unit, 'Chai 500 ml')
 assert.equal(knownItem('17'), false)
 assert.equal(knownItem('010'), false)
})

test('group discount keeps the exact total in whole đồng', () => {
 const people = [{ items: { 8: 1 } }, { items: { 0: 1 } }, { items: { 2: 1 } }]
 const bills = allocations(people, 10001)
 assert.deepEqual(bills.map(bill => bill.off), [3572, 3572, 2857])
 assert.equal(bills.reduce((sum, bill) => sum + bill.net, 0), 17999)
})

test('v24 selections and group names survive reload with invalid cart lines ignored', () => {
 const session = decodeSession({
  personal: { 0: 4, 8: 100, 'combo-7': 2, 'combo-fake': 1 },
  group: { name: 'Tầng 5', active: 9, members: [{ name: 'Linh', items: { 8: 2 } }] },
  inGroup: true,
 })
 assert.deepEqual(session.personal, { 0: 4, 'combo-7': 2 })
 assert.equal(session.group?.active, 0)
 assert.equal(session.group?.id, '')
 assert.deepEqual(session.group?.members[0].items, { 8: 2 })
 assert.equal(session.inGroup, true)
 assert.equal(decodeSession({ group: null, inGroup: true }).inGroup, false)
})

test('demo voucher ignores marked-down items and combos, including per-member splits',()=>{
 const people=[{items:{'combo-2':1,0:1}},{items:{1:2}}]
 assert.equal(voucherEligibleTotal(people[0].items),0)
 assert.equal(voucherEligibleTotal(people[1].items),2*itemFor(1).price)
 const bills=allocations(people,10000,true)
 assert.equal(bills[0].off,0)
 assert.equal(bills[1].off,10000)
})
