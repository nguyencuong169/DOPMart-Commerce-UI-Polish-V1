import { describe, expect, it } from 'vitest';
import { clearCatalogSearch, catalogPriceOptions, clampPage, DEFAULT_FILTERS, pageWindow, readCatalogQuery, writeCatalogQuery } from '../src/utils/catalogNavigation';

describe('catalog navigation', () => {
  it('round trips filters, sorting and page without default parameters', () => {
    const state = {...DEFAULT_FILTERS, category:'drinks', quick:'sale', query:'Coca', brand:'Coca-Cola', maxPrice:30000, inStock:true, sort:'price-asc', page:3};
    expect(readCatalogQuery(writeCatalogQuery(state))).toEqual(state);
    expect(writeCatalogQuery(DEFAULT_FILTERS)).toEqual({});
  });
  it('rejects invalid numbers, repeated values and unsupported options', () => {
    expect(readCatalogQuery({page:'1.5',maxPrice:'Infinity',q:['a','b'],quick:'fake',sort:'fake',inStock:'true'})).toEqual(DEFAULT_FILTERS);
    expect(readCatalogQuery({page:'9999999999999999999999'}).page).toBe(1);
    expect(clampPage(9,2)).toBe(2);
    expect(clampPage(-2,5)).toBe(1);
  });
  it('keeps a bounded pagination window with stable first and last buttons', () => {
    expect(pageWindow(1,3)).toEqual([1,2,3]);
    expect(pageWindow(1,20)).toEqual([1,2,3,4,'after',20]);
    expect(pageWindow(10,20)).toEqual([1,'before',9,10,11,'after',20]);
    expect(pageWindow(20,20)).toEqual([1,'before',17,18,19,20]);
  });
});

it('round trips highest discount sort',()=>{
  expect(readCatalogQuery(writeCatalogQuery({...DEFAULT_FILTERS,sort:'discount-desc'})).sort).toBe('discount-desc');
});

it('clears the submitted search without losing other filters or sort',()=>{
  expect(clearCatalogSearch({q:'coca',category:'drinks',maxPrice:'20000',quick:'sale',sort:'price-asc',page:'2'}))
    .toEqual({category:'drinks',quick:'sale',maxPrice:'20000',sort:'price-asc'});
});
it('keeps custom budget URLs selectable',()=>{
  expect(catalogPriceOptions(20000)).toEqual([10000,15000,20000,30000,50000,100000]);
  expect(catalogPriceOptions(15000).filter(n=>n===15000)).toHaveLength(1);
});

it('opens old ?category=sale links as the sale filter, since Ưu đãi is not a category',()=>{
  expect(readCatalogQuery({category:'sale'})).toEqual({...DEFAULT_FILTERS,quick:'sale'});
  expect(writeCatalogQuery(readCatalogQuery({category:'sale',maxPrice:'20000'}))).toEqual({quick:'sale',maxPrice:'20000'});
  expect(readCatalogQuery({category:'drinks',quick:'sale'})).toMatchObject({category:'drinks',quick:'sale'});
});

it('round trips valid partner store slugs and rejects malformed store parameters',()=>{
  const state = {...DEFAULT_FILTERS, store:'bep-nha-may'};
  expect(readCatalogQuery(writeCatalogQuery(state))).toEqual(state);
  expect(readCatalogQuery({store:'  Bep-Nha-May  '}).store).toBe('bep-nha-may');
  expect(readCatalogQuery({store:'invalid_slug!'}).store).toBe('');
});
