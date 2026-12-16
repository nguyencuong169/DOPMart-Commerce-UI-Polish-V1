import assert from 'node:assert/strict'
import { test } from 'node:test'
import { showroomTiming } from '../src/storefront/motionTiming.ts'
import { withinBudget } from '../src/storefront/motionArtwork.ts'

test('the pack handoff overlaps and the poster finishes before the curtain on both layouts',()=>{
 const {desktop,compact,reduced,photoBudget,waitingCue}=showroomTiming.detail
 for(const cue of [desktop,compact]){
  assert.ok(cue.flight<cue.entryWave)
  assert.ok(cue.wave<cue.entryWave)
  assert.ok(cue.packDelay<cue.oldDelay)
  assert.ok(cue.packDelay+100<cue.oldDelay+cue.oldOut)
  assert.ok(cue.packDelay+cue.packIn<cue.wave)
  assert.ok(cue.posterDelay+cue.posterIn<cue.wave)
  assert.ok(cue.infoDelay+cue.infoIn+90<=cue.wave)
 }
 assert.ok(compact.wave<=500&&compact.wave<desktop.wave)
 assert.equal(compact.flight,390)
 assert.equal(desktop.flight,450)
 assert.ok(waitingCue<photoBudget&&reduced<compact.wave/2)
})

test('scroll is quieter than a deliberate category switch',()=>{
 const {initial,scroll,readyBudget}=showroomTiming.shelf
 for(const device of ['desktop','compact'] as const){
  assert.ok(scroll[device].duration<initial[device].duration)
  assert.ok(scroll[device].beat<initial[device].beat)
  assert.ok(scroll[device].x<initial[device].x)
 }
 assert.ok(readyBudget<scroll.compact.duration)
})

test('the image gate releases on decode, error or timeout',async()=>{
 assert.equal(await withinBudget(Promise.resolve('photo'),60,'fallback'),'photo')
 assert.equal(await withinBudget(Promise.reject(new Error('could not decode')),60,'fallback'),'fallback')
 assert.equal(await withinBudget(new Promise<string>(()=>{}),5,'fallback'),'fallback')
})
