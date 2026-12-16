import assert from 'node:assert/strict'
import { test } from 'node:test'
import { artworkFlight, artworkInset } from '../src/domain/flightGeometry.ts'

const viewport={top:60,left:0,right:390,bottom:844}
const pack={top:25,left:90,width:80,height:100}

test('a clipped card retains its exact visible fraction; tiny or missing targets never fly',()=>{
 assert.deepEqual(artworkInset(pack,viewport),{clip:'inset(35.000% 0.000% 0.000% 0.000%)',clipped:true})
 assert.equal(artworkInset({...pack,top:-25},viewport),null)
 assert.equal(artworkInset({...pack,left:391},viewport),null)
 assert.equal(artworkInset({...pack,width:0},viewport),null)
 assert.equal(artworkInset({...pack,top:90},viewport)?.clipped,false)
})
test('the artwork flies to the centre without nonuniform scale or incompatible crop',()=>{
 assert.equal(artworkFlight(pack,{top:100,left:110,width:160,height:200}),'translate3d(60px,125px,0) scale(2)')
 assert.equal(artworkFlight(pack,{top:100,left:110,width:160,height:150}),null)
 assert.equal(artworkFlight(pack,{top:100,left:110,width:160,height:0}),null)
})
