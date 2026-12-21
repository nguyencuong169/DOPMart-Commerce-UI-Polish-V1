import { comboCardPackshots } from '../../../combo-card-packshots';
import { stockLimit } from '../utils/guestCart';
import { defineStore } from 'pinia';
import { reactive, computed, ref } from 'vue';
import { catalogService } from '../services/catalog';
import { remote, request } from '../services/customer';
import { rankProducts, normalizeSearch } from '../utils/smartSearch';
export { normalizeSearch };
import { createRequestGate } from '../utils/requestGate';
import type { Category, PartnerStorePublic, Product } from '../types';
import { resolveComboComposition, type ComboDefinition } from '../utils/comboComponents';
import { discountPercent } from '../utils/discountPercent';
import { DEFAULT_FILTERS, PAGE_SIZE } from '../utils/catalogNavigation';
import { matchesCatalogSource } from '../utils/v1SellerDisplay';
import { stageSellerSearchText } from '../utils/stageSellerDiscovery';

export const products = reactive<Product[]>([]);
export const combos = reactive<ComboDefinition[]>([]);
export const comboComposition = computed(()=>resolveComboComposition(products,combos));
export const comboComponents = computed(()=>new Map([...comboComposition.value].map(([id,lines])=>[id,lines.map(line=>line.product)])));
export const comboCardArtwork = computed(() => new Map([...comboComposition.value].map(([id, lines]) => [id, comboCardPackshots(lines)])));
export const categories = reactive<Category[]>([]);
export const partnerStores = reactive<PartnerStorePublic[]>([]);
export const partnerStoresLoading = ref(false);
export const partnerStoresError = ref<string | null>(null);
export const hasPartnerStoresSnapshot = ref(false);
export const loading = ref(false);
export const error = ref<string | null>(null);
export const hasCatalogSnapshot=ref(false);
export const refreshing=computed(()=>loading.value&&hasCatalogSnapshot.value);
export const initialLoading=computed(()=>loading.value&&!hasCatalogSnapshot.value);

export const catalog = reactive({...DEFAULT_FILTERS});

export const searchHits=computed(()=>rankProducts(products,catalog.query,categories,
  typeof __STOREFRONT_DESIGN__ !== 'undefined' && __STOREFRONT_DESIGN__ === 'v3' ? stageSellerSearchText : undefined));
// Facet counts and the result set use the same predicates. Brand options
// depend on the other active filters, but keep the selected value removable.
const matchingWithoutBrand = computed(() => searchHits.value.map(hit=>hit.product).filter(p =>
  (!catalog.store || p.partnerStoreId === catalog.store) &&
  matchesCatalogSource(p,catalog.source) &&
  (catalog.quick !== 'featured' || p.isFeatured) &&
  (catalog.quick !== 'new' || (p.homeShelf === undefined ? p.isNew && !(p.oldPrice != null && p.oldPrice > p.price) : p.homeShelf === 'new')) &&
  (catalog.quick !== 'best' || p.homeShelf === 'best') &&
  (catalog.quick !== 'sale' || (p.homeShelf === undefined ? p.oldPrice != null && p.oldPrice > p.price : p.homeShelf === 'sale')) &&
  (!catalog.maxPrice || p.price <= catalog.maxPrice) &&
  (!catalog.inStock || stockLimit(p)>0) && (!catalog.outOfStock || stockLimit(p)===0)
));
export const matchingProducts = computed(()=>matchingWithoutBrand.value.filter(p=>!catalog.brand||p.brand===catalog.brand));
export const availableBrands = computed(()=>[...new Set([
  ...matchingWithoutBrand.value.filter(p=>matchesCategory(p,catalog.category)).map(p=>p.brand).filter(Boolean),
  ...(catalog.brand?[catalog.brand]:[]),
])].sort((a,b)=>a.localeCompare(b,'vi')));
export function matchesCategory(p: Product, id: string) {
  return id === 'all' || (id === 'sale' ? p.oldPrice != null && p.oldPrice > p.price : p.category === id);
}
export const filtered = computed(() => {
  const list = matchingProducts.value.filter(p=>matchesCategory(p, catalog.category));
  if (catalog.quick === 'best' && catalog.sort === 'popular' && !catalog.query.trim()) return list.sort((a,b)=>(a.bestSellerRank??Infinity)-(b.bestSellerRank??Infinity));
  return catalog.sort==='discount-desc'?list.sort((a,b)=>discountPercent(b.price,b.oldPrice)-discountPercent(a.price,a.oldPrice)||a.price-b.price):catalog.sort==='price-asc'?list.sort((a,b)=>a.price-b.price):catalog.sort==='price-desc'?list.sort((a,b)=>b.price-a.price):catalog.sort==='new'?list.sort((a,b)=>Number(b.isNew)-Number(a.isNew)):catalog.query.trim()?list:list.sort((a,b)=>Number(b.isFeatured)-Number(a.isFeatured));
});
export const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE)));
export const pageItems = computed(() => filtered.value.slice((catalog.page - 1) * PAGE_SIZE, catalog.page * PAGE_SIZE));

export function resetCatalog() {
  Object.assign(catalog, DEFAULT_FILTERS);
}

// Keep a short-lived catalog snapshot across routes; never duplicate in-flight reads.
const productGate=createRequestGate(()=>catalogService.list(),5_000);
const categoryGate=createRequestGate(()=>request<Category[]>('/categories'),60_000);
const comboGate=createRequestGate(()=>request<ComboDefinition[]>('/combos'),5_000);
const partnerStoreGate=createRequestGate(()=>request<PartnerStorePublic[]>('/partner-stores','GET',undefined,AbortSignal.timeout(8000)),5_000);
let productTask:Promise<void>|undefined, categoryTask:Promise<void>|undefined, comboTask:Promise<void>|undefined, partnerStoreTask:Promise<void>|undefined;
export function loadProducts():Promise<void> { return loadProductSnapshot(false); }
export function refreshProducts():Promise<void> { return loadProductSnapshot(true); }
function loadProductSnapshot(force: boolean):Promise<void> {
  if(productTask)return productTask;
  if(!force&&productGate.fresh()&&!error.value)return Promise.resolve();
  loading.value=true;error.value=null;
  productTask=productGate.get(force).then(data=>{
    products.splice(0,products.length,...data);
    hasCatalogSnapshot.value=true;
  }).catch(e=>{error.value=e instanceof Error?e.message:String(e);}).finally(()=>{loading.value=false;productTask=undefined;});
  return productTask;
}
export function loadCategories():Promise<void> {
  if(!remote||categoryGate.fresh())return Promise.resolve();
  if(categoryTask)return categoryTask;
  categoryTask=categoryGate.get().then(data=>{categories.splice(0,categories.length,...data);}).catch(e=>{console.error('loadCategories',e);}).finally(()=>{categoryTask=undefined;});
  return categoryTask;
}
export function loadCombos():Promise<void> {
  if(!remote||comboGate.fresh())return Promise.resolve();
  if(comboTask)return comboTask;
  comboTask=comboGate.get().then(data=>{combos.splice(0,combos.length,...(data||[]));}).catch(e=>{console.error('loadCombos',e);}).finally(()=>{comboTask=undefined;});
  return comboTask;
}
export function loadPartnerStores(force = false):Promise<void> {
  if(!remote)return Promise.resolve();
  if(partnerStoreTask)return partnerStoreTask;
  if(!force && partnerStoreGate.fresh() && !partnerStoresError.value)return Promise.resolve();
  partnerStoresLoading.value=true;
  partnerStoresError.value=null;
  partnerStoreTask=partnerStoreGate.get(force).then(data=>{
    partnerStores.splice(0,partnerStores.length,...(data||[]));
    hasPartnerStoresSnapshot.value=true;
  }).catch(e=>{
    partnerStoresError.value=e instanceof Error?e.message:String(e);
  }).finally(()=>{
    partnerStoresLoading.value=false;
    partnerStoreTask=undefined;
  });
  return partnerStoreTask;
}

export const useCatalogStore = defineStore('catalog', () => ({
  products,
  combos,
  categories,
  partnerStores,
  partnerStoresLoading,
  partnerStoresError,
  hasPartnerStoresSnapshot,
  catalog,
  filtered,
  totalPages,
  pageItems,
  loading,
  hasCatalogSnapshot,refreshing,initialLoading,
  error,
  loadProducts,
  loadCategories,
  loadCombos,
  loadPartnerStores,
  resetCatalog,
}));
