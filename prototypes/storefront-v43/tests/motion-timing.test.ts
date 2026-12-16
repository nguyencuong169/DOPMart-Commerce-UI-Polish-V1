import assert from 'node:assert/strict'
import { test } from 'node:test'
import { showroomTiming } from '../src/storefront/motionTiming.ts'
import { withinBudget } from '../src/storefront/motionArtwork.ts'

test('scroll is quieter than a deliberate category switch',()=>{
 const {initial,scroll,readyBudget}=showroomTiming.shelf
 for(const device of ['desktop','compact'] as const){
  assert.ok(scroll[device].duration<initial[device].duration)
  assert.ok(scroll[device].beat<initial[device].beat)
  assert.ok(scroll[device].travel<initial[device].travel)
 }
 assert.ok(readyBudget<scroll.compact.duration)
})

test('the image gate releases on decode, error or timeout',async()=>{
 assert.equal(await withinBudget(Promise.resolve('photo'),60,'fallback'),'photo')
 assert.equal(await withinBudget(Promise.reject(new Error('could not decode')),60,'fallback'),'fallback')
 assert.equal(await withinBudget(new Promise<string>(()=>{}),5,'fallback'),'fallback')
})
