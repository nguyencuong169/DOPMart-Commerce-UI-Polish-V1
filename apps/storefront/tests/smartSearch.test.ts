import {describe,it,expect} from 'vitest';
import {rankProducts,searchTokens} from '../src/utils/smartSearch';
import {PRODUCTS,CATEGORIES} from './fixtures/catalog';
import type {Product} from '../src/types';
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

describe('search vocabulary the product names do not contain',()=>{
  const item=(id:string,name:string,category:string,overrides:Partial<Product>={})=>({...PRODUCTS[0],id,name,brand:name.split(' ')[0],unit:'Gói',category,price:20000,oldPrice:null,isNew:false,isFeatured:false,...overrides}) as Product;
  const shelf=[
    item('milk-1','TH true MILK không đường','drinks',{brand:'TH true Milk'}),
    item('yogurt-1','Sữa chua Vinamilk ít đường','drinks',{brand:'Vinamilk'}),
    item('gum-1','Lotte Xylitol việt quất','candy',{brand:'Lotte Xylitol'}),
    item('gum-2','Cool Air bạc hà khuynh diệp','candy',{brand:'Cool Air'}),
    item('jelly-1','Kẹo dẻo Boom đào','candy',{brand:'Orion',price:9000,oldPrice:12000}),
    item('bull-1','Red Bull Extra','drinks',{brand:'Red Bull'}),
    item('noodle-1','Xúc xích heo Ponnie','noodles',{brand:'Ponnie'})
  ];
  const ids=(q:string)=>rankProducts(shelf,q,CATEGORIES).map(h=>h.product.id);
  it('finds milk when the shopper types the Vietnamese word',()=>{
    expect(ids('sữa')).toEqual(expect.arrayContaining(['milk-1','yogurt-1']));
    expect(ids('sua')).toEqual(ids('sữa'));
  });
  it('finds chewing gum by its Vietnamese name and energy drinks by their category word',()=>{
    expect(ids('kẹo cao su').sort()).toEqual(['gum-1','gum-2']);
    expect(ids('nước tăng lực')).toEqual(['bull-1']);
  });
  it('treats sale words as the sale filter does: only discounted products',()=>{
    expect(ids('giảm giá')).toEqual(['jelly-1']);
    expect(ids('ưu đãi')).toEqual(['jelly-1']);
  });
  it('does not turn a two-letter query into a prefix of unrelated words',()=>{
    expect(ids('mi')).toEqual(['noodle-1']);
    expect(ids('mil')).toContain('milk-1');
  });
});
