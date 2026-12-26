import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allocateSkuDiscount } from '../src/sku-discount-allocation.ts';

test('allocate saved voucher across SKU prices exactly and deterministically',()=>{
 assert.deepEqual(allocateSkuDiscount([10000n,20000n,30000n],7000n,['a','b','c']),[1167n,2333n,3500n]);
 assert.deepEqual(allocateSkuDiscount([1n,1n,1n],2n,['c','a','b']),[0n,1n,1n]);
 assert.deepEqual(allocateSkuDiscount([0n,0n],0n,['a','b']),[0n,0n]);
 assert.deepEqual(allocateSkuDiscount([0n,5n],5n,['a','b']),[0n,5n]);
 assert.throws(()=>allocateSkuDiscount([10n],11n,['a']));
});
test('rounding preserves total and bounds across different saved line weights',()=>{
 for(let a=0;a<12;a++)for(let b=0;b<12;b++)for(let c=0;c<12;c++){
  const g=[BigInt(a),BigInt(b),BigInt(c)],discount=BigInt(Math.floor((a+b+c)*.73));
  const out=allocateSkuDiscount(g,discount,['c','b','a']);assert.equal(out.reduce((n,v)=>n+v,0n),discount);assert(out.every((v,i)=>v>=0n&&v<=g[i]));
 }
});
