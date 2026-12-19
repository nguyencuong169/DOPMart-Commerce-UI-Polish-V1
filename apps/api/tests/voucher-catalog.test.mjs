import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publicVoucherCard } from '../src/voucher-catalog.ts';

const now = new Date('2026-12-19T08:00:00Z');
const row = {code:'TEST',kind:'fixed',value:5000,minimum:50000,quantityLimit:2,active:true,startsAt:new Date('2026-12-16T08:00:00Z'),endsAt:null};
test('voucher catalog uses real sale dates and checkout quota, independently of personal usage',()=>{
 const fresh=publicVoucherCard(row,1,1,false,now);
 assert.equal(fresh.status,'available');
 assert.equal(fresh.isNew,true);
 assert.equal(fresh.ownUses,1);
 assert.equal(publicVoucherCard(row,2,0,true,now).status,'exhausted');
 assert.equal(publicVoucherCard({...row,quantityLimit:0},999,null,false,now).status,'available');
 assert.equal(publicVoucherCard({...row,startsAt:null},0,null,false,now).isNew,false);
 assert.equal(publicVoucherCard({...row,startsAt:new Date(+now-7*86400000)},0,0,false,now).isNew,false);
 assert.equal(publicVoucherCard({...row,startsAt:new Date(+now+1000)},0,0,false,now).status,'scheduled');
 assert.equal(publicVoucherCard({...row,endsAt:now},0,0,true,now).status,'expired');
 assert.equal(publicVoucherCard({...row,active:false},0,0,true,now).status,'paused');
 assert.doesNotThrow(()=>JSON.stringify(fresh));
 assert.equal('usedCount' in fresh,false);
});
