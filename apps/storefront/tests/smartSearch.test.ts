import {describe,it,expect} from 'vitest';
import {rankProducts,searchTokens} from '../src/utils/smartSearch';
import {PRODUCTS,CATEGORIES} from '../src/data/mockData';
const hits=(q:string)=>rankProducts(PRODUCTS,q,CATEGORIES);
describe('Smart Commerce search',()=>{
  it('normalizes Vietnamese accents, punctuation and compact units',()=>{
    expect(searchTokens('Đồ uống Coca-Cola 330ml')).toBe('do uong coca cola 330 ml');
    expect(hits('COCA cola 330 ML')[0].product.id).toBe('p1');
    expect(hits('pepsi330ml')[0].product.id).toBe('p14');
  });
  it('recognizes aliases and category-specific language',()=>{
    expect(hits('bo huc')[0].product.id).toBe('p12');
    expect(hits('bim bim').every(h=>h.product.category==='snacks')).toBe(true);
    expect(hits('mi tom').some(h=>h.product.id==='p5')).toBe(true);
    expect(hits('haohao')[0].product.id).toBe('p5');
  });
  it('matches a single typo and ranks exact matches first',()=>{
    expect(hits('pepsi')[0]).toMatchObject({product:{id:'p14'},approximate:false});
    expect(hits('pespi')[0]).toMatchObject({product:{id:'p14'},approximate:true});
    expect(hits('modren 65g')[0]).toMatchObject({product:{id:'p17'},approximate:true});
  });
  it('does not fuzzy-match pack sizes or return unrelated products',()=>{
    expect(hits('pepsi 331ml')).toHaveLength(0);
    expect(hits('not-a-product-19876')).toHaveLength(0);
    expect(hits('lays 44g')[0].product.id).toBe('p15');
  });
});

it('finds category aliases while typing partial words, without relaxing unit matching',()=>{
  expect(hits('kho').some(h=>h.product.category==='snacks')).toBe(true);
  expect(hits('bim bi').some(h=>h.product.category==='snacks')).toBe(false);
  expect(hits('pepsi 331ml')).toHaveLength(0);
});
