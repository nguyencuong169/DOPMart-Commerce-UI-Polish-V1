import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as catalog from '../src/voucher-catalog.ts';
const {publicVoucherCard}=catalog;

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

test('public discovery removes a limited voucher at its last use, and shows it when that use is released', () => {
  const offer = {code:'ONCE',kind:'fixed',value:1000,minimum:0,quantityLimit:1,active:true,startsAt:null,endsAt:null};
  const now = new Date('2026-12-22T00:00:00Z');
  assert.equal(typeof catalog.availablePublicVouchers, 'function', 'public discovery must enforce voucher availability');
  assert.deepEqual(catalog.availablePublicVouchers([offer], new Map([['ONCE',1]]), now), []);
  assert.deepEqual(catalog.availablePublicVouchers([offer], new Map([['ONCE',0]]), now), [offer]);
  assert.deepEqual(catalog.availablePublicVouchers([{...offer,active:false}], new Map(), now), []);
});

test('Vietnam midnight resets one shared daily allowance and requires three full days with quota', async()=>{
 const before=new Date('2026-12-28T16:59:59.999Z'), after=new Date('2026-12-28T17:00:00.000Z');
 assert.equal(catalog.vietnamVoucherDay(before).lt.toISOString(),after.toISOString());
 assert.equal(catalog.vietnamVoucherDay(after).gte.toISOString(),after.toISOString());
 const p={...row,dailyAccountGroup:'opening',startsAt:new Date('2026-12-27T17:00:00Z'),endsAt:new Date('2026-12-30T17:00:00Z')};
 assert.equal(catalog.dailyVoucherConfigurationValid(p),true);
 for (const bad of [{quantityLimit:0},{startsAt:null},{endsAt:new Date('2026-12-31T17:00:00Z')},{startsAt:new Date('2026-12-27T18:00:00Z')}])
   assert.equal(catalog.dailyVoucherConfigurationValid({...p,...bad}),false);
 assert.equal(catalog.publicVoucherCard(p,0,1,true,before,true).status,'daily-limit');
 assert.equal(catalog.publicVoucherCard(p,0,1,true,before,true).dailyLimitResetsAt.toISOString(),after.toISOString());
 assert.equal(catalog.publicVoucherCard(p,0,1,true,after,false).status,'available');
 let calls=0;
 const db={order:{groupBy:async q=>{
   calls++; assert.deepEqual(q.where.promotionDailyAccountGroup,{in:['opening']});
   assert.equal(q.where.customerId,'customer');assert.deepEqual(q.where.createdAt,catalog.vietnamVoucherDay(before));
   assert.deepEqual(q.where.status,{not:'cancelled'});
   return [{promotionDailyAccountGroup:'opening',_count:{_all:1}}];
 }}};
 assert.deepEqual(await catalog.dailyVoucherGroupsUsed(db,'customer',[p,p],before),new Set(['opening']));
 assert.equal((await catalog.dailyVoucherGroupsUsed(db,null,[p],before)).size,0);
 assert.equal(calls,1);
});

test('personal voucher history does not consume global quota twice; per-code limit and legacy exceptions',()=>{
 const limited={...row,accountLimit:1};
 assert.equal(publicVoucherCard(limited,1,1,true,now).status,'used');
 assert.equal(publicVoucherCard(limited,1,0,true,now).status,'available');
 assert.equal(publicVoucherCard({...limited,accountLimit:0},1,9,true,now).status,'available');
 assert.equal(publicVoucherCard({...limited,endsAt:now},1,1,true,now).status,'expired');
});
