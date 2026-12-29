import { describe, expect, it } from 'vitest';
import type { Product, ProductUnit, CartItem } from '../src/types';
import { sameStageOffer, stageBasketLine, stageBasketState as sharedStageBasketState } from '../src/utils/stageSalePresentation';
import { stageAvailable, stageArtwork, stageBasketState, stageComboProductIds, stageComboShelf, stageUnit, pickMoodProduct, stageWord, offerAvailable } from '../src/design-v2/stageMerchandising';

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

describe('shared linked-store showcased unit', () => {
  it('returns only an existing line for the displayed pack, not another unit or SKU', () => {
    const p = product('sku');
    const bulk = line();
    const single = line({id:'sku:single',unitId:'single',qty:2});
    const other = line({id:'other:single',productId:'other',unitId:'single',qty:3});
    expect(stageBasketLine(p,[bulk,other,single])).toBe(single);
    expect(sharedStageBasketState(p,[bulk,other,single]).quantity).toBe(2);
    expect(stageBasketLine(p,[bulk,other])).toBeUndefined();
    expect(stageBasketLine(p,[{...single,qty:0}])).toBeUndefined();
    expect(stageBasketLine(p,[line({id:'sku',productId:undefined,unitId:undefined})])).toBeUndefined();
  });
  it('allows a genuine unitless V1 offer without converting a stale explicit pack', () => {
    const base=product('sku',{units:[],price:12000,unit:'Lon',partnerStoreId:'shop'});
    const same={...base};
    expect(sameStageOffer(base,same,true)).toBe(true);
    expect(sameStageOffer(base,same)).toBe(false);
    expect(sameStageOffer(base,{...same,price:13000},true)).toBe(false);
    expect(sameStageOffer(base,{...same,unit:'Lốc'},true)).toBe(false);
    expect(sameStageOffer(base,{...same,partnerStoreId:'other'},true)).toBe(false);
    expect(sameStageOffer(base,{...same,units:[unit('new',1)]},true)).toBe(false);
    expect(sameStageOffer(base,{...same,units:undefined},true)).toBe(false);
    expect(sameStageOffer(base,{...same,units:[unit('',1)]},true)).toBe(false);
    const legacy=line({id:'sku',unitId:'',unitMultiplier:1});
    const stale=line({id:'sku:old',unitId:'old'});
    expect(stageBasketLine(base,[stale,legacy],undefined,true)).toBe(legacy);
    expect(stageBasketLine(base,[stale],undefined,true)).toBeUndefined();
    expect(stageBasketLine(base,[legacy])).toBeUndefined();
  });
  it('resolves a legacy line only when the default pack is the showcased unit', () => {
    const p = product('sku',{units:[unit('single',1,{isDefault:true}),unit('bulk',6)]});
    const legacy = line({id:'sku',productId:undefined,unitId:undefined});
    expect(stageBasketLine(p,[legacy])).toBe(legacy);
    expect(sharedStageBasketState(p,[legacy]).quantity).toBe(1);
  });
});

describe('V2 stage merchandising — isolated from V1 default unit', () => {
  it('uses the smallest pack and its price/artwork even when default is bulk', () => {
    const p=product('sku');
    expect(stageUnit(p)?.id).toBe('single');
    expect(stageUnit(p)?.price).toBe(10000);
    expect(stageArtwork(p).imagePath).toBe('uploads/products/single.webp');
    expect(p.units?.[0].id).toBe('bulk');
  });
  it('does not substitute a bulk photo when the smallest unit has no photo', () => {
    expect(stageArtwork(product('sku',{units:[unit('single',1,{imagePath:null})]})).imagePath).toBeNull();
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
  it('uses explicitly named attributes and never invents a word from the category', () => {
    expect(stageWord(product('milk', {name: 'TH true MILK không đường'}))).toBe('KHÔNG ĐƯỜNG');
    expect(stageWord(product('milk', {name: 'Sữa', variantLabel: 'Ít đường · 110ml'}))).toBe('ÍT ĐƯỜNG');
    expect(stageWord(product('oishi', {name: 'Snack Oishi bí đỏ bò nướng'}))).toBe('BÍ ĐỎ');
    expect(stageWord(product('gum', {name: 'Gum', variantLabel: 'không đường hóa học'}))).toBeUndefined();
    expect(stageWord(product('unknown', {name: 'Sữa tươi', category: 'drinks'}))).toBeUndefined();
    expect(stageWord(product('glued', {name: 'notít đường', category: 'drinks'}))).toBeUndefined();
  });
  it('creates one color lane per distinct ingredient, not per unit in its recipe', () => {
    const p = product('combo', {comboItems: [{productId:'a', qty:2}, {productId:'b', qty:1}, {productId:'a', qty:1}]});
    expect(stageComboProductIds(p)).toEqual(['a','b']);
    expect(p.comboItems?.map(row => row.qty)).toEqual([2,1,1]);
  });
  it('pairs 2 + 4 and 3 + 3 without changing which combos are featured', () => {
    const c = (id: string, count: number) => product(id, {
      comboItems: Array.from({length: count}, (_, i) => ({productId:String(i), qty:1})),
    });
    const listings = [c('first',2), c('second',3), c('third',3), c('fourth',4)];
    expect(stageComboShelf(listings).map(p => p.id)).toEqual(['first','fourth','second','third']);
    expect(listings.map(p => p.id)).toEqual(['first','second','third','fourth']);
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
