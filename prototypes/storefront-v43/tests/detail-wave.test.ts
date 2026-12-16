import assert from 'node:assert/strict'
import { test } from 'node:test'
import { detailWaveCurtain, type WaveEdge } from '../src/domain/detailWave.ts'

test('static curtain has overscan and travels from the correct viewport edge',()=>{
 const edges:WaveEdge[]=['right','left','bottom','top']
 const curtains=edges.map(edge=>detailWaveCurtain(1440,900,edge))
 assert.deepEqual(curtains.map(({axis})=>axis),['X','X','Y','Y'])
 assert.deepEqual(curtains.map(({offset})=>offset),[1640,-1640,1100,-1100])
 for(const {path} of curtains)assert.ok(path.includes(' C ')&&path.endsWith(' Z'))
 assert.equal(detailWaveCurtain(390,844,'right').offset,507.2)
})
