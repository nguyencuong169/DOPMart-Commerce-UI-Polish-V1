import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { htmlProductWave, htmlProductWaveFrames } from '../src/storefront/htmlProductWave.ts'

test('ProductDetail turn uses exactly the standalone DOP-Mart.html horizontal keyframes',()=>{
 const html=readFileSync(new URL('../public/DOP-Mart.html',import.meta.url),'utf8')
 const source=html.match(/function wave\(el,side\)\{[\s\S]*?\n\}(?=\nfunction startDetail)/)?.[0]
 assert.ok(source,'The pinned HTML wave changed or is missing; review the reference.')
 const captured=runInNewContext(source+'\nwave(null,true)',{
  animate:(_el:unknown,frames:Keyframe[],duration:number,delay:number,ease:string)=>({frames,duration,delay,ease}),
 })
 assert.deepEqual(JSON.parse(JSON.stringify(captured)),{...htmlProductWave,delay:0,frames:htmlProductWaveFrames()})
})

test('Next mirrors only the original wave geometry; Previous remains literal HTML',()=>{
 const left=htmlProductWaveFrames()
 const right=htmlProductWaveFrames(true)
 const pts=(frame:Keyframe)=>Array.from(String(frame.clipPath).matchAll(/(-?\d+(?:\.\d+)?)% (-?\d+(?:\.\d+)?)%/g),
  ([,x,y])=>[Number(x),Number(y)])
 assert.equal(right.length,left.length)
 for(let i=0;i<left.length;i++){
  const a=pts(left[i]), b=pts(right[i])
  assert.equal(a.length,51)
  assert.equal(a.length,b.length)
  for(let j=0;j<a.length;j++){
   assert.ok(Math.abs(a[j][0]+b[j][0]-100)<.011)
   assert.equal(a[j][1],b[j][1])
  }
 }
})
