import { expect, describe, it } from 'vitest';
import { computed, reactive } from 'vue';
import type { PartnerStoreSummary } from '../src/types';
import { readCatalogQuery, writeCatalogQuery } from '../src/utils/catalogNavigation';
import { displayedSellerGroups, hasMatchingSellerBreakdown, matchesCatalogSource, nonCancelledSellerTotal, productSeller, selectedSellerVoucherCodes } from '../src/utils/v1SellerDisplay';

const linked = (id: string, name = 'Bếp Mây', owned = true) => ({
  partnerStoreId: id,
  partnerStore: {id, name, selfFulfilled:owned, voucherEligible:owned} as PartnerStoreSummary,
});

describe('V1 linked seller display', () => {
  it('keeps seller source in the URL and rejects ambiguous query values', () => {
    const parsed = readCatalogQuery({q:'hạt điều',source:'partner',page:'2'});
    expect(writeCatalogQuery(parsed)).toEqual({q:'hạt điều',source:'partner',page:'2'});
    expect(readCatalogQuery({source:['partner','dop']}).source).toBe('all');
  });

  it('recognizes linked products without a hydrated shop name and does not mislabel them as DOP', () => {
    expect(matchesCatalogSource({},'dop')).toBe(true);
    expect(matchesCatalogSource(linked('bep-may'),'dop')).toBe(false);
    expect(matchesCatalogSource({partnerStoreId:'bep-may'},'partner')).toBe(true);
    expect(productSeller({partnerStoreId:'bep-may'}).name).toBe('Gian hàng liên kết');
    expect(productSeller(linked('legacy','Bếp cũ',false)).selfFulfilled).toBe(false);
  });

  it('retains unit-specific lines and separates similarly named shops by ID', () => {
    const lines = [
      {id:'p:box',product:linked('a')},
      {id:'q:bottle',product:{}},
      {id:'p:pack',product:linked('a')},
      {id:'r:box',product:linked('b')},
    ];
    const groups = displayedSellerGroups(lines,item=>item.product,true);
    expect(groups.map(group=>[group.storeId,group.lines.map(line=>line.id)]))
      .toEqual([['a',['p:box','p:pack']],[null,['q:bottle']],['b',['r:box']]]);
    expect(displayedSellerGroups(lines,item=>item.product,false)[0].lines).toBe(lines);
    expect(displayedSellerGroups([lines[1]],item=>item.product,true)[0].name).toBe('');
  });

  it('sends only normalized vouchers for selected seller IDs, not DOP or other shops', () => {
    expect(selectedSellerVoucherCodes(['b',null,'a','b'],{b:' save5 ',a:'',unselected:'wrong'}))
      .toEqual({b:'SAVE5'});
    expect(selectedSellerVoucherCodes(['constructor'],{})).toEqual({});
    const draft=reactive<Record<string,string>>(Object.create(null));
    const typed=computed(()=>selectedSellerVoucherCodes(['a'],draft));
    expect(typed.value).toEqual({});
    draft.a='new10';
    expect(typed.value).toEqual({a:'NEW10'});
  });

  it('totals only non-cancelled portions, including already delivered ones', () => {
    expect(nonCancelledSellerTotal([
      {status:'shipping',total:63630}, {status:'cancelled',total:7000},
    ])).toBe(63630);
    expect(nonCancelledSellerTotal([
      {status:'cancelled',total:63630}, {status:'completed',total:7000}, {status:'pending',total:3000},
    ])).toBe(10000);
    expect(nonCancelledSellerTotal([
      {status:'cancelled',total:63630}, {status:'completed',total:0},
    ])).toBe(0);
  });

  it('does not add a post-cancellation total for untouched, fully cancelled or invalid records', () => {
    expect(nonCancelledSellerTotal()).toBeNull();
    expect(nonCancelledSellerTotal([{status:'completed',total:7000}])).toBeNull();
    expect(nonCancelledSellerTotal([{status:'cancelled',total:7000}])).toBeNull();
    expect(nonCancelledSellerTotal([{status:'cancelled',total:7000},{status:'shipping',total:-1}])).toBeNull();
  });

  it('requires complete, server-quoted, reconciled seller totals before mixed checkout', () => {
    const sellerOrders = [
      {partnerStoreId:null,sellerName:'DOP Mart',subtotal:30000,shippingFee:0,discount:3000,total:27000,voucherCode:'DOP3'},
      {partnerStoreId:'a',sellerName:'Bếp Mây',subtotal:40000,shippingFee:2000,discount:4000,total:38000,voucherCode:'STORE4'},
    ];
    const quote = {total:65000,sellerOrders};
    expect(hasMatchingSellerBreakdown(quote,[null,'a'])).toBe(true);
    expect(hasMatchingSellerBreakdown(quote,[null,'b'])).toBe(false);
    expect(hasMatchingSellerBreakdown({total:65000},[null,'a'])).toBe(false);
    expect(hasMatchingSellerBreakdown({...quote,total:64000},[null,'a'])).toBe(false);
    expect(hasMatchingSellerBreakdown({...quote,sellerOrders:[sellerOrders[0],sellerOrders[0]]},[null,'a'])).toBe(false);
  });
});
