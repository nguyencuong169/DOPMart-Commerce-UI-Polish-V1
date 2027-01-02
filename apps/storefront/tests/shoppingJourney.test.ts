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
    expect(browseReturnPath(captureBrowseOrigin(next,home,pdp,500))).toBe('/products');
  });
  it('resumes deals and only permits explicit internal post-login destinations',()=>{
    const deals={name:'deals',fullPath:'/deals'};
    expect(browseReturnPath(captureBrowseOrigin(null,deals,pdp,200))).toBe('/deals');
    for(const path of ['/',catalog.fullPath,pdp.fullPath,'/account?tab=wishlist','/checkout','/deals','/rao-vat','/rao-vat?xem=xu-huong','/rao-vat?muc=can-ban','/orders','/cart','/group-start','/group-orders','/group-order/Ab_cd-01'])expect(isSafeJourneyRedirect(path)).toBe(true);
    for(const path of ['//evil.test','https://evil.test','/\\evil.test','/login','/admin','/products/other','/rao-vat/evil','/group-order/','/group-order/%2F%2Fevil.test','/group-order/abc/extra','/unknown',null,['/checkout']])expect(isSafeJourneyRedirect(path)).toBe(false);
  });
  it('retains V1 wallet and community routes without broadening legacy or external redirects',()=>{
    for(const path of ['/account/prepaid','/account/prepaid?card=abc#history','/partner-stores?shop=abc','/community?shop=abc#offers']){
      expect(isSafeJourneyRedirect(path)).toBe(true);
      expect(isSafeJourneyRedirect(path,false)).toBe(false);
    }
    for(const path of ['/account/prepaid/other','/partner-stores/other','/community/other','//partner-stores','/account%2Fprepaid','/partner-stores\\external.test','/account/prepaid%2F..','/community%2F%2Fevil.test']){
      expect(isSafeJourneyRedirect(path)).toBe(false);
    }
  });
});
