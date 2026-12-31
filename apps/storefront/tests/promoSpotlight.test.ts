import { describe, expect, it } from 'vitest';
import type { Product } from '../src/types';
import { discountPercent } from '../src/utils/discountPercent';
import { comboDealsOf, maxComboSaving, pickHeadlineOffer, pickSpotlightCombo, validPromotionSnapshot, validPartnerVoucherSnapshot, currentlyAdvertisablePromotions } from '../src/utils/promoSpotlight';

const combo = (id: string, price: number, oldPrice: number | null, quantity = 10, extra: Partial<Product> = {}): Product => ({
  id, name: id, price, oldPrice, category: 'combo', badge: '', isNew: false, isFeatured: false, desc: '', unit: 'gói',
  brand: '', origin: '', shelfLife: '', calories: '', sugar: '', sodium: '', protein: '',
  inventory: { quantity }, imagePath: null, ...extra,
});
const promo = (code: string, kind: string, value: number, minimum: number) => ({ code, kind, value, minimum });

describe('pickHeadlineOffer', () => {
  const rows = [
    promo('YEAREND15', 'percent', 15, 200000),
    promo('GIAM20K', 'fixed', 20000, 150000),
    promo('OFFICE12', 'percent', 12, 120000),
    promo('DOP10', 'percent', 10, 50000),
  ];

  it('takes the percent code with the lowest minimum, whatever order the API returns', () => {
    expect(pickHeadlineOffer(rows)?.code).toBe('DOP10');
    expect(pickHeadlineOffer([...rows].reverse())?.code).toBe('DOP10');
  });

  it('breaks a tie on minimum by the bigger discount, then by code', () => {
    expect(pickHeadlineOffer([promo('B', 'percent', 10, 50000), promo('A', 'percent', 12, 50000)])?.code).toBe('A');
    expect(pickHeadlineOffer([promo('B', 'percent', 10, 50000), promo('A', 'percent', 10, 50000)])?.code).toBe('A');
  });

  it('ignores fixed, shipping and invalid codes and does not mutate its input', () => {
    const input = [promo('FIX', 'fixed', 10000, 0), promo('SHIP', 'shipping', 0, 0), promo('BAD', 'percent', 0, 0), promo('OVER', 'percent', 101, 0)];
    const copy = [...input];
    expect(pickHeadlineOffer(input)).toBeUndefined();
    expect(input).toEqual(copy);
  });
});

describe('combo spotlight', () => {
  const list = [
    combo('small', 29600, 32210),        // 8%
    combo('deadline', 118700, 139600),   // 14%
    combo('pantry', 86100, 100220),      // 14%
    combo('soldout', 10000, 20000, 0),   // 50% but cannot be bought
    combo('plain', 5000, null),          // no saving
  ];

  it('keeps only combos in stock and measures the saving against buying separately', () => {
    const deals = comboDealsOf([...list, { ...list[0], id: 'sku', category: 'snacks' }]);
    expect(deals.map(deal => deal.product.id)).toEqual(['small', 'deadline', 'pantry', 'plain']);
    // Rounded down like the card badge: 139.600 -> 118.700 is 14.97%, shown as -14%.
    expect(deals.map(deal => deal.percent)).toEqual([8, 14, 14, 0]);
    for (const deal of deals) expect(deal.percent).toBe(discountPercent(deal.product.price, deal.product.oldPrice));
  });

  it('reports the deepest saving among combos that can be bought', () => {
    expect(maxComboSaving(comboDealsOf(list))).toBe(14);
    expect(maxComboSaving([])).toBe(0);
  });

  it('spotlights the deepest saving, cheaper on a tie', () => {
    expect(pickSpotlightCombo(comboDealsOf(list))?.id).toBe('pantry'); // 14% like deadline, but cheaper
    expect(pickSpotlightCombo(comboDealsOf([
      combo('a', 20000, 25000), combo('b', 16000, 20000),
    ]))?.id).toBe('b');
    expect(pickSpotlightCombo([])).toBeNull();
  });
});

describe('HOME-01 public voucher contract',()=>{
  const valid=promo('VALID','percent',20,10000);
  it('accepts empty, fixed and percent promotions, filtering future, expired, inactive and shipping',()=>{
    const now=Date.parse('2026-12-30T00:00:00Z');
    const input=[valid,promo('FIX','fixed',10000,0),{...valid,code:'FUTURE',startsAt:new Date(now+1000).toISOString()},{...valid,code:'END',endsAt:new Date(now).toISOString()},{...valid,code:'OFF',active:false},promo('SHIP','shipping',0,0)];
    expect(validPromotionSnapshot([])).toBe(true);
    expect(validPromotionSnapshot(input)).toBe(true);
    expect(currentlyAdvertisablePromotions(input,now).map(row=>row.code)).toEqual(['VALID','FIX']);
  });
  it.each([null,{...valid,minimum:-100},{...valid,minimum:'100'},{...valid,minimum:undefined},{...valid,value:101},{...valid,value:'20'},{...valid,endsAt:'bad-date'},{...valid,startsAt:'2026-12-31',endsAt:'2026-12-30'}])('rejects malformed promotions %j',row=>{
    expect(validPromotionSnapshot([row])).toBe(false);
  });
  it('rejects duplicate codes and does not choose a corrupt minimum',()=>{
    expect(validPromotionSnapshot([valid,valid])).toBe(false);
    expect(pickHeadlineOffer([{...valid,minimum:-100}])).toBeUndefined();
  });
});

describe('partner voucher snapshots',()=>{
 const one={...promo('SAME','percent',10,10000),id:'one',partnerStoreId:'shop-a',issuerName:'Shop A',storeOpen:true,status:'available',endsAt:null,saved:false,ownUses:0};
 it('accepts same code for different issuers and legitimate archived receipts',()=>{
  const two={...one,id:'two',partnerStoreId:'shop-b',issuerName:'Shop B'};
  const archived={...one,id:'archived:shop-c',partnerStoreId:'shop-c',kind:null,value:null,minimum:null,status:'archived',storeOpen:false,ownUses:1};
  expect(validPartnerVoucherSnapshot([one,two,archived])).toBe(true);
 });
 it.each([null,{...one,value:999},{...one,minimum:-1},{...one,status:'unknown'},{...one,endsAt:'bad'},{...one,id:''},{...one,partnerStoreId:''}])('rejects malformed partner voucher %j',row=>{
  expect(validPartnerVoucherSnapshot([row])).toBe(false);
 });
 it('rejects duplicate identity or same issuer and code',()=>{
  expect(validPartnerVoucherSnapshot([one,one])).toBe(false);
  expect(validPartnerVoucherSnapshot([one,{...one,id:'other'}])).toBe(false);
 });
});
