import { describe, it, expect, vi, afterEach } from 'vitest';
import { createRemoteCatalog } from '../src/services/catalog';
import { PRODUCTS } from './fixtures/catalog';
import { formatMoney } from '../src/utils/formatMoney';
import { catalog, products, filtered, availableBrands, normalizeSearch, resetCatalog } from '../src/stores/catalog';

afterEach(() => {
  vi.unstubAllGlobals();
  resetCatalog();
  products.splice(0);
});

describe('remote catalog', () => {
  it('treats a missing product as not found, but a server failure as an error', async () => {
    // The service captures fetch when it is created, so stub first.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 404 })));
    await expect(createRemoteCatalog('https://api.example/api').detail('gone')).resolves.toBeNull();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 500 })));
    await expect(createRemoteCatalog('https://api.example/api').detail('gone')).rejects.toThrow();
  });
  it('loads products from the API endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(PRODUCTS), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }));
    vi.stubGlobal('fetch', fetchMock);
    const service = createRemoteCatalog('https://api.example/api');
    await expect(service.list()).resolves.toEqual(PRODUCTS);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example/api/products',
      expect.objectContaining({ credentials: 'same-origin' }),
    );
  });
  it('formats VND', () => { expect(formatMoney(25000)).toBe('25.000đ'); });
});

describe('Commerce V2 catalog discovery', () => {
  it('normalizes Vietnamese names for accent-insensitive search', () => {
    expect(normalizeSearch('Đồ uống Hảo Hảo')).toBe('do uong hao hao');
  });
  it('opens the sale category based on actual discounted prices', () => {
    resetCatalog();
    const p = PRODUCTS[0];
    products.splice(0, products.length, {...p,id:'discounted',price:10000,oldPrice:12000}, {...p,id:'full-price',price:10000,oldPrice:null});
    catalog.category='sale';
    expect(filtered.value.map(x=>x.id)).toEqual(['discounted']);
  });
  it('respects price, category, and real stock together', () => {
    resetCatalog();
    const p = PRODUCTS[0];
    products.splice(0, products.length, {...p,id:'available',price:10000,inventory:{quantity:5}}, {...p,id:'sold-out',price:10000,inventory:{quantity:0}}, {...p,id:'expensive',price:50000,inventory:{quantity:2}});
    catalog.category=p.category; catalog.maxPrice=20000;catalog.inStock=true;
    expect(filtered.value.map(x=>x.id)).toEqual(['available']);
  });
  it('ranks actual discounts first and sorts equally discounted items by price',()=>{
    resetCatalog();
    const p=PRODUCTS[0];
    products.splice(0,products.length,{...p,id:'none',price:15000,oldPrice:10000},{...p,id:'small',price:18000,oldPrice:20000},{...p,id:'large',price:10000,oldPrice:20000},{...p,id:'large-cheaper',price:5000,oldPrice:10000});
    catalog.sort='discount-desc';
    expect(filtered.value.map(p=>p.id)).toEqual(['large-cheaper','large','small','none']);
  });
  it('offers brands matching other active facets and keeps a selected unavailable brand removable',()=>{
    resetCatalog();
    const p=PRODUCTS[0];
    products.splice(0,products.length,
      {...p,id:'one',category:'drinks',brand:'Brand A',price:10000},
      {...p,id:'two',category:'drinks',brand:'Brand B',price:40000},
      {...p,id:'three',category:'snacks',brand:'Brand C',price:10000});
    catalog.category='drinks';catalog.maxPrice=15000;
    expect(availableBrands.value).toEqual(['Brand A']);
    catalog.brand='Brand B';
    expect(availableBrands.value).toEqual(['Brand A','Brand B']);
    expect(filtered.value).toHaveLength(0);
  });
});
