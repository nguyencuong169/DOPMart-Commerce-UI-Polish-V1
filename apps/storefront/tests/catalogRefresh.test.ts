import {describe,it,expect,vi,afterEach} from 'vitest';
import {catalogService} from '../src/services/catalog';
import {PRODUCTS} from './fixtures/catalog';
import {products,loadProducts,refreshProducts,hasCatalogSnapshot,refreshing,initialLoading,error,loading,beginCatalogObservation,observeCartProduct} from '../src/stores/catalog';
import {loadHomeProducts,products as homeProducts} from '../src/stores/home';
afterEach(()=>{vi.restoreAllMocks();vi.useRealTimers();});
describe('V2.14 shared progressive catalog',()=>{
  it('coalesces initial reads, preserves the snapshot through refresh failure and supports an empty successful catalog',async()=>{
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const read=vi.spyOn(catalogService,'list').mockResolvedValueOnce([PRODUCTS[0]!]).mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce([]);
    const first=loadProducts(),second=loadHomeProducts();
    expect(first).toBe(second);
    expect(initialLoading.value).toBe(true);
    expect(refreshing.value).toBe(false);
    await first;
    expect(read).toHaveBeenCalledTimes(1);
    expect(hasCatalogSnapshot.value).toBe(true);
    expect(homeProducts.value).toBe(products);
    expect(products).toHaveLength(1);
    vi.setSystemTime(16000);
    const refresh=loadProducts();
    expect(refreshing.value).toBe(true);
    expect(initialLoading.value).toBe(false);
    expect(products).toHaveLength(1);
    await refresh;
    expect(error.value).toBe('Offline');
    expect(products).toHaveLength(1);
    await loadProducts();
    expect(read).toHaveBeenCalledTimes(3);
    expect(loading.value).toBe(false);
    expect(error.value).toBeNull();
    expect(hasCatalogSnapshot.value).toBe(true);
    expect(products).toHaveLength(0);
  });
});

it('preserves shelf row identity for unchanged snapshots and replaces changed price/stock',async()=>{
  const same={...PRODUCTS[0]!};
  vi.spyOn(catalogService,'list').mockResolvedValueOnce([same]).mockResolvedValueOnce([structuredClone(same)]).mockResolvedValueOnce([{...same,price:same.price+1000,inventory:{quantity:0}}]);
  await refreshProducts();
  const previous=products[0];
  await refreshProducts();
  expect(products[0]).toBe(previous);
  await refreshProducts();
  expect(products[0]).not.toBe(previous);
  expect(products[0]?.price).toBe(same.price+1000);
});

it('R3-04 fences an older cart response after a newer catalog snapshot',async()=>{
  const original={...PRODUCTS[0]!,inventory:{quantity:10},units:[{id:'a',productId:PRODUCTS[0]!.id,name:'Lon',price:10000,oldPrice:null,imagePath:null,multiplier:1,isDefault:true,sortOrder:0}]};
  const latest={...original,price:20000,inventory:{quantity:2},units:[{...original.units[0]!,price:20000}]};
  vi.spyOn(catalogService,'list').mockResolvedValueOnce([original]).mockResolvedValueOnce([latest]);
  await refreshProducts();
  const cartVersion=beginCatalogObservation();
  await refreshProducts();
  observeCartProduct(cartVersion,{...original,active:true});
  expect(products[0]?.units?.[0]?.price).toBe(20000);
  expect(products[0]?.inventory?.quantity).toBe(2);
});

it('R3-04 preserves later cart purchase fields when an earlier catalog read returns late',async()=>{
  const original={...PRODUCTS[0]!,inventory:{quantity:10},units:[{id:'a',productId:PRODUCTS[0]!.id,name:'Lon',price:10000,oldPrice:null,imagePath:null,multiplier:1,isDefault:true,sortOrder:0}]};
  const latest={...original,inventory:{quantity:2},units:[{...original.units[0]!,price:20000}]};
  let release!:(rows:typeof original[])=>void;
  vi.spyOn(catalogService,'list').mockResolvedValueOnce([original]).mockImplementationOnce(()=>new Promise(resolve=>{release=resolve;})).mockResolvedValueOnce([original]);
  await refreshProducts();
  const pending=refreshProducts();await Promise.resolve();
  observeCartProduct(beginCatalogObservation(),{...latest,active:true});
  release([original]);await pending;
  expect(products[0]?.units?.[0]?.price).toBe(20000);
  expect(products[0]?.inventory?.quantity).toBe(2);
  // A subsequent catalog read can validly supersede the cart observation.
  await refreshProducts();
  expect(products[0]?.units?.[0]?.price).toBe(10000);
  expect(products[0]?.inventory?.quantity).toBe(10);
});

it('R3-04 an older catalog response cannot resurrect a SKU withdrawn by a later cart read',async()=>{
  const original={...PRODUCTS[0]!};
  let release!:(rows:typeof original[])=>void;
  vi.spyOn(catalogService,'list').mockResolvedValueOnce([original]).mockImplementationOnce(()=>new Promise(resolve=>{release=resolve;})).mockResolvedValueOnce([original]);
  await refreshProducts();
  const pending=refreshProducts();await Promise.resolve();
  observeCartProduct(beginCatalogObservation(),{...original,active:false});
  expect(products).toHaveLength(0);
  release([original]);await pending;
  expect(products).toHaveLength(0);
  // Later authoritative public response is allowed to show a reopened product.
  await refreshProducts();expect(products.map(p=>p.id)).toEqual([original.id]);
});
