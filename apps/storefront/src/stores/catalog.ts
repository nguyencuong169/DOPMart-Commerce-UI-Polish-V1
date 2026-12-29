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
import { newestFirst, popularFirst } from '../utils/homeShelfOrder';
import { DEFAULT_FILTERS, PAGE_SIZE } from '../utils/catalogNavigation';
import { matchesCatalogSource } from '../utils/v1SellerDisplay';
import { stageSellerSearchText } from '../utils/stageSellerDiscovery';
import { browseOfferPrices } from '../utils/homeSaleUnit';

export const products = reactive<Product[]>([]);
export const combos = reactive<ComboDefinition[]>([]);
export const comboComposition = computed(()=>resolveComboComposition(products,combos));
export const comboComponents = computed(()=>new Map([...comboComposition.value].map(([id,lines])=>[id,lines.map(line=>line.product)])));
export const comboCardArtwork = computed(() => new Map([...comboComposition.value].map(([id, lines]) => [id, comboCardPackshots(lines)])));
export const categories = reactive<Category[]>([]);
export const categoriesLoading = ref(false);
export const categoriesError = ref<string | null>(null);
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
// Keep price facets and ordering consistent with the unit the V1 card presents.
export function listingPrices(product: Product) {
  return typeof __STOREFRONT_DESIGN__ !== 'undefined' && __STOREFRONT_DESIGN__ === 'v1'
    ? browseOfferPrices(product) : product;
}
export function listingDiscount(product: Product) {
  const {price,oldPrice}=listingPrices(product);
  return oldPrice != null && oldPrice > price;
}
export function listingDiscountPercent(product: Product) {
  const {price,oldPrice}=listingPrices(product);
  return discountPercent(price,oldPrice);
}


export const searchHits=computed(()=>rankProducts(products,catalog.query,categories,
  typeof __STOREFRONT_DESIGN__ !== 'undefined' && __STOREFRONT_DESIGN__ === 'v3' ? stageSellerSearchText : undefined));
// Facet counts and the result set use the same predicates. Brand options
// depend on the other active filters, but keep the selected value removable.
const matchingWithoutBrand = computed(() => searchHits.value.map(hit=>hit.product).filter(p =>
  (!catalog.store || p.partnerStoreId === catalog.store) &&
  matchesCatalogSource(p,catalog.source) &&
  (catalog.quick !== 'featured' || p.isFeatured) &&
  // A filter describes the product, not the home shelf it landed on: a new product on sale is still new.
  (catalog.quick !== 'new' || p.isNew) &&
  // bestSellerRank includes synthetic homepage fills; only salesRank records actual purchases.
  (catalog.quick !== 'best' || (typeof p.salesRank === 'number' && p.salesRank > 0)) &&
  (catalog.quick !== 'sale' || listingDiscount(p)) &&
  (!catalog.maxPrice || listingPrices(p).price <= catalog.maxPrice) &&
  (!catalog.inStock || stockLimit(p)>0) && (!catalog.outOfStock || stockLimit(p)===0)
));
export const matchingProducts = computed(()=>matchingWithoutBrand.value.filter(p=>!catalog.brand||p.brand===catalog.brand));
export const availableBrands = computed(()=>[...new Set([
  ...matchingWithoutBrand.value.filter(p=>matchesCategory(p,catalog.category)).map(p=>p.brand).filter(Boolean),
  ...(catalog.brand?[catalog.brand]:[]),
])].sort((a,b)=>a.localeCompare(b,'vi')));
export function matchesCategory(p: Product, id: string) {
  return id === 'all' || (id === 'sale' ? listingDiscount(p) : p.category === id);
}
export const filtered = computed(() => {
  const list = matchingProducts.value.filter(p=>matchesCategory(p, catalog.category));
  switch (catalog.sort) {
    case 'discount-desc': return list.sort((a,b)=>listingDiscountPercent(b)-listingDiscountPercent(a)||listingPrices(a).price-listingPrices(b).price);
    case 'price-asc': return list.sort((a,b)=>listingPrices(a).price-listingPrices(b).price);
    case 'price-desc': return list.sort((a,b)=>listingPrices(b).price-listingPrices(a).price);
    case 'new': return list.sort(newestFirst);
    // Default: relevance while searching, otherwise what sells best, then what is newest.
    // Sold-out products sink to the end of the default order so the first screen is always buyable.
    default: return catalog.query.trim() ? list : list.sort((a,b)=>Number(stockLimit(b)>0)-Number(stockLimit(a)>0)||popularFirst(a,b));
  }
});
export const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE)));
export const pageItems = computed(() => filtered.value.slice((catalog.page - 1) * PAGE_SIZE, catalog.page * PAGE_SIZE));

export function resetCatalog() {
  Object.assign(catalog, DEFAULT_FILTERS);
}

// Keep a short-lived catalog snapshot across routes; never duplicate in-flight reads.
const productGate=createRequestGate(async()=>{
  const rows=await catalogService.list();
  if(!Array.isArray(rows))throw new Error('Invalid product catalog');
  return rows;
},5_000);
const categoryGate=createRequestGate(async()=>{
  const rows=await request<Category[]>('/categories');
  if(!Array.isArray(rows))throw new Error('Invalid category catalog');
  return rows;
},60_000);
const comboGate=createRequestGate(()=>request<ComboDefinition[]>('/combos'),5_000);
const partnerStoreGate=createRequestGate(async()=>{
  const rows=await request<PartnerStorePublic[]>('/partner-stores','GET',undefined,AbortSignal.timeout(8000));
  if(!Array.isArray(rows)||rows.some(row=>!row||typeof row.id!=='string'||typeof row.name!=='string'||
    typeof row.isOpenNow!=='boolean'||!Array.isArray(row.previewProducts)))throw new Error('Invalid partner store catalog');
  return rows;
},5_000);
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
  if(!remote)return Promise.resolve();
  if(categoryTask)return categoryTask;
  if(categoryGate.fresh()&&!categoriesError.value)return Promise.resolve();
  categoriesLoading.value=true;
  categoriesError.value=null;
  categoryTask=categoryGate.get().then(data=>{
    categories.splice(0,categories.length,...data);
  }).catch(e=>{
    categoriesError.value=e instanceof Error?e.message:String(e);
  }).finally(()=>{
    categoriesLoading.value=false;
    categoryTask=undefined;
  });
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
    partnerStores.splice(0,partnerStores.length,...data);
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
  categoriesLoading,
  categoriesError,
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
