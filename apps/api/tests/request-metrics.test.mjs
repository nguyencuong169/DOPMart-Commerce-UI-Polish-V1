import test from 'node:test';
import assert from 'node:assert/strict';
import {ApiRequestMetrics} from '../src/request-metrics.ts';
test('metrics aggregate bounded fixed labels, never caller IDs, and drain each interval',()=>{
 const m=new ApiRequestMetrics();
 for(let i=0;i<19;i++)m.record('read',200,12);
 m.record('read',429,300);m.record('sse',200,90000);m.record('other',499,25);
 m.record('customer@invalid.example',500,500);
 const out=m.drain();assert.deepEqual(out.read,{requests:20,blocked429:1,errors5xx:0,aborted:0,latencyP95UpperMs:25});
 assert.equal(out.sse.latencyP95UpperMs,null);assert.equal(out.other.aborted,1);
 assert.equal(Object.keys(out).length,3);assert.deepEqual(m.drain(),{});
});
