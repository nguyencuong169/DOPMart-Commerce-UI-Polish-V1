import { validCatalogSnapshot, validCategorySnapshot, validPartnerSnapshot, validComboSnapshot } from '../utils/catalogSnapshot';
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
import { browseOfferPrices, smallestHomeUnit, browseSaleUnit, catalogSearchOffer } from '../utils/homeSaleUnit';

export const products = reactive<Product[]>([]);
export const combos = reactive<ComboDefinition[]>([]);
export const comboComposition = computed(()=>resolveComboComposition(products,combos));
export const comboComponents = computed(()=>new Map([...comboComposition.value].map(([id,lines])=>[id,lines.map(line=>line.product)])));
export const comboCardArtwork = computed(() => new Map([...comboComposition.value].map(([id, lines]) => [id, comboCardPackshots(lines)])));
export const categories = reactive<Category[]>([]);
export const categoriesLoading = ref(false);
export const hasCategorySnapshot = ref(false);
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
// V1 catalogue owns this connection status while mounted. Other views keep
// their own availability policies; the global search reads it only on /products.
export const catalogOffline=ref(false);
export const catalogBrowsePurchaseReason=computed(()=>catalogOffline.value?'Mất kết nối mạng':
  error.value?'Chưa cập nhật được sản phẩm':loading.value?'Đang cập nhật sản phẩm':
  catalog.store&&partnerStoresError.value?'Chưa cập nhật được gian hàng':
  catalog.store&&partnerStoresLoading.value?'Đang cập nhật gian hàng':'');


export const catalog = reactive({...DEFAULT_FILTERS});
// The selected stall has two independent public observations: its identity in
// the full store list and its summary on the product rows. Previews are NOT a
// complete SKU list. Never infer an open stall from just one open observation.
export const catalogSelectedStoreState=computed(()=>{
  const id=catalog.store;
  if(!id)return {reason:'',label:'',conflict:''};
  const store=partnerStores.find(row=>row.id===id);
  const summaries=products.filter(p=>p.partnerStoreId===id).map(p=>p.partnerStore);
  const canOpen=(row:Product['partnerStore'])=>!!row&&row.id===id&&row.isOpenNow===true&&
    (!row.status||row.status==='ACTIVE')&&(!row.availability||row.availability==='open');
  const states=[...new Set(summaries.map(row=>!row||row.id!==id?'unknown':canOpen(row)?'open':'closed'))].sort();
  const published=!!store&&canOpen(store);
  const mismatch=hasPartnerStoresSnapshot.value&&hasCatalogSnapshot.value&&
    ((!store&&summaries.length>0)||states.some(state=>state!==(published?'open':'closed')));
  const conflict=mismatch?JSON.stringify([id,store?published?'open':'closed':'missing',states]):'';
  if(partnerStoresError.value||error.value||catalogOffline.value)return {reason:'Chưa xác nhận được gian hàng',label:'Chưa xác nhận',conflict};
  if(partnerStoresLoading.value||loading.value||!hasPartnerStoresSnapshot.value||!hasCatalogSnapshot.value)
    return {reason:'Đang cập nhật gian hàng',label:'Đang cập nhật',conflict};
  if(closedCartSellers.has(id))return {reason:'Gian hàng chưa nhận đơn',label:closedCartSellers.get(id)!.label,conflict};
  if(conflict)return {reason:'Gian hàng chưa nhận đơn — đang đối chiếu',label:'Đang đối chiếu trạng thái',conflict};
  if(!store)return {reason:'Gian hàng không còn hiển thị',label:'Chưa xác nhận',conflict};
  return published?{reason:'',label:'Đang nhận đơn',conflict}:
    {reason:'Gian hàng chưa nhận đơn',label:store.availability==='outside_hours'?'Ngoài giờ mở bán':'Đang tạm nghỉ',conflict};
});
function sellerIdentity(product:Product):string|null {
  return product.partnerStoreId || product.partnerStore?.id || null;
}
function hasSellerIdentity(product:Product) {
  return product.partnerStoreId!==undefined || product.partnerStore!==undefined;
}
function sellerIdentityConflict(publicRow:Product,cartRow:Product):boolean {
  return hasSellerIdentity(cartRow) && (sellerIdentity(publicRow)!==sellerIdentity(cartRow) ||
    (!!cartRow.partnerStoreId && !!cartRow.partnerStore && cartRow.partnerStoreId!==cartRow.partnerStore.id));
}
// A newer authenticated observation can disprove public availability, but
// cannot independently reopen a booth or publish a private SKU.
export function catalogObservedSellerClosed(product:Product|undefined) {
  const id=product&&sellerIdentity(product);
  return id?closedCartSellers.get(id)?.label:undefined;
}
export function catalogStorePurchaseReason(product:Product|undefined, selectedStore=true):string {
  if(!product)return '';
  const latest=newerCartObservations.get(product.id)?.product;
  if(latest&&sellerIdentityConflict(product,latest))return 'Thông tin gian hàng vừa thay đổi';
  if(catalogObservedSellerClosed(product))return 'Gian hàng chưa nhận đơn';
  if(selectedStore&&catalog.store&&product.partnerStoreId===catalog.store)return catalogSelectedStoreState.value.reason;
  return product.partnerStore?.isOpenNow===false?'Gian hàng chưa nhận đơn':'';
}

// Keep price facets and ordering consistent with the unit the V1 card presents.
export function listingPrices(product: Product) {
  return typeof __STOREFRONT_DESIGN__ !== 'undefined' && __STOREFRONT_DESIGN__ === 'v1'
    ? browseOfferPrices(product) : product;
}
function listingStock(product:Product) {
  if((typeof __STOREFRONT_DESIGN__==='undefined'||__STOREFRONT_DESIGN__==='v1')&&catalogObservedSellerClosed(product))return 0;
  const unit = typeof __STOREFRONT_DESIGN__ !== 'undefined' && __STOREFRONT_DESIGN__ === 'v1'
    ? smallestHomeUnit(product)??browseSaleUnit(product) : undefined;
  return stockLimit(product,unit?.multiplier??1);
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
  typeof __STOREFRONT_DESIGN__ !== 'undefined' && __STOREFRONT_DESIGN__ === 'v3' ? stageSellerSearchText : undefined,
  typeof __STOREFRONT_DESIGN__ !== 'undefined' && __STOREFRONT_DESIGN__ === 'v1' ? catalogSearchOffer : undefined));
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
  (!catalog.inStock || listingStock(p)>0) && (!catalog.outOfStock || listingStock(p)===0)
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
    default: return catalog.query.trim() ? list : list.sort((a,b)=>Number(listingStock(b)>0)-Number(listingStock(a)>0)||popularFirst(a,b));
  }
});
export const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE)));
export const pageItems = computed(() => filtered.value.slice((catalog.page - 1) * PAGE_SIZE, catalog.page * PAGE_SIZE));

export function resetCatalog() {
  Object.assign(catalog, DEFAULT_FILTERS);
}

// Home now polls. Preserve reactive row identity for unchanged authoritative
// snapshots so all shelves, photos and visible-row observers do not re-render
// every time a GET returns the same JSON. Changed or reordered rows still replace.
function refreshSnapshot<T>(target: T[], data: T[]) {
  if (target.length === data.length && target.every((row, index) => JSON.stringify(row) === JSON.stringify(data[index]))) return;
  target.splice(0,target.length,...data);
}

// Order the two independent public-catalog and authenticated-cart reads by
// request start, not completion. Cart responses own their own line snapshots;
// only a later read may reconcile the shared catalog's purchase fields.
let observationClock=0, latestCatalogObservation=0;
const newerCartObservations=reactive(new Map<string,{version:number;product:Product & {active:boolean}}>());
const closedCartSellers=reactive(new Map<string,{version:number;label:string}>());
export const catalogCartObservationConflict=computed(()=>{
  const conflicts=new Set<string>();
  for(const p of products){
    const fresh=newerCartObservations.get(p.id)?.product;
    if(fresh&&sellerIdentityConflict(p,fresh))conflicts.add('sku:'+p.id);
    const id=sellerIdentity(p);
    if(id&&closedCartSellers.has(id)&&p.partnerStore?.isOpenNow!==false)conflicts.add('seller:'+id);
  }
  return [...conflicts].sort().join('|');
});
export const beginCatalogObservation=()=>++observationClock;
// Home watches only newly observed combo terms; a stale definition must be
// checked once using the existing coalesced refresh, not by replaying cart writes.
export const homeComboCartRevision=ref(0);
function withCartPurchaseFields(catalogProduct:Product, fresh:Product):Product {
  // Do not splice a newly moved SKU's offer into the old seller's card.
  if(sellerIdentityConflict(catalogProduct,fresh))return catalogProduct;
  const units=fresh.units??catalogProduct.units;
  const combo=catalogProduct.category==='combo';
  // Cart product.price is the selected pack's price, NOT the catalog base
  // price. Only a legacy SKU without units or a managed combo has one price.
  const singlePrice=combo || !units?.length;
  const publicUnit=fresh.units?.find(u=>u.isDefault)??fresh.units?.find(u=>u.multiplier===1);
  return {...catalogProduct,name:fresh.name,units,
    ...(publicUnit&&!combo?{unit:publicUnit.name,price:publicUnit.price,oldPrice:publicUnit.oldPrice??null}:{}),
    variants:fresh.variants??catalogProduct.variants,inventory:fresh.inventory??catalogProduct.inventory,
    ...(singlePrice?{price:fresh.price,oldPrice:fresh.oldPrice??null}:{}),
    ...(combo&&fresh.comboItems!==undefined?{comboItems:fresh.comboItems}:{}),
    ...(combo&&fresh.comboPurchase!==undefined?{comboPurchase:fresh.comboPurchase}:{})};
}
function comboTermsChanged(before:Product, after:Product) {
  return before.price!==after.price || before.oldPrice!==after.oldPrice ||
    JSON.stringify(before.comboItems)!==JSON.stringify(after.comboItems) || before.comboPurchase?.signature!==after.comboPurchase?.signature;
}
export function observeCartProduct(version:number, fresh:Product & {active:boolean}) {
  if(version<=latestCatalogObservation || (newerCartObservations.get(fresh.id)?.version??0)>version ||
    (fresh.active!==true && fresh.active!==false))return;
  newerCartObservations.set(fresh.id,{version,product:fresh});
  const seller=sellerIdentity(fresh),summary=fresh.partnerStore;
  if(seller&&summary?.id===seller&&summary.isOpenNow===false&&version>=(closedCartSellers.get(seller)?.version??0)){
    closedCartSellers.set(seller,{version,label:summary.availability==='outside_hours'?'Ngoài giờ mở bán':'Quầy tạm nghỉ'});
  }
  const index=products.findIndex(p=>p.id===fresh.id);
  if(index<0)return; // a private cart must never add a SKU to a public catalog
  if(fresh.active===false)products.splice(index,1);
  else {
    const before=products[index]!;
    const after=withCartPurchaseFields(before,fresh);
    products.splice(index,1,after);
    if (before.category==='combo' && comboTermsChanged(before,after)) homeComboCartRevision.value++;
  }
}
function applyProductObservation(version:number, data:Product[]) {
  latestCatalogObservation=version;
  const reconciled=data.flatMap(row=>{
    const newer=newerCartObservations.get(row.id);
    if(!newer || newer.version<=version)return [row];
    return newer.product.active===false ? [] : [withCartPurchaseFields(row,newer.product)];
  });
  for(const [id,entry] of newerCartObservations)if(entry.version<=version)newerCartObservations.delete(id);
  for(const [id,entry] of closedCartSellers)if(entry.version<=version)closedCartSellers.delete(id);
  refreshSnapshot(products,reconciled);
}

// Keep a short-lived catalog snapshot across routes; never duplicate in-flight reads.
const productGate=createRequestGate(async()=>{
  const rows=await catalogService.list();
  if(!Array.isArray(rows) || (typeof __STOREFRONT_DESIGN__==='undefined' || __STOREFRONT_DESIGN__==='v1') && !validCatalogSnapshot(rows))throw new Error('Invalid product catalog');
  return rows;
},5_000);
const categoryGate=createRequestGate(async()=>{
  const rows=await request<Category[]>('/categories');
  if(!Array.isArray(rows) || (typeof __STOREFRONT_DESIGN__==='undefined' || __STOREFRONT_DESIGN__==='v1') && !validCategorySnapshot(rows))throw new Error('Invalid category catalog');
  return rows;
},60_000);
const comboGate=createRequestGate(async()=>{
  const rows=await request<ComboDefinition[]>('/combos');
  const strict=typeof __STOREFRONT_DESIGN__==='undefined' || __STOREFRONT_DESIGN__==='v1';
  if(!Array.isArray(rows) || (strict && !validComboSnapshot(rows)) || (!strict && rows.some(row=>!row || typeof row.id!=='string' || typeof row.name!=='string' ||
    (row.items!==undefined && (!Array.isArray(row.items) || row.items.some(item=>!item || typeof item.productId!=='string' || !Number.isSafeInteger(item.qty) || item.qty<=0))) ||
    (row.itemsResolved!==undefined && (!Array.isArray(row.itemsResolved) || row.itemsResolved.some(item=>!item || typeof item.productId!=='string'))))))
    throw new Error('Invalid combo catalog');
  return rows;
},5_000);
export const combosError = ref<string|null>(null);
export const combosLoading=ref(false);
export const hasComboSnapshot=ref(false);
// Home is the only consumer of this stricter presentation guard. An explicit
// catalog combo composition is cross-checked against the artwork source.
export function homeComboPurchaseReason(product:Product|undefined):string {
  if(product?.category!=='combo')return '';
  if(combosError.value)return 'Chưa cập nhật được thành phần combo';
  if(combosLoading.value || !hasComboSnapshot.value)return 'Đang cập nhật thành phần combo';
  const definitions=combos.filter(row=>row.id===product.id || 'combo:'+row.id===product.id);
  const definition=definitions.length===1?definitions[0]:undefined;
  if(product.id.startsWith('combo:') && (!definition || definition.isActive===false ||
    (definition.status!==undefined && definition.status!=='active')))return 'Chưa xác nhận thành phần combo';
  if(product.comboPurchase && definition && definition.offerSignature!==product.comboPurchase.signature)return 'Thành phần combo vừa thay đổi';
  if(definition && (!Number.isSafeInteger(definition.comboPrice) || definition.comboPrice<=0 || definition.comboPrice!==product.price))return 'Giá combo vừa thay đổi';
  const composition=comboComposition.value.get(product.id);
  if(!composition?.length)return 'Chưa xác nhận thành phần combo';
  if(product.comboItems?.length){
    const expected=new Map(product.comboItems.map(item=>[item.productId,item.qty]));
    if(expected.size!==product.comboItems.length || expected.size!==composition.length ||
      composition.some(item=>expected.get(item.product.id)!==item.quantity))return 'Thành phần combo vừa thay đổi';
  }
  return '';
}
const partnerStoreGate=createRequestGate(async()=>{
  const rows=await request<PartnerStorePublic[]>('/partner-stores','GET',undefined,AbortSignal.timeout(8000));
  if(!Array.isArray(rows)||rows.some(row=>!row||typeof row.id!=='string'||typeof row.name!=='string'||
    typeof row.isOpenNow!=='boolean'||!Array.isArray(row.previewProducts)) || (typeof __STOREFRONT_DESIGN__==='undefined' || __STOREFRONT_DESIGN__==='v1') && !validPartnerSnapshot(rows))throw new Error('Invalid partner store catalog');
  return rows;
},5_000);
let productTask:Promise<void>|undefined, categoryTask:Promise<void>|undefined, comboTask:Promise<void>|undefined, partnerStoreTask:Promise<void>|undefined;
export function loadProducts():Promise<void> { return loadProductSnapshot(false); }
export function refreshProducts():Promise<void> { return loadProductSnapshot(true); }
function loadProductSnapshot(force: boolean):Promise<void> {
  if(productTask)return productTask;
  if(!force&&productGate.fresh()&&!error.value)return Promise.resolve();
  const needsRefresh=force||!!error.value;
  loading.value=true;error.value=null;
  const version=beginCatalogObservation();
  productTask=productGate.get(needsRefresh).then(data=>{
    if(typeof __STOREFRONT_DESIGN__==='undefined' || __STOREFRONT_DESIGN__==='v1')applyProductObservation(version,data);
    else refreshSnapshot(products,data);
    hasCatalogSnapshot.value=true;
  }).catch(e=>{error.value=e instanceof Error?e.message:String(e);}).finally(()=>{loading.value=false;productTask=undefined;});
  return productTask;
}
export function loadCategories(force = false):Promise<void> {
  if(!remote)return Promise.resolve();
  if(categoryTask)return categoryTask;
  if(!force&&categoryGate.fresh()&&!categoriesError.value)return Promise.resolve();
  const needsRefresh=force||!!categoriesError.value;
  categoriesLoading.value=true;
  categoriesError.value=null;
  categoryTask=categoryGate.get(needsRefresh).then(data=>{
    refreshSnapshot(categories,data);
    hasCategorySnapshot.value = true;
  }).catch(e=>{
    categoriesError.value=e instanceof Error?e.message:String(e);
  }).finally(()=>{
    categoriesLoading.value=false;
    categoryTask=undefined;
  });
  return categoryTask;
}
export function loadCombos(force = false):Promise<void> {
  if(!remote||(!force&&comboGate.fresh()&&!combosError.value))return Promise.resolve();
  if(comboTask)return comboTask;
  combosLoading.value=true;
  comboTask=comboGate.get(force||!!combosError.value).then(data=>{refreshSnapshot(combos,data);hasComboSnapshot.value=true;combosError.value=null;}).catch(e=>{combosError.value=e instanceof Error?e.message:String(e);}).finally(()=>{combosLoading.value=false;comboTask=undefined;});
  return comboTask;
}
export function loadPartnerStores(force = false):Promise<void> {
  if(!remote)return Promise.resolve();
  if(partnerStoreTask)return partnerStoreTask;
  if(!force && partnerStoreGate.fresh() && !partnerStoresError.value)return Promise.resolve();
  const needsRefresh=force||!!partnerStoresError.value;
  partnerStoresLoading.value=true;
  partnerStoresError.value=null;
  partnerStoreTask=partnerStoreGate.get(needsRefresh).then(data=>{
    refreshSnapshot(partnerStores,data);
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
  combosError,
  loadCategories,
  loadCombos,
  loadPartnerStores,
  resetCatalog,
}));
