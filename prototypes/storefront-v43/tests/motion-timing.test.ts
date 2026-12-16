import assert from 'node:assert/strict'
import { test } from 'node:test'
import { withinBudget } from '../src/storefront/motionArtwork.ts'

test('the image gate releases on decode, error or timeout',async()=>{
 assert.equal(await withinBudget(Promise.resolve('photo'),60,'fallback'),'photo')
 assert.equal(await withinBudget(Promise.reject(new Error('could not decode')),60,'fallback'),'fallback')
 assert.equal(await withinBudget(new Promise<string>(()=>{}),5,'fallback'),'fallback')
})
