import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shelfBackdropFrames, shelfDetailTiming } from '../src/storefront/shelfDetailMotion.ts'
import { shelfDetailExitDuration } from '../src/storefront/htmlShelfMotion.ts'

test('background rises from below, clears the entire frame, and leads on the right',()=>{
 const frames=shelfBackdropFrames()
 const points=frames.map(frame=>Array.from(String(frame.clipPath).matchAll(/(-?\d+(?:\.\d+)?)% (-?\d+(?:\.\d+)?)%/g),
  ([,x,y])=>[Number(x),Number(y)]).slice(1,-1))
 assert.equal(points.length,25)
 assert.ok(points.every(frame=>frame.length===49))
 assert.ok(points[0].every(([,y])=>y>100))
 assert.ok(points.at(-1)!.every(([,y])=>y<0))
 for(let f=1;f<points.length;f++){
  assert.ok(points[f].every(([x,y],i)=>x===points[f-1][i][0]&&y<points[f-1][i][1]))
  assert.ok(points[f][0][1]>points[f].at(-1)![1])
 }
})

test('the layers overlap and complete within one second of shelf exit start',()=>{
 const {title,wave,art,purchase}=shelfDetailTiming
 assert.ok(title.delay<wave.delay&&wave.delay<art.delay)
 assert.ok(art.delay<wave.delay+wave.duration)
 assert.ok(purchase.delay<art.delay+art.duration)
 assert.ok(shelfDetailExitDuration+purchase.delay+purchase.duration<=1000)
})
