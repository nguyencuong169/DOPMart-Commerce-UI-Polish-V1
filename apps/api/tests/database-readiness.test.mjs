import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseReadiness,missingSchemaColumns} from '../src/database-readiness.ts';
test('readiness coalesces concurrent probes, fails closed and retries after 2s',async()=>{
 let calls=0,now=0,healthy=true;
 const r=new DatabaseReadiness(async()=>{calls++;if(!healthy)throw Error('redacted');},()=>now);
 assert.ok((await Promise.all(Array.from({length:100},()=>r.get()))).every(Boolean));
 assert.equal(calls,1);healthy=false;now=2_000;assert.equal(await r.get(),false);assert.equal(calls,2);
 assert.equal(await r.get(),false);assert.equal(calls,2);now=4_000;healthy=true;assert.equal(await r.get(),true);
});
test('missing schema model columns returns only absent columns',()=>{
 assert.deepEqual(missingSchemaColumns([{table:'Order',columns:['id','completedAt']},{table:'Product',columns:['id']}],[{table_name:'Order',column_name:'id'},{table_name:'Product',column_name:'id'}]),['Order.completedAt']);
});
test('readiness reports timeout while one stalled database probe remains in flight',async()=>{
 let calls=0,release;
 const r=new DatabaseReadiness(()=>{calls++;return new Promise(resolve=>{release=resolve})},Date.now,2_000,10);
 assert.equal(await r.get(),false);assert.equal(await r.get(),false);assert.equal(calls,1);
 release();assert.equal(await r.get(),true);
});
