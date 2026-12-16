import assert from 'node:assert/strict'
import { test } from 'node:test'
import { productSweepFrames, sitesSweep } from '../src/storefront/productEntry.ts'

test('the Sites V36 sweep covers the whole incoming scene from the requested edge',()=>{
 const [previous,next]=[productSweepFrames(false),productSweepFrames(true)]
 assert.deepEqual(sitesSweep,{duration:465,ease:'cubic-bezier(.48,.05,.42,.98)'})
 assert.equal(previous.length,25)
 assert.equal(next.length,25)
 for(const [i,frame] of previous.entries()){
  assert.ok(frame.clipPath.startsWith('polygon(-2% -1%,'))
  assert.ok(next[i].clipPath.startsWith('polygon(102% -1%,'))
  const points=(s:string)=>Array.from(s.matchAll(/(-?\d+(?:\.\d+)?)% (-?\d+(?:\.\d+)?)%/g),
   ([,x,y])=>[Number(x),Number(y)]).slice(1,-1)
  const other=points(next[i].clipPath)
  assert.equal(other.length,33)
  for(const [j,[x,y]] of points(frame.clipPath).entries()){
   assert.equal(other[j][1],y)
   assert.ok(Math.abs(x+other[j][0]-100)<1e-6)
   if(i===0)assert.ok(x<0)
   if(i===24)assert.ok(x>100)
  }
 }
})
