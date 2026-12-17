import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shelfEntryTiming, shelfExitDelay, shelfExitDuration, shelfDetailExitDuration } from '../src/storefront/htmlShelfMotion.ts'

test('the HTML artwork wave leads with slot 4 and delays the second group',()=>{
 const first=Array.from({length:8},(_,i)=>shelfEntryTiming(i))
 assert.deepEqual(first.map(x=>x.artDelay),[105,70,35,0,185,150,115,80])
 assert.deepEqual(first.map(x=>x.distance),[-40,-58,-76,-94,-40,-58,-76,-94])
 assert.deepEqual(first.map(x=>x.titleDelay),[380,402,424,446,430,452,474,496])
 assert.deepEqual(shelfEntryTiming(11),shelfEntryTiming(7))
})
test('HTML exit drops lower cards first and cuts to the destination at 450ms',()=>{
 assert.deepEqual(Array.from({length:8},(_,i)=>shelfExitDelay(i)),[197,163,129,95,102,68,34,0])
 assert.equal(shelfExitDuration,450)
 assert.equal(shelfDetailExitDuration,487)
})

test('five and six columns fill right to left with the same overall tempo',()=>{
 for(const columns of [5, 6]){
  const timings=Array.from({length:columns * 2},(_,i)=>shelfEntryTiming(i,columns))
  assert.equal(timings[columns-1].artDelay,0)
  assert.equal(timings[0].artDelay,105)
  assert.equal(timings[columns*2-1].artDelay,80)
  assert.ok(timings.slice(0,columns-1).every((t,i)=>t.artDelay>timings[i+1].artDelay))
  assert.equal(shelfExitDelay(columns*2-1,columns),0)
  assert.equal(shelfExitDelay(0,columns),197)
 }
})
