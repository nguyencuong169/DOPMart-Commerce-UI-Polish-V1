import { test } from 'node:test'
import assert from 'node:assert/strict'
import { matchesVoucherFilter, type VoucherCatalogOffer } from '../src/domain/voucherCatalog.ts'

const base:VoucherCatalogOffer={code:'TEST',kind:'percent',value:10,minimum:50000,startsAt:null,endsAt:null,status:'available',isNew:false,ownUses:null,saved:false}
test('voucher filters keep offer and personal states independent',()=>{
 assert.equal(matchesVoucherFilter(base,'available'),true)
 assert.equal(matchesVoucherFilter(base,'unused'),false)
 assert.equal(matchesVoucherFilter(base,'used'),false)
 assert.equal(matchesVoucherFilter({...base,ownUses:0},'unused'),true)
 assert.equal(matchesVoucherFilter({...base,ownUses:1,status:'expired'},'used'),true)
 assert.equal(matchesVoucherFilter({...base,ownUses:1,status:'expired'},'available'),false)
 assert.equal(matchesVoucherFilter({...base,ownUses:1,isNew:true},'new'),true)
})
