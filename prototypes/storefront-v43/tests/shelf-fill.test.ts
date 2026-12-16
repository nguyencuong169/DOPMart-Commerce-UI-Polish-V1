import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shelfColumnDelays } from '../src/storefront/shelfFill.ts'

test('four columns reveal 4 → 1, both rows entering together',()=>{
 assert.deepEqual(shelfColumnDelays([0,1,2,3,4,5,6,7],4),[180,120,60,0,180,120,60,0])
})
test('compact and partial shelves start with the rightmost occupied column',()=>{
 assert.deepEqual(shelfColumnDelays([6,7,8,9],2,52),[52,0,52,0])
 assert.deepEqual(shelfColumnDelays([8,9],4),[60,0])
 assert.deepEqual(shelfColumnDelays([],4),[])
})
