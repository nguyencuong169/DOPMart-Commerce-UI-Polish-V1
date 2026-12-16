import {test} from 'node:test'
import assert from 'node:assert/strict'
import {detailWavePath,type WaveEdge} from '../src/domain/detailWave.ts'

test('all four wave directions overscan both ends and include a curved midpoint',()=>{
 const edges:WaveEdge[]=['right','left','bottom','top']
 const initial=['M 1443 -3 H 1443','M -3 -3 H -3','M -3 903 V 903','M -3 -3 V -3']
 const final=['M 1443 -3 H -3','M -3 -3 H 1443','M -3 903 V -3','M -3 -3 V 903']
 for(const [i,edge] of edges.entries()){
  assert.ok(detailWavePath(1440,900,edge,0).startsWith(initial[i]))
  assert.ok(detailWavePath(1440,900,edge,1).startsWith(final[i]))
  assert.ok(detailWavePath(1440,900,edge,.5).includes(' C '))
  assert.equal(detailWavePath(1440,900,edge,-1),detailWavePath(1440,900,edge,0))
  assert.equal(detailWavePath(1440,900,edge,2),detailWavePath(1440,900,edge,1))
 }
 assert.ok(detailWavePath(400,800,'right',.5).includes('H 200 C 248'))
 assert.ok(detailWavePath(400,800,'left',.5).includes('H 200 C 152'))
})
