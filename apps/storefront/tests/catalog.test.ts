import { describe, it, expect } from 'vitest';
import { mockCatalog } from '../src/services/catalog';
import { formatMoney } from '../src/utils/formatMoney';
describe('catalog', () => {
  it('returns independent product copies', async () => { const a = await mockCatalog.list(); const b = await mockCatalog.list(); expect(a.length).toBeGreaterThan(0); expect(a[0]).not.toBe(b[0]); });
  it('returns null for unknown products', async () => { expect(await mockCatalog.detail('unknown')).toBeNull(); });
  it('formats VND', () => { expect(formatMoney(25000)).toBe('25.000đ'); });
});

import { catalog, products, filtered, availableBrands, normalizeSearch, resetCatalog } from '../src/stores/catalog';
describe('Commerce V2 catalog discovery', () => {
  it('normalizes Vietnamese names for accent-insensitive search', () => {
    expect(normalizeSearch('Đồ uống Hảo Hảo')).toBe('do uong hao hao');
  });
  it('opens the sale category based on actual discounted prices', async () => {
    resetCatalog();
    const [p] = await mockCatalog.list();
    products.splice(0, products.length, {...p,id:'discounted',price:10000,oldPrice:12000}, {...p,id:'full-price',price:10000,oldPrice:null});
    catalog.category='sale';
    expect(filtered.value.map(x=>x.id)).toEqual(['discounted']);
    resetCatalog(); products.splice(0);
  });
  it('respects price, category, and real stock together', async () => {
    resetCatalog();
    const [p] = await mockCatalog.list();
    products.splice(0, products.length, {...p,id:'available',price:10000,inventory:{quantity:5}}, {...p,id:'sold-out',price:10000,inventory:{quantity:0}}, {...p,id:'expensive',price:50000,inventory:{quantity:2}});
    catalog.category=p.category; catalog.maxPrice=20000;catalog.inStock=true;
    expect(filtered.value.map(x=>x.id)).toEqual(['available']);
    resetCatalog(); products.splice(0);
  });
});

it('ranks actual discounts first and sorts equally discounted items by price',async()=>{
  resetCatalog();
  const [p]=await mockCatalog.list();
  products.splice(0,products.length,{...p,id:'none',price:15000,oldPrice:10000},{...p,id:'small',price:18000,oldPrice:20000},{...p,id:'large',price:10000,oldPrice:20000},{...p,id:'large-cheaper',price:5000,oldPrice:10000});
  catalog.sort='discount-desc';
  expect(filtered.value.map(p=>p.id)).toEqual(['large-cheaper','large','small','none']);
  resetCatalog();products.splice(0);
});

it('offers brands matching other active facets and keeps a selected unavailable brand removable',async()=>{
  resetCatalog();
  const [p]=await mockCatalog.list();
  products.splice(0,products.length,
    {...p,id:'one',category:'drinks',brand:'Brand A',price:10000},
    {...p,id:'two',category:'drinks',brand:'Brand B',price:40000},
    {...p,id:'three',category:'snacks',brand:'Brand C',price:10000});
  catalog.category='drinks';catalog.maxPrice=15000;
  expect(availableBrands.value).toEqual(['Brand A']);
  catalog.brand='Brand B';
  expect(availableBrands.value).toEqual(['Brand A','Brand B']);
  expect(filtered.value).toHaveLength(0);
  resetCatalog();products.splice(0);
});
