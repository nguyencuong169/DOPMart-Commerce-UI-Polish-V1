import { describe, expect, it } from 'vitest';
import { selectDealSpotlight } from '../src/utils/dealSpotlight';
import type { Product, ProductUnit } from '../src/types';
import { PRODUCTS } from './fixtures/catalog';

const single: Product = { ...PRODUCTS[0], id:'single', category:'snacks', price:10200, oldPrice:12100,
  imagePath:'uploads/products/sku-64384/packshot.webp', inventory:{quantity:12} };
const combo: Product = { ...single, id:'combo:1', category:'combo', price:20000, oldPrice:24200, imagePath:null };
const artwork = new Map([[combo.id, {items:[single,single], remaining:1}]]);
describe('V3 Deal Studio picks an actual available offer', () => {
  it('prefers a real discounted bundle and preserves all purchase quantities', () => {
    expect(selectDealSpotlight([single,combo],artwork)).toMatchObject({product:combo,packs:[single,single],remaining:1});
  });
  it('uses discounted singles for a clean pilot without vouchers or combos', () => {
    expect(selectDealSpotlight([single],new Map())).toMatchObject({product:single,display:{price:10200,oldPrice:12100}});
  });
  it('skips sold out or incomplete combo artwork', () => {
    expect(selectDealSpotlight([{...combo,inventory:{quantity:0}},single],artwork)?.product.id).toBe(single.id);
    expect(selectDealSpotlight([combo,single],new Map())?.product.id).toBe(single.id);
  });
  it('uses actual default sale unit price and artwork', () => {
    const unit:ProductUnit={id:'pack',productId:single.id,name:'Vỉ 4',multiplier:4,price:39000,oldPrice:48000,imagePath:'uploads/products/pack.webp',isDefault:true,sortOrder:1};
    const p={...single,units:[unit]};
    expect(selectDealSpotlight([p],new Map())).toMatchObject({unit,display:{price:39000,oldPrice:48000,imagePath:unit.imagePath}});
    expect(selectDealSpotlight([{...p,inventory:{quantity:3}}],new Map())).toBeUndefined();
    expect(selectDealSpotlight([{...p,units:[{...unit,oldPrice:null}]}],new Map())).toBeUndefined();
  });
  it('does not invent an offer when stock or discounts are absent', () => {
    expect(selectDealSpotlight([{...single,oldPrice:null}],new Map())).toBeUndefined();
    expect(selectDealSpotlight([{...single,inventory:{quantity:0}}],new Map())).toBeUndefined();
  });
});
