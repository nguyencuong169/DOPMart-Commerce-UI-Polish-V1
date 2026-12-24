import assert from 'node:assert/strict'
import test from 'node:test'
import { giftClaimUrl, parsePrepaidCode, readPrepaidQuote, readPrepaidSettlement } from '../src/domain/prepaid.ts'

test('V43 accepts only arithmetically consistent server card quotes', () => {
 const prepaid={balance:70000,eligible:85000,applied:70000,remaining:0}
 const q={total:115000,amountDue:45000,prepaid}
 assert.deepEqual(readPrepaidQuote(q),prepaid)
 assert.equal(readPrepaidQuote({...q,appliedVoucherCode:'DOP10'}),null)
 assert.equal(readPrepaidQuote({...q,discount:1000}),null)
 assert.equal(readPrepaidQuote({...q,sellerOrders:[{voucherCode:'SELLER'}]}),null)
 assert.equal(readPrepaidQuote({...q,amountDue:0}),null)
 assert.equal(readPrepaidQuote({...q,prepaid:{...prepaid,eligible:60000}}),null)
 assert.equal(readPrepaidQuote({...q,prepaid:{...prepaid,eligible:116000}}),null)
 assert.equal(readPrepaidQuote({...q,prepaid:{...prepaid,remaining:10}}),null)
 assert.equal(readPrepaidQuote({...q,prepaid:{...prepaid,applied:70000.5}}),null)
 const optOut={...q,amountDue:115000,prepaid:{...prepaid,applied:0,remaining:70000}}
 assert.deepEqual(readPrepaidQuote(optOut),optOut.prepaid)
 assert.deepEqual(readPrepaidQuote({...optOut,appliedVoucherCode:'DOP10',discount:1000}),optOut.prepaid)
 assert.equal(readPrepaidQuote({total:115000}),null)
})

test('V43 order receipt trusts a complete positive server settlement; fully covered has zero due', () => {
 assert.deepEqual(readPrepaidSettlement({total:45000,amountDue:0,prepaidAmount:45000}),{applied:45000,due:0})
 assert.equal(readPrepaidSettlement({total:45000,amountDue:0,prepaidAmount:0}),null)
 assert.equal(readPrepaidSettlement({total:45000,amountDue:45000}),null)
})

test('V43 gift credentials are carried in a fragment, never a query, and reject malformed tokens', () => {
 const claim='fixture-purchase.'+'a'.repeat(43)
 const actual=giftClaimUrl(claim,'https://shop.example/v43/?legacy=value#vi-voucher')
 assert.equal(actual,'https://shop.example/v43/#nhan-the?ma='+claim)
 assert.equal(parsePrepaidCode(' <invalid> '),null)
 assert.equal(giftClaimUrl(claim,'file:///tmp/index.html'),null)
})
