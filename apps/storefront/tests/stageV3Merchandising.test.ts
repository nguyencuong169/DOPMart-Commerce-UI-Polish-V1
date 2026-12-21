import { describe, expect, it } from 'vitest';
import type { Product, ProductUnit, CartItem } from '../src/types';
import { stageAvailable, stageArtwork, stageBasketState, stageOnSale, stageUnit, pickMoodProduct, stageWord, offerAvailable, comboPartArtwork, pickVaried } from '../src/design-v3/stageMerchandising';

const unit = (id: string, multiplier: number, extra: Partial<ProductUnit> = {}): ProductUnit => ({
  id, productId: 'sku', multiplier, price: 10000 * multiplier, oldPrice: null, name: id,
  imagePath: 'uploads/products/'+id+'.webp', isDefault: false, sortOrder: 0, ...extra,
});
const product = (id: string, extra: Partial<Product> = {}): Product => ({
  id, name: id, category:'drinks', price:60000, oldPrice:70000, unit:'lốc',
  badge:'', isNew:false, isFeatured:false, desc:'', brand:'', origin:'', shelfLife:'',
  calories:'', sugar:'', sodium:'', protein:'', imagePath:'uploads/products/bulk.webp',
  inventory:{quantity:20,availableQuantity:8}, units:[unit('bulk',6,{isDefault:true}),unit('single',1)], ...extra,
});
const line = (extra: Partial<CartItem> = {}): CartItem => ({id:'sku:bulk',productId:'sku',unitId:'bulk',qty:1,checked:true,stock:8,...extra});

describe('V3 stage merchandising — isolated from default product unit', () => {
  it('uses the smallest pack and its price/artwork even when default is bulk', () => {
    const p=product('sku');
    expect(stageUnit(p)?.id).toBe('single');
    expect(stageUnit(p)?.price).toBe(10000);
    expect(stageArtwork(p)).toMatchObject({ imagePath:'uploads/products/single.webp', unit:'single', price:10000, oldPrice:null });
    expect(p.units?.[0].id).toBe('bulk');
  });
  it('does not substitute a bulk photo when the smallest unit has no photo', () => {
    expect(stageArtwork(product('sku',{units:[unit('single',1,{imagePath:null})]})).imagePath).toBeNull();
  });
  it('does not use bulk-pack discounts on the home card or on Deals', () => {
    const bulk = unit('bulk',6,{isDefault:true,oldPrice:70000});
    const single = unit('single',1);
    expect(stageOnSale(product('sku',{homeShelf:'sale',units:[bulk,single]}))).toBe(false);
    expect(stageOnSale(product('sku',{units:[bulk,single]}))).toBe(false);
    const example = product('sku',{homeShelf:'sale',units:[bulk,{...single,oldPrice:12000}]});
    expect(stageOnSale(example)).toBe(true);
    expect(stageArtwork(example).oldPrice).toBe(12000);
  });
  it('preserves combo identity and ignores invalid units when selecting a home pack', () => {
    expect(stageUnit(product('sku',{category:'combo'}))).toBeUndefined();
    expect(stageUnit(product('sku',{units:[unit('bad',0),unit('invalid',1,{price:-1}),unit('valid',4)]}))?.id).toBe('valid');
  });
  it('uses available stock and smallest multiplier, including reserved/absent inventory', () => {
    expect(stageAvailable(product('a',{inventory:{quantity:50,availableQuantity:0}}))).toBe(false);
    expect(stageAvailable(product('b',{inventory:{quantity:2},units:[unit('bulk',6)]}))).toBe(false);
    expect(stageAvailable(product('c',{inventory:null}))).toBe(false);
    expect(stageAvailable(product('d',{units:undefined,inventory:{quantity:1}}))).toBe(true);
  });
  it('accounts for all unit multipliers and legacy line keys before allowing another item', () => {
    const p=product('sku');
    expect(stageBasketState(p,[line(),line({id:'sku:single',unitId:'single',qty:2})])).toEqual({quantity:2,atLimit:true});
    expect(stageBasketState(p,[line({productId:undefined,unitId:undefined,id:'sku',qty:1}),line({productId:'unrelated',qty:20})])).toEqual({quantity:0,atLimit:false});
    expect(stageBasketState(p,[line({unitMultiplier:6})]).atLimit).toBe(false);
  });
  it('blocks at 99 sale units without reducing legitimate physical stock to 99', () => {
    const p=product('sku',{inventory:{quantity:120}});
    expect(stageBasketState(p,[line({qty:16})]).atLimit).toBe(false);
    expect(stageBasketState(p,[line({unitId:'single',qty:99})]).atLimit).toBe(true);
  });
  it('replaces unavailable preferred mood SKU with a purchasable category packshot', () => {
    const scene={id:'sleepy',sku:'preferred',category:'drinks'};
    const unavailable=product('preferred',{inventory:{quantity:20,availableQuantity:0}});
    const noPhoto=product('noPhoto',{units:[unit('single',1,{imagePath:null})]});
    const fallback=product('fallback');
    expect(pickMoodProduct([unavailable,noPhoto,fallback],scene)?.id).toBe('fallback');
    expect(pickMoodProduct([unavailable,noPhoto],scene)?.id).toBe('noPhoto');
    expect(pickMoodProduct([unavailable],scene)).toBeUndefined();
  });
  it('uses category words rather than display index', () => {
    expect(stageWord(product('a'))).toBe('MÁT');
    expect(stageWord(product('a',{category:'snacks'}))).toBe('GIÒN');
    expect(stageWord(product('a',{category:'other'}))).toBe('MỚI');
  });
  it('names a feel that fits the product when its category is too broad', () => {
    expect(stageWord(product('Red Bull Extra'))).toBe('TỈNH');
    expect(stageWord(product('Lotte Xylitol Cool',{category:'candy'}))).toBe('THE');
    expect(stageWord(product('Kẹo dẻo Zoo Jelly',{category:'candy'}))).toBe('DẺO');
    expect(stageWord(product('Xúc xích heo Ponnie',{category:'noodles'}))).toBe('ĐẬM');
  });
  it('shows the default pack of a combo item, because that is what the combo contains', () => {
    expect(comboPartArtwork(product('sku')).imagePath).toBe('uploads/products/bulk.webp');
  });
  it('fills a short row with different brands and pack colours before repeating one', () => {
    const of=(sku:string,brand:string)=>product(sku,{brand,units:[unit('one',1,{imagePath:`uploads/products/${sku}/packshot.webp`})]});
    const milk=of('sku-00058','TH'), milk2=of('sku-00355','TH'), crab=of('sku-24908','Poca'), jelly=of('sku-03188','Orion');
    expect(pickVaried([milk,milk2,crab,jelly],3).map(p=>p.id)).toEqual(['sku-00058','sku-24908','sku-03188']);
    expect(pickVaried([milk,milk2],3).map(p=>p.id)).toEqual(['sku-00058','sku-00355']);
  });
  it('honors exact voucher start and expiry, status, and rejects malformed dates', () => {
    const now=Date.parse('2026-12-20T08:00:00Z');
    const base={code:'DOP',kind:'percent',value:10,minimum:0,status:'available'};
    expect(offerAvailable({...base, startsAt:new Date(now).toISOString(),endsAt:new Date(now+1).toISOString()},now)).toBe(true);
    expect(offerAvailable({...base, endsAt:new Date(now).toISOString()},now)).toBe(false);
    expect(offerAvailable({...base, startsAt:new Date(now+1).toISOString()},now)).toBe(false);
    expect(offerAvailable({...base, startsAt:'invalid'},now)).toBe(false);
    expect(offerAvailable({...base, status:'used'},now)).toBe(false);
    expect(offerAvailable(base,now)).toBe(true);
  });
});
