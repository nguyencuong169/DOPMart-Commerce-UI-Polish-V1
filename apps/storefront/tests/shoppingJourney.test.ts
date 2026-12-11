import {describe,it,expect} from 'vitest';
import {browseReturnPath,captureBrowseOrigin,isSafeJourneyRedirect,resumeBrowseScroll} from '../src/utils/shoppingJourney';
const catalog={name:'catalog',fullPath:'/products?category=drinks&maxPrice=20000&sort=price-asc'};
const pdp={name:'pdp',fullPath:'/product?id=p1'};
const cart={name:'cart',fullPath:'/cart'};
const home={name:'storefront',fullPath:'/'};

describe('purchase continuity',()=>{
  it('remembers the complete catalog filter and scroll position after opening a product',()=>{
    const origin=captureBrowseOrigin(null,catalog,pdp,620.3);
    expect(origin).toEqual({path:catalog.fullPath,top:620,kind:'catalog'});
    expect(browseReturnPath(origin)).toBe(catalog.fullPath);
    expect(captureBrowseOrigin(origin,pdp,cart,100)).toBe(origin);
    expect(resumeBrowseScroll(origin,cart,catalog)).toBe(620);
  });
  it('does not restore unrelated filters or override a new browse origin',()=>{
    const first=captureBrowseOrigin(null,catalog,pdp,620);
    const other={name:'catalog',fullPath:'/products?category=noodles'};
    expect(resumeBrowseScroll(first,pdp,other)).toBeNull();
    const next=captureBrowseOrigin(first,other,cart,-8);
    expect(browseReturnPath(next)).toBe(other.fullPath);
    expect(resumeBrowseScroll(next,cart,other)).toBe(0);
    expect(captureBrowseOrigin(next,home,pdp,500)).toEqual({ path: '/', top: 500, kind: 'home' });
  });
  it('resumes deals and only permits explicit internal post-login destinations',()=>{
    const deals={name:'deals',fullPath:'/deals'};
    expect(browseReturnPath(captureBrowseOrigin(null,deals,pdp,200))).toBe('/deals');
    for(const path of ['/',catalog.fullPath,pdp.fullPath,'/account?tab=wishlist','/checkout','/deals','/orders','/cart'])expect(isSafeJourneyRedirect(path)).toBe(true);
    const code='Ab-_'.repeat(10)+'xyz';
    for(const path of ['/group-order/'+code,'/group-order/'+code+'?source=invite#top'])expect(isSafeJourneyRedirect(path)).toBe(true);
    for(const path of ['/group-order/','/group-order/short','/group-order/'+code+'/extra','/group-order/'+code+'%2fextra','/group-order/'+code+'\n'])expect(isSafeJourneyRedirect(path)).toBe(false);
    for(const path of ['//evil.test','https://evil.test','/\\evil.test','/login','/admin','/products/other','/unknown',null,['/checkout']])expect(isSafeJourneyRedirect(path)).toBe(false);
  });
});
