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

it('H16 legacy price and combo terms from newer cart cannot be overwritten by older public read',async()=>{
  const legacy={...PRODUCTS[0]!,id:'legacy-home',price:12000,oldPrice:16000,units:[],inventory:{quantity:10}};
  const combo={...PRODUCTS[0]!,id:'combo:home-h16',category:'combo',price:18000,oldPrice:24000,units:[],comboItems:[{productId:'a',qty:1},{productId:'b',qty:1}]};
  let release!:(rows:[typeof legacy,typeof combo])=>void;
  vi.spyOn(catalogService,'list').mockResolvedValueOnce([legacy,combo]).mockImplementationOnce(()=>new Promise(resolve=>{release=resolve;}));
  await refreshProducts();
  const pending=refreshProducts();await Promise.resolve();
  const current=beginCatalogObservation();
  observeCartProduct(current,{...legacy,price:21000,oldPrice:null,active:true});
  observeCartProduct(current,{...combo,price:21000,oldPrice:24000,comboItems:[{productId:'a',qty:2},{productId:'b',qty:1}],active:true});
  release([legacy,combo]);await pending;
  expect(products[0]?.price).toBe(21000);expect(products[0]?.oldPrice).toBeNull();
  expect(products[1]?.price).toBe(21000);expect(products[1]?.comboItems?.[0]?.qty).toBe(2);
});
it('H16 price from selected multipack is never copied into the public base SKU',async()=>{
  const p={...PRODUCTS[0]!,price:12000,oldPrice:15000,units:[
    {id:'single',productId:PRODUCTS[0]!.id,name:'Hộp',price:12000,oldPrice:15000,multiplier:1,isDefault:true,sortOrder:0},
    {id:'pack',productId:PRODUCTS[0]!.id,name:'Lốc',price:47000,oldPrice:null,multiplier:4,isDefault:false,sortOrder:1}]};
  vi.spyOn(catalogService,'list').mockResolvedValueOnce([p]);
  await refreshProducts();observeCartProduct(beginCatalogObservation(),{...p,price:46000,oldPrice:null,units:[p.units[0]!,{...p.units[1]!,price:46000}],active:true});
  expect(products[0]?.price).toBe(12000);expect(products[0]?.oldPrice).toBe(15000);
  expect(products[0]?.units?.find(u=>u.id==='pack')?.price).toBe(46000);
});
