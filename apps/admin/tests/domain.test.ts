import {describe,it,expect} from 'vitest';import {validateProduct, retailPriceFromCost, weightedAverageCost, grossMarginPct} from '../src/domain';const p={id:'1',name:'Test',category:'drinks',price:1000,stock:1,target:10,selling:true,sku:'SKU-001',active:true};describe('product',()=>{it('valid',()=>expect(validateProduct(p)).toBe(''));it('negative stock',()=>expect(validateProduct({...p,stock:-1})).not.toBe(''));it('empty name',()=>expect(validateProduct({...p,name:' '})).not.toBe(''));it('fractional price',()=>expect(validateProduct({...p,price:1.5})).not.toBe(''))});
describe('pricing & weighted average cost',()=>{
  it('computes 115% retail price rounded half-up to 100 VND',()=>{
    expect(retailPriceFromCost(0)).toBe(0);
    expect(retailPriceFromCost(38000)).toBe(43700);
    expect(retailPriceFromCost(7350)).toBe(8500);
    expect(retailPriceFromCost(6733)).toBe(7700);
    expect(retailPriceFromCost(8925)).toBe(10300);
  });
  it('computes integer weighted-average cost half-up',()=>{
    expect(weightedAverageCost(0, 0, 5, 10000)).toBe(10000);
    expect(weightedAverageCost(2, 10000, 2, 12000)).toBe(11000);
    expect(weightedAverageCost(1, 10000, 2, 10001)).toBe(10001);
  });
  it('computes gross margin percentage on retail price',()=>{
    expect(grossMarginPct(11500, 10000)).toBe(13);
    expect(grossMarginPct(0, 10000)).toBe(0);
  });
});