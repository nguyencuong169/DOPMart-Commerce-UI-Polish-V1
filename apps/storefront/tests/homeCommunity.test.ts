import { describe, expect, it } from 'vitest';
import type { PartnerStorePublic, Product, ProductUnit } from '../src/types';
import { selectHomeCommunityOffers, selectHomeMarketPreviews, selectHomeBoardPreviews, selectHomeMarketRows, homeMarketRowTones, freshHomeMarketOffer, matchesHomeMarketOffer, homeMarketObservationConflict, validHomeBoardSnapshot, nextHomeBoardExpiry, type HomeBoardPreview } from '../src/utils/homeCommunity';

function product(id: string, partnerStoreId: string, availableQuantity = 5): Product {
  const unit = (unitId: string, multiplier: number, price: number): ProductUnit => ({
    id: unitId, productId: id, name: multiplier === 1 ? 'Gói' : 'Lốc',
    multiplier, price, oldPrice: null, imagePath: null, isDefault: multiplier > 1, sortOrder: multiplier,
  });
  return {
    id, name: 'Món ' + id, partnerStoreId, category: 'snack', price: 24000,
    units: [unit(id + '-pack', 3, 24000), unit(id + '-single', 1, 9000)],
    inventory: { quantity: 20, availableQuantity },
  } as Product;
}
function store(id: string, previewProducts: Product[], patch: Partial<PartnerStorePublic> = {}): PartnerStorePublic {
  return {
    id, name: 'Gian hàng ' + id, status: 'ACTIVE', isOpenNow: true,
    availability: 'open', previewProducts, ...patch,
  } as PartnerStorePublic;
}
describe('V1 community public shop previews', () => {
  it('uses precise smallest sale unit pricing and prefers unique public shops', () => {
    const products = [
      store('one', [product('a', 'one'), product('b', 'one')]),
      store('two', [product('c', 'two')]),
      store('three', [product('d', 'three')]),
    ];
    expect(selectHomeCommunityOffers(products)).toEqual([
      { storeId: 'one', storeName: 'Gian hàng one', productId: 'a', productName: 'Món a',
        unitId: 'a-single', unitName: 'Gói', price: 9000 },
      { storeId: 'two', storeName: 'Gian hàng two', productId: 'c', productName: 'Món c',
        unitId: 'c-single', unitName: 'Gói', price: 9000 },
    ]);
  });
  it('never presents paused, pending, closed, archived, or inconsistent seller listings', () => {
    const stores = [
      store('one', [product('a', 'one')], { status: 'PAUSED', availability: 'paused' }),
      store('two', [product('b', 'two')], { status: 'PENDING', availability: 'pending' }),
      store('three', [product('c', 'three')], { isOpenNow: false, availability: 'outside_hours' }),
      store('four', [product('d', 'four')], { status: 'ARCHIVED', availability: 'archived' }),
      store('five', [product('e', 'one')]),
    ];
    expect(selectHomeCommunityOffers(stores)).toEqual([]);
  });
  it('excludes unavailable, unknown, insufficient pack stock, invalid units, and combos', () => {
    const insufficient = product('pack', 'one', 2);
    insufficient.units = insufficient.units!.filter(unit => unit.multiplier > 1);
    const unknown = product('unknown', 'one');
    unknown.inventory = {quantity: 20};
    expect(selectHomeCommunityOffers([store('one', [
      product('unavailable', 'one', 0),
      unknown,
      insufficient,
      {...product('invalid', 'one'), units: [{ ...product('invalid', 'one').units![0], price: -1000 }]},
      {...product('combo', 'one'), category: 'combo'},
    ])])).toEqual([]);
  });
  it('deduplicates listings and returns at most two real items or an honest empty state', () => {
    const a = product('a', 'one');
    expect(selectHomeCommunityOffers([store('one', [a, a, product('b', 'one'), product('c', 'one')])])
      .map(item => item.productId)).toEqual(['a', 'b']);
    expect(selectHomeCommunityOffers([])).toEqual([]);
  });
});


describe('V1 homepage independent market and board cards', () => {
  it('sorts newest available offers across shops and preserves the matching unit art and shop identity', () => {
    const a = {...product('a', 'one'), createdAt:'2026-12-01'};
    const b = {...product('b', 'two'), createdAt:'2026-12-15'};
    b.units![1] = {...b.units![1]!, imagePath:'uploads/products/b/single.webp'};
    expect(selectHomeMarketPreviews([store('one',[a]),store('two',[b])], 'new').map(r=>r.productId)).toEqual(['b','a']);
    const preview=selectHomeMarketPreviews([store('one',[a]),store('two',[b])], 'new')[0]!;
    expect(preview.product.imagePath).toBe('uploads/products/b/single.webp');
    expect(preview.product.partnerStore?.name).toBe('Gian hàng two');
    expect(preview.price).toBe(9000);
  });
  it('does not infer a smallest unit discount from the default pack price', () => {
    const discounted = product('discount','one');
    discounted.units![1]={...discounted.units![1]!, oldPrice:10000};
    const regular = product('regular','one');
    regular.oldPrice = 30000;
    expect(selectHomeMarketPreviews([store('one',[regular,discounted])], 'deals').map(r=>r.productId)).toEqual(['discount']);
    const expensive = product('expensive','one');
    expensive.units![1]={...expensive.units![1]!, price:21000};
    expect(selectHomeMarketPreviews([store('one',[regular,expensive])], 'budget').map(r=>r.productId)).toEqual(['regular']);
  });
  const now=Date.parse('2026-12-28T12:00:00Z');
  function post(id:string, patch:Partial<HomeBoardPreview>={}):HomeBoardPreview {
    return {id,title:id,type:'Cần bán',author:'Đồng nghiệp',created:now-1_000,until:now+10_000,
      ended:false,expired:false,likeCount:0,commentCount:0,...patch};
  }
  it('keeps only real active visible posts, newest first and exact categories',()=>{
    const rows=[post('a',{created:now-5_000}),post('b',{type:'Tặng đồ'}),
      post('ended',{ended:true}),post('expired',{until:now}),post('future',{created:now+1}),
      post('invalid',{id:'bad/post'}),post('a')];
    expect(selectHomeBoardPreviews(rows,'new',now).map(r=>r.id)).toEqual(['b','a']);
    expect(selectHomeBoardPreviews(rows,'Tặng đồ',now).map(r=>r.id)).toEqual(['b']);
  });
  it('uses actual reactions and replies for the interest filter, without fake popular posts',()=>{
    const rows=[post('none'),post('heart',{likeCount:1}),post('reply',{commentCount:2})];
    expect(selectHomeBoardPreviews(rows,'hot',now).map(r=>r.id)).toEqual(['reply','heart']);
    expect(selectHomeBoardPreviews([post('zero')],'hot',now)).toEqual([]);
  });
});

describe('V1 market stalls and purchase guard', () => {
  it('fills two distinct sellers without repeated cards; a single seller splits across a generic follow-up row', () => {
    const a = store('one', ['a','b','c','d','e'].map(id => product(id,'one')));
    const b = store('two', ['f','g'].map(id => product(id,'two')));
    const multiple=selectHomeMarketRows([a,b], 'new');
    expect(multiple.map(row=>row.store?.id)).toEqual(['one','two']);
    expect(multiple[0]?.offers.map(offer=>offer.productId)).toEqual(['a','b']);
    expect(multiple[1]?.offers.map(offer=>offer.productId)).toEqual(['f','g']);
    const solo=selectHomeMarketRows([a], 'new');
    expect(solo.map(row=>row.store?.id??null)).toEqual([null,null]);
    expect(solo.map(row=>row.offers.length)).toEqual([2,2]);
    expect(new Set(solo.flatMap(row=>row.offers.map(offer=>offer.productId))).size).toBe(4);
    // V1 keeps a single real stall and every preview on one scrollable rail.
    const compact=selectHomeMarketRows([a], 'new', true);
    expect(compact.map(row=>row.store?.id)).toEqual(['one']);
    expect(compact[0]?.offers.map(offer=>offer.productId)).toEqual(['a','b','c','d','e']);
    expect(selectHomeMarketRows([a,b], 'new', true).map(row=>row.offers.length)).toEqual([5,2]);
    const imbalanced=selectHomeMarketRows([
      store('small',[product('a','small')]),
      store('large',['b','c','d'].map(id=>product(id,'large'))),
    ],'new');
    expect(imbalanced.map(row=>row.store)).toEqual([null,null]);
    expect(imbalanced.map(row=>row.offers.map(offer=>offer.productId))).toEqual([['a','b'],['c','d']]);
    expect(imbalanced.flatMap(row=>row.offers.map(offer=>offer.storeId))).toEqual(['small','large','large','large']);
    expect(selectHomeMarketRows([], 'new')).toEqual([{store:null,offers:[]}]);
    expect(selectHomeMarketRows([store('one',[product('a','one')])],'new')).toHaveLength(1);
  });
  it('honors configured store colors and distinguishes generic or duplicate panels', () => {
    const first = store('first', [], {themeTone:'navy'});
    const second = store('second', [], {themeTone:'green'});
    expect(homeMarketRowTones([{store:first,offers:[]},{store:second,offers:[]}])).toEqual(['navy','green']);
    expect(homeMarketRowTones([{store:null,offers:[]},{store:first,offers:[]}])).toEqual(['community','navy']);
    expect(new Set(homeMarketRowTones([{store:first,offers:[]},{store:{...second,themeTone:'navy'},offers:[]}])).size).toBe(2);
    expect(new Set(homeMarketRowTones([{store:null,offers:[]},{store:null,offers:[]}])).size).toBe(2);
  });
  it('keys conflicts by actual source values and does not turn a deleted pack into global sold-out',()=>{
    const p=product('single','one',20);
    const shown=selectHomeMarketPreviews([store('one',[p])],'new')[0]!;
    const exact={unitId:shown.unitId,unitName:shown.unitName,unitMultiplier:1,unitPrice:shown.price,stock:20};
    expect(homeMarketObservationConflict(shown,p,exact)).toBe('');
    expect(homeMarketObservationConflict(shown,{...p,inventory:{quantity:20,availableQuantity:1}}, {...exact,stock:1}))
      .not.toBe(homeMarketObservationConflict(shown,{...p,inventory:{quantity:20,availableQuantity:2}}, {...exact,stock:2}));
    expect(homeMarketObservationConflict(shown,{...p,units:p.units!.filter(unit=>unit.multiplier===1),inventory:{quantity:20,availableQuantity:0}},
      {unitId:'single-pack',unitMultiplier:1,stock:0})).toBe('');
    expect(homeMarketObservationConflict(shown,{...p,active:false})).toContain('active');
    expect(homeMarketObservationConflict(shown,{...p,partnerStoreId:null,partnerStore:null})).toContain('seller');
    expect(homeMarketObservationConflict(shown,{...p,partnerStore:{...store('one',[]),isOpenNow:false}})).toContain('sellerOpen');
    expect(homeMarketObservationConflict(shown,{...p,units:p.units!.map(unit=>({...unit,oldPrice:12000}))})).toContain('oldPrice');
  });
  it('requires the advertised exact unit, price, seller and sufficient fresh stock', () => {
    const p=product('single','one');
    const shown=selectHomeMarketPreviews([store('one',[p])],'new')[0]!;
    expect(matchesHomeMarketOffer(shown,p)).toBe(true);
    expect(freshHomeMarketOffer([store('one',[p])],shown)?.unitId).toBe('single-single');
    const changed={...p,units:p.units!.map(unit=>unit.multiplier===1?{...unit,price:unit.price+1}:unit)};
    expect(matchesHomeMarketOffer(shown,changed)).toBe(false);
    expect(freshHomeMarketOffer([store('one',[changed])],shown)).toBeUndefined();
    expect(freshHomeMarketOffer([store('one',[p],{isOpenNow:false})],shown)).toBeUndefined();
    expect(matchesHomeMarketOffer(shown,{...p,partnerStoreId:'two'})).toBe(false);
    expect(matchesHomeMarketOffer(shown,{...p,inventory:{quantity:5,availableQuantity:0}})).toBe(false);
  });
});

describe('HOME-01 board snapshot validation and expiry',()=>{
  const now=Date.parse('2026-12-30T00:00:00Z');
  const valid:HomeBoardPreview={id:'post',title:'Tin QA',type:'Cần bán',author:'QA',created:now-1000,until:now+1000,ended:false,expired:false,likeCount:1,commentCount:2};
  it('accepts empty and well-formed ended, expired and current posts without confusing shape with eligibility',()=>{
    expect(validHomeBoardSnapshot([])).toBe(true);
    expect(validHomeBoardSnapshot([valid,{...valid,id:'expired',until:now,expired:true}])).toBe(true);
    expect(selectHomeBoardPreviews([valid,{...valid,id:'expired',until:now,expired:true}],'new',now).map(p=>p.id)).toEqual(['post']);
  });
  it.each([null,{...valid,id:123},{...valid,author:42},{...valid,likeCount:'1'},{...valid,ended:'false'},{...valid,created:'2026-12-29'}])('rejects malformed post %j',row=>{
    expect(validHomeBoardSnapshot([row])).toBe(false);
  });
  it('rejects duplicate IDs and never throws in numeric-ID tie sorting',()=>{
    expect(validHomeBoardSnapshot([valid,valid])).toBe(false);
    expect(selectHomeBoardPreviews([{...valid,id:123},{...valid,id:456}] as unknown as HomeBoardPreview[],'new',now)).toEqual([]);
  });
  it('schedules only nearest active expiry and advances to the next',()=>{
    const rows=[valid,{...valid,id:'later',until:now+3000},{...valid,id:'ended',ended:true,until:now+200}];
    expect(nextHomeBoardExpiry(rows,now)).toBe(now+1000);
    expect(nextHomeBoardExpiry(rows,now+1000)).toBe(now+3000);
    expect(nextHomeBoardExpiry(rows,now+3000)).toBeUndefined();
  });
});
