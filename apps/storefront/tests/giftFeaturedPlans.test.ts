import { describe, expect, it } from 'vitest';
import { featuredV1GiftPlans, readPrepaidPlans } from '../src/utils/prepaidCards';
const active=[100000,200000,300000,500000,1000000].map(faceValue=>({id:String(faceValue),name:String(faceValue),faceValue,price:faceValue,active:true}));
describe('V1 featured Gift plans',()=>{
 it('excludes 100k and inactive offers without changing supplier prices or order',()=>{
  const input=[...active].reverse().concat({id:'inactive',name:'Old',faceValue:800000,price:720000,active:false});
  const original=input.map(p=>({...p}));
  expect(featuredV1GiftPlans(input).map(p=>p.id)).toEqual(['200000','300000','500000','1000000']);
  expect(input).toEqual(original);
 });
 it('keeps active 100k only for the exact requested plan and never resurrects inactive ids',()=>{
  expect(featuredV1GiftPlans(active,'100000').map(p=>p.id)).toContain('100000');
  expect(featuredV1GiftPlans(active.map(p=>p.id==='100000'?{...p,active:false}:p),'100000').map(p=>p.id)).not.toContain('100000');
  expect(featuredV1GiftPlans(active.slice(0,1))).toEqual([]);
 });
});

it('validates fresh catalogues without guessing data and preserves historic active offer IDs',()=>{
  const duplicateFace={...active[2],id:'old-offer',price:280000};
  expect(readPrepaidPlans([...active,duplicateFace]).map(p=>p.id)).toContain('old-offer');
  expect(readPrepaidPlans([{...duplicateFace,active:false}])).toEqual([]);
  for(const invalid of [null,[active[0],active[0]],[{...active[0],price:100001}],[{...active[0],active:'true'}],[{...active[0],faceValue:NaN}]]){
    expect(()=>readPrepaidPlans(invalid)).toThrow();
  }
});
