<script setup lang="ts">
import DopResponsiveFormSheet from "../components/common/DopResponsiveFormSheet.vue";
import { useVisibleRefresh } from '../composables/useVisibleRefresh';
import BreadcrumbTrail from "../components/common/BreadcrumbTrail.vue";
import { computed, watch, ref, nextTick, onMounted, onBeforeUnmount, defineAsyncComponent, provide } from "vue";
import { SlidersHorizontal, X, Check, ChevronDown, ArrowDownUp, RotateCcw, LayoutGrid, List } from "@lucide/vue";
import {
  catalog,
  filtered as storeFiltered,
  matchingProducts, availableBrands,
  searchHits, matchesCategory,
  loading, error, loadProducts, refreshProducts, loadCombos, hasCatalogSnapshot, refreshing, initialLoading, catalogOffline, catalogBrowsePurchaseReason, catalogSelectedStoreState, catalogCartObservationConflict,
  categories,
  products,
  loadCategories, categoriesLoading, categoriesError, comboComposition,
  partnerStores, loadPartnerStores, partnerStoresError, partnerStoresLoading, homeComboCartRevision, homeComboPurchaseReason, combosError, combosLoading,
} from "../stores/catalog";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { Clock3, Store as StoreIcon, UserRound, Phone } from "@lucide/vue";
import type { CatalogSource } from "../utils/v1SellerDisplay";
import EmptyState from "../components/common/EmptyState.vue";
import DopAsyncButton from "../components/common/DopAsyncButton.vue";
import ProductGrid from "../components/ProductGrid.vue";
import SmartComboCard from "../components/combo/SmartComboCard.vue";
import DopSelect from "../components/common/DopSelect.vue";
import { inertOutside, trapTab } from "../utils/modalFocus";
import { describeEmptyCatalog, type CatalogEmptyAction } from "../utils/catalogEmpty";
import { stockLimit } from "../utils/guestCart";
import { formatMoney } from "../utils/formatMoney";
import { buildSearchCardTitles } from "../utils/searchCardTitle";
import { DEFAULT_FILTERS, PAGE_SIZE, clampPage, pageWindow, catalogPriceOptions, readCatalogQuery, writeCatalogQuery, type CatalogFilters } from "../utils/catalogNavigation";

import { actions, personalCartStatus, queueCartRefresh, retryPersonalCart } from "../runtime/storefront";
import { connected, busy as customerBusy } from "../services/customer";
import { shoppingForGroup, shoppingGroupCode, groupFresh, homeGroupCatalogConflicts, homeGroupPurchaseBasket, refreshGroup } from "../stores/groupShopping";
// Discounted products are reached through the "Đang giảm giá" filter and the /deals page, not as a category.
const catList = computed(() => categories.filter(c => c.id !== 'sale'));
const route=useRoute(),router=useRouter();
const v2 = __STOREFRONT_DESIGN__ !== 'v1';
const v3 = __STOREFRONT_DESIGN__ === 'v3';
if(!v2){
  // Entering after a reconnect elsewhere must not inherit the old route's
  // offline flag before readRoute resolves the requested page.
  catalogOffline.value=typeof navigator!=='undefined'&&!navigator.onLine;
  provide('catalog-browse-purchase-reason',catalogBrowsePurchaseReason);
}
const StageSellerFilter = __STOREFRONT_DESIGN__ === 'v3'
  ? defineAsyncComponent(() => import('../design-v3/StageSellerFilter.vue'))
  : null;
const sellerDiscovery = !v2 || v3;
// The V2 artboard reserves skeletons for a genuinely slow first load.
const showV2CatalogSkeleton = ref(false);
if (v2) {
  watch(initialLoading, (pending, _previous, onCleanup) => {
    showV2CatalogSkeleton.value = false;
    if (!pending) return;
    const timer = window.setTimeout(() => {
      showV2CatalogSkeleton.value = initialLoading.value;
    }, 1_000);
    onCleanup(() => window.clearTimeout(timer));
  }, { immediate: true, flush: 'sync' });
}
const ComboStage = v2 ? defineAsyncComponent(() => import('@storefront-combo-stage.vue')) : null;
const isComboView=computed(()=>catalog.category==='combo');
const v2Combo=computed(()=>v2 && isComboView.value);
// Combo labels come from the current catalog categories of their resolved
// components. A marketing name never implies what a bundle contains.
const comboFacets=computed(()=>{
  if(!v2Combo.value) return [];
  const componentCategories=new Set(
    products.filter(item=>item.category==='combo').flatMap(item=>
      (comboComposition.value.get(item.id)??[]).map(({product})=>product.category),
    ),
  );
  return catList.value.filter(category=>componentCategories.has(category.id));
});
const requestedComboFacet=computed(()=>v2Combo.value && typeof route.query.comboWith==='string' ? route.query.comboWith : '');
const comboFacet=computed(()=>comboFacets.value.some(category=>category.id===requestedComboFacet.value)
  ? requestedComboFacet.value
  : '');
// Browse shelves stay single-product. A search must show every matching result.
const v3GroupedSearch=computed(()=>v3 && !isComboView.value && !!catalog.query.trim());
const hiddenCombos=computed(()=>v3 && !v3GroupedSearch.value && !isComboView.value
  ? storeFiltered.value.filter(item=>item.category==='combo').length : 0);
const filtered=computed(()=>hiddenCombos.value
  ? storeFiltered.value.filter(item=>item.category!=='combo')
  : comboFacet.value
  ? storeFiltered.value.filter(item=>comboComposition.value.get(item.id)?.some(({product})=>product.category===comboFacet.value))
  : storeFiltered.value);
const totalPages=computed(()=>Math.max(1,Math.ceil(filtered.value.length/PAGE_SIZE)));
// A cached snapshot may contain fewer pages than the URL requested. Show a
// truthful cached page without discarding the URL intent before a fresh read.
const displayPage=computed(()=>v2?catalog.page:clampPage(catalog.page,totalPages.value));
const pageItems=computed(()=>filtered.value.slice((displayPage.value-1)*PAGE_SIZE,displayPage.value*PAGE_SIZE));
// One recovery action for the visible catalogue, including successful but incompatible snapshots.
const comboRecoveryReason=computed<string>((previous)=>{
  if(v2||!pageItems.value.some(p=>p.category==='combo'))return '';
  if(loading.value||combosLoading.value)return previous??'';
  return pageItems.value.map(homeComboPurchaseReason).find(Boolean)??'';
});
const comboRecoveryLabel=computed(()=>combosError.value?'Thử lại combo':'Kiểm tra lại combo');

const v1MixedPage=computed(()=>!v2 && !isComboView.value &&
  pageItems.value.some(item=>item.category==='combo') &&
  pageItems.value.some(item=>item.category!=='combo'));
const v1OnlyCombos=computed(()=>!v2 && pageItems.value.length>0 && pageItems.value.every(item=>item.category==='combo'));
const searchComboCount=computed(()=>v3GroupedSearch.value ? filtered.value.filter(item=>item.category==='combo').length : 0);
const searchSections=computed(()=>[
  { id:'singles', label:'Sản phẩm lẻ', items:pageItems.value.filter(item=>item.category!=='combo') },
  { id:'combos', label:'Combo phù hợp', items:pageItems.value.filter(item=>item.category==='combo') },
].filter(section=>section.items.length));
const resultNoun=computed(()=>v2Combo.value || (searchComboCount.value>0 && searchComboCount.value===filtered.value.length)
  ? 'combo' : searchComboCount.value ? 'kết quả' : 'sản phẩm');
function catalogUrl(filters:CatalogFilters,facet=requestedComboFacet.value){
  return {...writeCatalogQuery(filters),...(v2 && filters.category==='combo' && facet ? {comboWith:facet} : {})};
}
const shelfModes = ['grid', 'list'] as const;
const mode = ref<(typeof shelfModes)[number]>('grid');
if (v2) {
  try { if (sessionStorage.getItem('dop_v2_catalog_view') === 'list') mode.value = 'list'; } catch { /* storage is optional */ }
}
function selectMode(view:(typeof shelfModes)[number]) {
  mode.value = view;
  try { sessionStorage.setItem('dop_v2_catalog_view',view); } catch { /* storage is optional */ }
}
const mobileFiltersOpen=ref(false);
const filterToggle=ref<HTMLButtonElement|null>(null);
async function closeFilters(restoreFocus=true){
  if(!mobileFiltersOpen.value)return;
  mobileFiltersOpen.value=false;
  await nextTick();
  if(restoreFocus&&v2)filterToggle.value?.focus({preventScroll:true});
}
// Below 768px the filters open as a bottom sheet: a modal dialog that owns focus,
// hides the page behind it from Tab and screen readers, and closes on Escape.
const sheetPanel=ref<HTMLElement|null>(null);
const sheetClose=ref<HTMLButtonElement|null>(null);
const sheetDone=ref<HTMLButtonElement|null>(null);
const isSheetViewport=ref(v2 && typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches);
const v2Mobile = computed(() => v2 && isSheetViewport.value);
// Re-enter the new shelf normally when its whole stage changes.
watch(v2Combo, () => { if (v3 || v2Mobile.value) void closeFilters(); });
const sheetActive=computed(()=>mobileFiltersOpen.value&&(!v2||isSheetViewport.value));
let sheetQuery:MediaQueryList|undefined;
let releaseSheet:(()=>void)|undefined;
const syncSheetViewport=()=>{isSheetViewport.value=!!sheetQuery?.matches;};
function onSheetKeydown(event:KeyboardEvent){
  if(event.key==='Escape'){event.preventDefault();void closeFilters();return;}
  if(sheetPanel.value)trapTab(event,sheetPanel.value);
}
function leaveSheet(){
  document.removeEventListener('keydown',onSheetKeydown);
  releaseSheet?.();
  releaseSheet=undefined;
}
watch(sheetActive,async(active)=>{
  if(!v2)return; // V1 uses the common native top layer.
  leaveSheet();
  if(!active)return;
  await nextTick();
  const panel=sheetPanel.value;
  if(!panel||!sheetActive.value)return;
  releaseSheet=inertOutside(panel,element=>element.classList.contains('catalog-sheet-backdrop'));
  document.addEventListener('keydown',onSheetKeydown);
  sheetClose.value?.focus({preventScroll:true});
});
onMounted(()=>{
  sheetQuery=window.matchMedia('(max-width: 767px)');
  syncSheetViewport();
  sheetQuery.addEventListener('change',syncSheetViewport);
});
onBeforeUnmount(()=>{sheetQuery?.removeEventListener('change',syncSheetViewport);leaveSheet();});
const popupAbove=ref(false);
const popupMaxHeight=ref(0);
const desktopFilterOpen=computed(()=>v3&&mobileFiltersOpen.value&&!isSheetViewport.value);
function placeFilterPopup(){
  const anchor=filterToggle.value?.getBoundingClientRect();
  if(!anchor)return;
  const header=document.querySelector('.site-header')?.getBoundingClientRect().bottom??0;
  const groupSignal=document.querySelector('.group-browse-wrap[data-shopping-group]')?.getBoundingClientRect().bottom??0;
  const topBoundary=Math.max(header,groupSignal);
  const railBottom=categoryRail.value?.getBoundingClientRect().bottom??topBoundary;
  if(anchor.bottom<=Math.max(topBoundary,railBottom)||anchor.top>=window.innerHeight){
    void closeFilters(false);
    return;
  }
  const above=Math.max(0,anchor.top-topBoundary-20);
  const below=Math.max(0,window.innerHeight-anchor.bottom-20);
  popupAbove.value=below<426&&above>below;
  popupMaxHeight.value=Math.floor(popupAbove.value?above:below);
}
watch(desktopFilterOpen,async(open,_old,onCleanup)=>{
  if(!open)return;
  function outside(event:PointerEvent){
    if(!(event.target instanceof Node))return;
    if(!sheetPanel.value?.contains(event.target)&&!filterToggle.value?.contains(event.target))void closeFilters(false);
  }
  document.addEventListener('pointerdown',outside);
  window.addEventListener('resize',placeFilterPopup);
  window.addEventListener('scroll',placeFilterPopup,{passive:true});
  onCleanup(()=>{
    document.removeEventListener('pointerdown',outside);
    window.removeEventListener('resize',placeFilterPopup);
    window.removeEventListener('scroll',placeFilterPopup);
  });
  placeFilterPopup();
  await nextTick();
  if(desktopFilterOpen.value)sheetClose.value?.focus({preventScroll:true});
});
const extraFilterCount = computed(() => Number(!!catalog.brand) + Number(!!catalog.maxPrice)
  + Number(catalog.inStock || catalog.outOfStock));
const v3FilterCount = computed(() => extraFilterCount.value
  + Number(catalog.quick !== 'all') + Number(!!comboFacet.value)
  + Number(sellerDiscovery && (catalog.source !== 'all' || !!catalog.store)));
const activeFilterCount = computed(() => v3FilterCount.value + Number(v2 && !v3 && catalog.sort !== 'popular'));
const v2DisclosureCount = computed(() => v2Mobile.value ? activeFilterCount.value :
  extraFilterCount.value + (v2Combo.value
    ? Number(catalog.sort !== 'popular') + Number(catalog.quick !== 'all') : 0));
function onV2FilterEscape(event: KeyboardEvent) {
  if (!v2 || sheetActive.value || !mobileFiltersOpen.value || event.defaultPrevented) return;
  event.preventDefault();
  void closeFilters();
}
const brands=availableBrands;
const priceOptions=computed(()=>catalogPriceOptions(catalog.maxPrice));
const resultsHeading=ref<HTMLElement|null>(null);
// Same snapshot and purchase contract as HOME-01. The list owns one
// foreground refresh, including the selected stall, and one trailing read.
let alive=true, refreshQueued=false, refreshScheduled=false, groupReconcileQueued=false;
let refreshTask:Promise<unknown>|undefined;
const refreshBatchBusy=ref(false);
function trackRefresh(task:Promise<unknown>){
  refreshBatchBusy.value=true;
  refreshTask=task.finally(()=>{refreshTask=undefined;refreshBatchBusy.value=false;drainRefresh();});
}
function drainRefresh(){
  if(v2||!alive||document.hidden||catalogOffline.value||refreshTask||refreshScheduled||!refreshQueued)return;
  refreshScheduled=true;
  queueMicrotask(()=>{
    refreshScheduled=false;
    if(!alive||document.hidden||catalogOffline.value||refreshTask||!refreshQueued)return;
    refreshQueued=false;
    const group=groupReconcileQueued?shoppingGroupCode.value:'';
    groupReconcileQueued=false;
    trackRefresh(Promise.all([refreshProducts(),loadCategories(true),loadCombos(true),
      ...(catalog.store?[loadPartnerStores(true)]:[]),...(group?[refreshGroup(group)]:[])]));
  });
}
function refreshVisible(){
  if(v2||!alive||document.hidden)return;
  catalogOffline.value=!navigator.onLine;
  if(catalogOffline.value)return;
  if(personalCartStatus.value!=='loading')queueCartRefresh();
  refreshQueued=true;drainRefresh();
}
function markOffline(){catalogOffline.value=true;}
function retryCatalog(){
  if(!v2){refreshQueued=true;drainRefresh();}else void loadProducts();
}
function retryCombo(){
  if(v2){void loadCombos(true);return;}
  if(catalogOffline.value||refreshTask||refreshScheduled||loading.value||combosLoading.value)return;
  refreshQueued=true;drainRefresh();
}
const initialRead=Promise.all([loadCategories(),loadProducts(),loadCombos()]);
if(!v2){
  trackRefresh(initialRead);
  watch(homeComboCartRevision,()=>{refreshQueued=true;drainRefresh();});
  // One immediate reconciliation per incompatible observation. A persistent
  // conflict stays blocked until the regular foreground refresh or retry.
  const storeConflicts=new Set<string>();
  watch(()=>[[catalogSelectedStoreState.value.conflict,catalogCartObservationConflict.value].filter(Boolean).join(';'),loading.value,partnerStoresLoading.value,error.value,partnerStoresError.value] as const,
    ([conflict,busy,storeBusy,productError,storeError])=>{
      if(busy||storeBusy||productError||storeError)return;
      if(!conflict){storeConflicts.clear();return;}
      if(storeConflicts.has(conflict)||storeConflicts.size>=2)return;
      storeConflicts.add(conflict);refreshQueued=true;drainRefresh();
    },{immediate:true});
  watch(homeGroupCatalogConflicts,conflict=>{if(conflict){groupReconcileQueued=true;refreshQueued=true;drainRefresh();}},{immediate:true});
  useVisibleRefresh(refreshVisible, { intervalMs: 25_000 });
  onMounted(()=>{
    window.addEventListener('offline',markOffline);
    if(connected.value&&personalCartStatus.value!=='loading')queueCartRefresh();
  });
  onBeforeUnmount(()=>{
    alive=false;
    window.removeEventListener('offline',markOffline);
  });
}
let pendingFilters:CatalogFilters|undefined;
function readRoute(){
  if(route.name!=='catalog')return;
  const state=readCatalogQuery(route.query);
  if(!sellerDiscovery)state.source='all';
  Object.assign(catalog,state);
  if(state.category==='combo')void loadCombos();
  if(v2 ? hasCatalogSnapshot.value||(!loading.value&&!error.value) : hasCatalogSnapshot.value&&!loading.value&&!error.value&&!catalogOffline.value&&!pendingFilters){
    catalog.page=clampPage(state.page,totalPages.value);
    if(state.page!==catalog.page)void router.replace({name:'catalog',query:catalogUrl(catalog)});
  }
  if(route.query.category==='sale')void router.replace({name:'catalog',query:writeCatalogQuery({...state,page:catalog.page})});
}
watch(()=>route.fullPath,readRoute,{immediate:true});
watch(loading,(busy)=>{if(!busy)readRoute();});
// Cart reconciliation can remove a SKU without a catalogue GET. Reconcile a
// now-invalid page only after a successful read, never against a stale count.
if(!v2)watch(totalPages,()=>{if(!loading.value&&!error.value&&!catalogOffline.value)readRoute();});

watch(comboFacet,()=>{if(v2Combo.value)readRoute();});
watch(()=>catalog.category==='combo',()=>{ if(catalog.category==='combo') void loadCombos(); });
let navigationRevision=0;
async function navigate(patch:Partial<CatalogFilters>,pageChange=false,facet=requestedComboFacet.value){
  const next={...(pendingFilters??catalog),...patch,page:pageChange?clampPage(patch.page??1,totalPages.value):1};
  const revision=++navigationRevision;
  pendingFilters=next;
  try { await router.push({name:'catalog',query:catalogUrl(next,facet)}); }
  finally {if(revision===navigationRevision){pendingFilters=undefined;if(!v2)readRoute();}}
}
function changeFilter(patch:Partial<CatalogFilters>){void navigate(patch);}
// "Xóa bộ lọc" resets filters but preserves the search keyword and main category.
const FILTER_RESET:Partial<CatalogFilters>={sort:DEFAULT_FILTERS.sort,quick:DEFAULT_FILTERS.quick,brand:DEFAULT_FILTERS.brand,maxPrice:DEFAULT_FILTERS.maxPrice,inStock:false,outOfStock:false};
function clearFilters(){
  const reset=!v2 || v3 ? {...FILTER_RESET,sort:catalog.sort} : FILTER_RESET;
  void navigate(sellerDiscovery ? {...reset,source:'all',store:''} : reset,false,'');
}
// V1 and V3 show who runs the stall whenever the list is narrowed to one stall.
const showStoreBanner = __STOREFRONT_DESIGN__ !== 'v2';
const activeStore = computed(() => showStoreBanner ? partnerStores.find(store => store.id === catalog.store) : undefined);
watch(() => catalog.store, store => { if (store && showStoreBanner) void loadPartnerStores(); }, { immediate: true });
function storeStatus(store: NonNullable<typeof activeStore.value>) {
  if(!v2)return catalogSelectedStoreState.value.label;
  if (store.isOpenNow) return 'Đang nhận đơn';
  return store.availability === 'outside_hours' ? 'Ngoài giờ mở bán' : 'Đang tạm nghỉ';
}
const selectedPartnerName = computed(() => products.find(product => product.partnerStoreId === catalog.store)?.partnerStore?.name || '');
const sellerOptions = computed(() => [
  { value: 'all', label: 'Tất cả' },
  { value: 'dop', label: 'DOP Mart' },
  { value: 'partner', label: 'Gian hàng liên kết' },
  ...(catalog.store ? [{ value: 'store', label: selectedPartnerName.value || 'Quầy đang xem' }] : []),
]);
function chooseSource(value: string | number) {
  if(value==='all' || value==='dop' || value==='partner') changeFilter({source:value as CatalogSource,store:''});
}
function runEmptyAction(action:CatalogEmptyAction){
  if(action==='clear-query')void navigate({query:''});
  else if(action==='clear-filters')clearFilters();
  else void navigate({category:'all'});
}
async function resetSheetFilters(){clearFilters();await nextTick();sheetDone.value?.focus({preventScroll:true});}
async function goToPage(page:number){
  if(page===displayPage.value&&page===catalog.page)return;
  await navigate({page},true);
  await nextTick();
  resultsHeading.value?.focus({preventScroll:true});
  resultsHeading.value?.scrollIntoView({block:'start',behavior:'instant'});
}
const currentCategory = computed(() => categories.find(item => item.id === catalog.category && item.id !== 'all')?.name
  ?? (isComboView.value ? 'Combo' : ''));
const quick = [
  { id: "all", name: "Tất cả" },
  { id: "new", name: "Hàng mới về" },
  { id: "sale", name: "Đang giảm giá" },
  { id: "featured", name: "Nổi bật" },
  { id: "best", name: "Bán chạy" },
];
const sortSelectOptions = computed(() => [
  { value: "popular", label: catalog.query.trim() ? "Phù hợp nhất" : "Gợi ý của DOP" },
  { value: "new", label: "Hàng mới về" },
  { value: "price-asc", label: "Giá thấp đến cao" },
  { value: "price-desc", label: "Giá cao đến thấp" },
  { value: "discount-desc", label: "Ưu đãi cao nhất" },
]);
const quickSelectOptions = quick.map((q) => ({ value: q.id, label: q.name }));
const categorySelectOptions = computed(() => [
  { value: 'all', label: 'Tất cả danh mục' },
  ...catList.value.map(item => ({ value: item.id, label: item.name })),
]);
const comboFacetSelectOptions = computed(() => [
  { value: '', label: 'Mọi thành phần' },
  ...comboFacets.value.map(item => ({ value: item.id, label: item.name })),
]);
const brandSelectOptions = computed(() => [
  { value: "", label: "Tất cả" },
  ...brands.value.map((b) => ({ value: b, label: b })),
]);
const priceSelectOptions = computed(() => [
  { value: 0, label: "Mọi mức giá" },
  ...priceOptions.value.map((price) => ({
    value: price,
    label: `Đến ${formatMoney(price)}`,
  })),
]);
const stockSelectOptions = [
  { value: "all", label: "Tất cả" },
  { value: "in", label: "Còn hàng" },
  { value: "out", label: "Hết hàng" },
];
const stockFilterValue = computed(() =>
  catalog.inStock ? "in" : catalog.outOfStock ? "out" : "all",
);
const hasActiveFilters=computed(()=>catalog.quick!=='all'||!!catalog.brand||!!catalog.maxPrice||catalog.inStock||catalog.outOfStock||!!comboFacet.value||(sellerDiscovery&&(catalog.source!=='all'||!!catalog.store)));
const emptyComboCatalog = computed(() => __STOREFRONT_DESIGN__ !== 'v2' && isComboView.value
  && hasCatalogSnapshot.value && !loading.value && !error.value
  && !products.some(p => p.category === 'combo'));
const comboSpotlight=computed(()=>{
  if(!v2Combo.value || catalog.query.trim() || hasActiveFilters.value || catalog.sort!=='popular'
    || catalog.page!==1 || mode.value!=='grid') return undefined;
  return pageItems.value.find(item=>stockLimit(item)>0 && (comboComposition.value.get(item.id)?.length??0)>=2);
});
const comboResultItems=computed(()=>comboSpotlight.value
  ? pageItems.value.filter(item=>item.id!==comboSpotlight.value?.id)
  : pageItems.value);
function selectComboFacet(id:string){void navigate({},false,id);}
const emptyCopy=computed(()=>describeEmptyCatalog({
  query:catalog.query.trim(),
  categoryName:catalog.category!=='all'?currentCategory.value:'',
  hasFilters:hasActiveFilters.value,
  hasProducts:products.length>0,
}));
const searchCardTitles = computed(() => catalog.query.trim() ? buildSearchCardTitles(products) : undefined);
const pages=computed(()=>pageWindow(displayPage.value,totalPages.value));
const approximate=computed(()=>{
  if(!catalog.query.trim()||!filtered.value.length)return false;
  const filteredIds=new Set(filtered.value.map(p=>p.id));
  return searchHits.value.some(hit=>hit.approximate&&filteredIds.has(hit.product.id));
});
const start = computed(() =>
  filtered.value.length ? (displayPage.value - 1) * PAGE_SIZE + 1 : 0,
);
const end = computed(() => Math.min(displayPage.value * PAGE_SIZE, filtered.value.length));
const stageTitle = computed(() => catalog.query.trim() ? `Kết quả cho “${catalog.query}”`
  : v3 && catalog.store && !v2Combo.value ? selectedPartnerName.value || 'Kệ gian hàng'
  : v2Combo.value ? 'Ghép sẵn, rẻ hơn mua lẻ.'
  : catalog.category === 'snacks' ? 'Snack giòn cứu đói.'
  : catalog.category === 'all' ? 'Tất cả sản phẩm'
  : currentCategory.value || 'Sản phẩm');
const shelfWord = computed(() => catalog.query.trim() ? '' : (catalog.category === 'snacks'
  ? 'GIÒN RỤM' : catalog.category === 'all' ? 'DOP MART' : currentCategory.value.toLocaleUpperCase('vi')));
const shelfCombo = computed(() => {
  if (!v2 || v3 || catalog.category === 'all' || isComboView.value || catalog.page !== 1
    || catalog.query.trim() || hasActiveFilters.value || !pageItems.value.length) return null;
  return products.find((item) => {
    if (item.category !== 'combo' || stockLimit(item) < 1) return false;
    const matches = comboComposition.value.get(item.id)?.filter(({product}) => product.category === catalog.category) ?? [];
    return new Set(matches.map(({product}) => product.id)).size >= 2;
  }) ?? null;
});
const stageCount = computed(() => !initialLoading.value && hasCatalogSnapshot.value && !catalog.query.trim() && filtered.value.length
  ? ` · ${filtered.value.length} món${shelfCombo.value ? ' + 1 combo' : ''}` : '');
const comboSplit = computed(() => shelfCombo.value && mode.value === 'grid' ? 6 : pageItems.value.length);
const firstGridItems = computed(() => comboSplit.value >= pageItems.value.length ? pageItems.value : pageItems.value.slice(0, comboSplit.value));
const trailingGridItems = computed(() => pageItems.value.length > comboSplit.value ? pageItems.value.slice(comboSplit.value) : []);
function category(id:string,toggle=false){void navigate({category:toggle&&catalog.category===id?'all':id});}
const categoryRail = ref<HTMLElement|null>(null);
const categoryScroller = ref<HTMLElement|null>(null);
if (v3) {
  watch([() => catalog.category, catList, categoryScroller], () => {
    const row = categoryScroller.value;
    const active = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !active) return;
    const frame = row.getBoundingClientRect();
    const chip = active.getBoundingClientRect();
    const inset = Number.parseFloat(getComputedStyle(row).paddingInlineStart) || 0;
    if (chip.left < frame.left + inset - 1) row.scrollLeft += chip.left - frame.left - inset;
    else if (chip.right > frame.right - inset + 1) row.scrollLeft += chip.right - frame.right + inset;
  }, {flush:'post'});
}
async function selectRailCategory(id:string){
  if(id===catalog.category)return;
  const rail=categoryRail.value;
  const stickyTop=rail ? Number.parseFloat(getComputedStyle(rail).top) : NaN;
  const bannerBottom=rail?.previousElementSibling?.getBoundingClientRect().bottom;
  const pinned=bannerBottom!==undefined && bannerBottom < stickyTop-1;
  await navigate({category:id});
  if(!pinned || catalog.category!==id || !rail?.isConnected)return;
  await nextTick();
  // A shorter shelf must start below the sticky row, not at the previous scroll depth.
  const toolbar=rail.parentElement?.querySelector('.catalog-toolbar-surface');
  if(toolbar)window.scrollBy({top:toolbar.getBoundingClientRect().top-stickyTop-rail.offsetHeight-4,behavior:'instant'});
}
function filter(id:string){void navigate({quick:id});}
const v1CategoryCounts = computed(() => Object.fromEntries([['all', matchingProducts.value.length],
  ...catList.value.map(item => [item.id, matchingProducts.value.filter(product => matchesCategory(product, item.id)).length]),
]));
const v1AppliedFilters = computed(() => {
  const out: { id: string; label: string; reset: Partial<CatalogFilters> }[] = [];
  if (catalog.quick !== 'all') out.push({ id: 'quick', label: quick.find(q => q.id === catalog.quick)?.name ?? '', reset: { quick: 'all' } });
  if (catalog.store || catalog.source !== 'all') {
    const value = catalog.store ? 'store' : catalog.source;
    out.push({ id: 'seller', label: sellerOptions.value.find(option => option.value === value)?.label ?? 'Bên bán', reset: { source:'all', store:'' } });
  }
  if (catalog.brand) out.push({ id: 'brand', label: catalog.brand, reset: { brand: '' } });
  if (catalog.maxPrice) out.push({ id: 'price', label: 'Đến ' + formatMoney(catalog.maxPrice), reset: { maxPrice: 0 } });
  if (catalog.inStock || catalog.outOfStock) out.push({ id: 'stock', label: catalog.inStock ? 'Còn hàng' : 'Hết hàng', reset: { inStock: false, outOfStock: false } });
  return out;
});
async function removeV1Filter(change: Partial<CatalogFilters>) {
  await navigate(change);
  await nextTick();
  filterToggle.value?.focus({ preventScroll: true });
}
const retryPersonalCartPhaseLabels = { checking: 'Đang tải…', retry: 'Thử lại giỏ hàng' };
const retryStorePhaseLabels = { checking: 'Đang tải…', retry: 'Thử lại gian hàng' };
const retrySimplePhaseLabels = { checking: 'Đang tải…', retry: 'Thử lại' };
const retryCatalogPhaseLabels = { checking: 'Đang tải…', retry: 'Thử lại', recovery: 'Thử lại' };
const reserveComboRetryLabels = ['Thử lại combo', 'Kiểm tra lại combo', 'Đang kiểm tra…'];
</script>
<template>
  <main
    id="catalog-view"
    class="catalog-view active"
    :class="{ 'v1-catalog-unified': !v2, 'v2-catalog': v2, 'v2-combo-showroom': v2Combo }"
    :data-view="v2 ? mode : undefined"
    :data-empty-combo="emptyComboCatalog || undefined"
    :aria-label="v2 ? undefined : 'Tất cả sản phẩm'"
    :aria-labelledby="v2 ? 'v2-catalog-title' : undefined"
  >
    <ComboStage v-if="v2Combo && ComboStage" :title="stageTitle" :spotlight="comboSpotlight"
      :has-shelf-items="comboResultItems.length > 0" :empty="v3 && emptyComboCatalog" @wish="actions.toggleWish" />
    <header v-else-if="v2" class="v2-catalog-stage">
      <div class="v2-wrap">
        <BreadcrumbTrail v-if="!v3" :parents="currentCategory ? [{ label: 'Sản phẩm', to: '/products' }] : []"
          :current="currentCategory || 'Sản phẩm'" />
        <div class="v2-catalog-stage-line">
          <div>
            <p class="v2-catalog-kicker">{{ currentCategory ? 'Kệ '+currentCategory : 'Sân khấu sản phẩm' }}{{ v3 ? '' : stageCount }}</p>
            <h1 id="v2-catalog-title"><template v-if="catalog.category === 'snacks' && !catalog.query.trim() && !(v3 && catalog.store)">Snack giòn<br>cứu đói.</template><template v-else>{{ stageTitle }}</template></h1>
          </div>
          <nav v-if="!v3 && !v2Mobile" class="v2-catalog-categories" aria-label="Danh mục sản phẩm">
            <button type="button" :aria-pressed="catalog.category === 'all'" @click="category('all')">Tất cả</button>
            <button v-for="item in catList" :key="item.id" type="button"
              :aria-pressed="catalog.category === item.id" @click="category(item.id, true)">{{ item.name }}</button>
          </nav>
        </div>
      </div>
      <span v-if="shelfWord" class="v2-catalog-word v2-motion-track" aria-hidden="true">
        <span v-for="copy in 4" :key="copy" class="v2-motion-track-lap">{{ shelfWord }}</span>
      </span>
    </header>
    <nav v-if="v3" ref="categoryRail" class="v3-catalog-rail" aria-label="Danh mục sản phẩm">
      <div ref="categoryScroller" class="v2-catalog-categories v3-catalog-rail-scroll">
        <button type="button" :aria-pressed="catalog.category === 'all'" @click="selectRailCategory('all')">Tất cả</button>
        <button v-for="item in catList" :key="item.id" type="button"
          :aria-pressed="catalog.category === item.id" @click="selectRailCategory(item.id)">{{ item.name }}</button>
      </div>
    </nav>
    <div class="container">
      <BreadcrumbTrail v-if="!v2" :parents="currentCategory ? [{ label: 'Sản phẩm', to: '/products' }] : []"
        :current="currentCategory || 'Sản phẩm'" />
      <div class="catalog-layout" :class="{ 'catalog-combo-showroom': isComboView }">
        <div class="catalog-main catalog-compact" :class="{ 'catalog-search-context': !!catalog.query, 'v1-catalog-panel': !v2 }">
          <section v-if="activeStore" :class="v3 ? 'v3-store-banner' : 'v1-store-banner'" :data-store-tone="activeStore.themeTone" :data-store-closed="(v2 ? !activeStore.isOpenNow : !!catalogSelectedStoreState.reason) || undefined" aria-labelledby="v1-store-banner-title">
            <span class="store-banner-awning" aria-hidden="true"></span>
            <div class="store-banner-body">
              <div class="store-banner-copy">
                <span class="store-banner-status">{{ storeStatus(activeStore) }}</span>
                <h2 id="v1-store-banner-title">{{ activeStore.name }}</h2>
                <p v-if="activeStore.tagline" class="store-banner-tagline">{{ activeStore.tagline }}</p>
                <p v-if="activeStore.description" class="store-banner-desc">{{ activeStore.description }}</p>
              </div>
              <ul class="store-banner-facts">
                <li><Clock3 :size="15" aria-hidden="true" /><span>{{ activeStore.dailyHours ? activeStore.dailyHours + ' (giờ Việt Nam)' : 'Không giới hạn giờ' }}</span></li>
                <li><StoreIcon :size="15" aria-hidden="true" /><span>{{ activeStore.activeProductCount }} món</span></li>
                <li v-if="activeStore.ownerName"><UserRound :size="15" aria-hidden="true" /><span>{{ activeStore.ownerName }}</span></li>
                <li v-if="activeStore.contactInfo"><Phone :size="15" aria-hidden="true" /><span>{{ activeStore.contactInfo }}</span></li>
              </ul>
              <RouterLink class="store-banner-back" :class="{ 'btn-secondary': !v2 }" :to="v3 ? { name: 'stage-community', hash: '#v2-office-shops' } : { name: 'partner-market' }">Tất cả gian hàng</RouterLink>
            </div>
          </section>
            <div class="catalog-toolbar-surface" :class="{'v3-catalog-toolbar':v3,'v1-catalog-toolbar':!v2}"><div ref="resultsHeading" class="catalog-heading-group" tabindex="-1">
              <h1 v-if="!v2" class="commerce-page-title" :aria-label="!catalog.query && !selectedPartnerName && (isComboView || catalog.category==='all') ? (isComboView ? 'Tất cả Combo' : 'Tất cả sản phẩm') : undefined"><template v-if="!catalog.query && !selectedPartnerName && (isComboView || catalog.category==='all')"><span class="catalog-title-prefix">Tất cả </span>{{ isComboView ? 'Combo' : 'sản phẩm' }}</template><template v-else>{{ catalog.query ? `Kết quả cho “${catalog.query}”` : (selectedPartnerName || currentCategory || 'Tất cả sản phẩm') }}</template></h1>
              <p class="catalog-result-meta" :data-tone="!v2 && (refreshing || categoriesLoading) && !catalogOffline ? 'info' : undefined" aria-live="polite">{{ !v2 && refreshing && !catalogOffline ? 'Đang cập nhật dữ liệu sản phẩm…' : !v2 && categoriesLoading && !catalogOffline ? 'Đang tải danh mục…' : initialLoading ? 'Đang tải sản phẩm…' : error && !hasCatalogSnapshot ? 'Chưa tải được sản phẩm' : `${filtered.length} ${resultNoun}` }}</p>
              <span v-if="v2 && refreshing" class="commerce214-refresh-label" role="status">Đang cập nhật…</span>
            </div>
          <p v-if="!v2 && shoppingForGroup && groupFresh && (homeGroupPurchaseBasket.invalid || homeGroupPurchaseBasket.conflicts)" class="commerce214-stale" role="status" data-catalog-group-purchase-status>
            Giỏ nhóm có món cần kiểm tra. Bạn vẫn có thể giảm hoặc xóa món.
            <RouterLink :to="{name:'group-order',params:{code:shoppingGroupCode}}" class="purchase-text-link">Kiểm tra giỏ nhóm</RouterLink>
          </p>
          <p v-if="!v2 && connected && !shoppingForGroup && (personalCartStatus==='stale'||personalCartStatus==='error')" class="commerce214-stale" role="status">
            Chưa xác nhận được giỏ hàng cá nhân. <DopAsyncButton variant="ghost" lock-width class="purchase-text-link" :phase="customerBusy ? 'checking' : 'retry'" :phase-labels="retryPersonalCartPhaseLabels" label="Thử lại giỏ hàng" :disabled="customerBusy" @click="retryPersonalCart" />
          </p>
          <p v-if="!v2 && catalog.store && (partnerStoresError || catalogSelectedStoreState.conflict)" class="commerce214-stale" role="status">{{ catalogSelectedStoreState.conflict ? 'Đang đối chiếu trạng thái gian hàng.' : 'Chưa cập nhật được gian hàng.' }} <DopAsyncButton variant="ghost" lock-width class="purchase-text-link" :phase="refreshing ? 'checking' : 'retry'" :phase-labels="retryStorePhaseLabels" label="Thử lại gian hàng" :disabled="refreshing || loading" @click="retryCatalog" /></p>
          <p v-if="!v2 && categoriesError" class="commerce214-stale" :role="categories.length ? 'status' : 'alert'">
            {{ categories.length ? 'Chưa cập nhật được danh mục. Bạn đang xem dữ liệu gần nhất.' : 'Chưa tải được danh mục.' }}
            <DopAsyncButton variant="ghost" lock-width class="purchase-text-link" :phase="categoriesLoading ? 'checking' : 'retry'" :phase-labels="retrySimplePhaseLabels" label="Thử lại" :disabled="categoriesLoading" @click="loadCategories()" />
          </p>
          <div v-if="!v2" class="v1-catalog-tools">
            <div class="v1-catalog-categories" role="group" aria-label="Danh mục sản phẩm">
              <button type="button" class="btn-ghost" :aria-pressed="catalog.category === 'all'" :aria-description="v1CategoryCounts.all+' sản phẩm'" @click="category('all')">Tất cả</button>
              <button v-for="item in catList" :key="item.id" type="button" class="btn-ghost"
                :aria-pressed="catalog.category === item.id" :aria-description="v1CategoryCounts[item.id]+' sản phẩm'"
                :class="{'is-empty': !v1CategoryCounts[item.id]}" @click="category(item.id)">{{ item.name }}</button>
            </div>
            <DopSelect class="v1-catalog-category-menu v1-select-toolbar" label="Danh mục" trigger-text="Danh mục" :show-label="false"
              :model-value="catalog.category" :options="categorySelectOptions" :active="catalog.category !== 'all'" @change="category(String($event))">
              <template #trigger-icon><LayoutGrid class="v1-catalog-category-icon" :size="16" aria-hidden="true" /></template>
            </DopSelect>
            <div class="v1-catalog-controls">
              <DopSelect class="v1-catalog-sort v1-select-toolbar" label="Sắp xếp" trigger-text="Sắp xếp" :show-label="false"
                :model-value="catalog.sort" :options="sortSelectOptions" :active="catalog.sort !== 'popular'"
                @change="changeFilter({ sort: String($event) })">
                <template #trigger-icon><ArrowDownUp :size="15" aria-hidden="true" /></template>
              </DopSelect>
              <button ref="filterToggle" type="button" class="btn-secondary v1-catalog-filter-toggle"
                :aria-label="v1AppliedFilters.length ? 'Bộ lọc, '+v1AppliedFilters.length+' đang dùng' : 'Bộ lọc'"
                :aria-expanded="mobileFiltersOpen" aria-haspopup="dialog" aria-controls="catalog-filter-panel"
                @click="mobileFiltersOpen ? closeFilters() : mobileFiltersOpen = true">
                <SlidersHorizontal :size="16" aria-hidden="true" /><span>Bộ lọc</span>
                <small v-if="v1AppliedFilters.length" aria-hidden="true">{{ v1AppliedFilters.length }}</small>
              </button>
            </div>
          </div>
          <div v-if="!v2 && v1AppliedFilters.length" class="v1-catalog-applied" role="group" aria-label="Bộ lọc đang dùng">
            <button v-for="item in v1AppliedFilters" :key="item.id" type="button" class="btn-ghost" :aria-label="'Bỏ lọc '+item.label"
              @click="removeV1Filter(item.reset)">{{ item.label }} <X :size="13" aria-hidden="true" /></button>
          </div>
          <div v-if="v3" class="v3-catalog-actions" @keydown.esc="onV2FilterEscape">
            <DopSelect label="Sắp xếp" trigger-text="Sắp xếp" :show-label="false" :active="catalog.sort !== 'popular'"
              :model-value="catalog.sort" :options="sortSelectOptions" @change="changeFilter({sort:String($event)})" />
            <button ref="filterToggle" type="button" class="v2-catalog-filter-toggle" aria-label="Bộ lọc"
              :aria-expanded="mobileFiltersOpen" aria-haspopup="dialog" aria-controls="catalog-filter-panel"
              @click="mobileFiltersOpen ? closeFilters() : mobileFiltersOpen = true">
              <SlidersHorizontal :size="15" aria-hidden="true"/><span>Lọc<template v-if="v3FilterCount"> ({{ v3FilterCount }})</template></span>
            </button>
          </div>
          <div v-else-if="v2" class="v2-catalog-viewbar" @keydown.esc="onV2FilterEscape">
            <div v-if="v2Combo && !v2Mobile" role="group" aria-label="Lọc combo theo thành phần" class="v2-combo-facets">
              <button type="button" aria-label="Tất cả combo" :aria-pressed="!comboFacet" @click="selectComboFacet('')">
                Tất cả<span v-if="hasCatalogSnapshot"> · {{ storeFiltered.length }}</span>
              </button>
              <button v-for="item in comboFacets" :key="item.id" type="button" :aria-pressed="comboFacet===item.id"
                @click="selectComboFacet(item.id)">{{ item.name }}</button>
            </div>
            <div v-else-if="!v2Mobile" role="group" aria-label="Lọc nhanh" class="v2-catalog-quick">
              <span class="v2-catalog-filter-label">Lọc nhanh</span>
              <button v-for="item in quick" :key="item.id" type="button"
                :aria-pressed="catalog.quick === item.id" @click="filter(item.id)">{{ item.name }}</button>
            </div>
            <div class="v2-catalog-tools">
              <template v-if="!v2Combo && !v2Mobile">
                <div class="v2-catalog-sort">
                  <DopSelect
                    label="Sắp xếp"
                    :model-value="catalog.sort"
                    :options="sortSelectOptions"
                    :active="catalog.sort !== 'popular'"
                    @change="changeFilter({ sort: String($event) })"
                  />
                </div>
                <div role="group" aria-label="Kiểu xem" class="v2-catalog-view-controls">
                  <button type="button" aria-label="Lưới" :aria-pressed="mode === 'grid'" @click="selectMode('grid')"><LayoutGrid :size="16" aria-hidden="true"/><span>Lưới</span></button>
                  <button type="button" aria-label="Danh sách" :aria-pressed="mode === 'list'" @click="selectMode('list')"><List :size="16" aria-hidden="true"/><span>Danh sách</span></button>
                </div>
              </template>
              <button ref="filterToggle" type="button" class="v2-catalog-filter-toggle" aria-label="Bộ lọc"
                :aria-expanded="mobileFiltersOpen" :aria-haspopup="isSheetViewport ? 'dialog' : undefined"
                aria-controls="catalog-filter-panel" @click="mobileFiltersOpen ? closeFilters() : mobileFiltersOpen = true">
                <SlidersHorizontal :size="15" aria-hidden="true"/>
                <span>Bộ lọc</span>
                <span v-if="v2DisclosureCount" class="catalog-filter-count">{{ v2DisclosureCount }}</span>
                <ChevronDown v-if="v2Mobile" :size="15" aria-hidden="true" />
              </button>
            </div>
          </div>
          <StageSellerFilter v-if="v3" :model-value="catalog.store ? 'store' : catalog.source"
            :options="sellerOptions" @change="chooseSource" />
          <p v-if="hiddenCombos && (catalog.query.trim() || hasActiveFilters)" class="commerce28-match-note">
            Có thêm {{ hiddenCombos }} combo phù hợp. <button type="button" class="purchase-text-link" @click="category('combo')">Xem combo</button>
          </p>
          <p v-if="approximate" class="commerce28-match-note">Bao gồm kết quả gần đúng theo từ khóa của bạn.</p>
          <div v-show="!v2 || mobileFiltersOpen" class="catalog-controls-row" @keydown.esc="onV2FilterEscape">
          <div v-if="v2 && mobileFiltersOpen && (!v3 || sheetActive)" class="catalog-sheet-backdrop" aria-hidden="true" @click="closeFilters()"></div>
          <component :is="!v2 ? DopResponsiveFormSheet : 'div'" id="catalog-filter-panel" ref="sheetPanel" class="catalog-extra-filters"
            v-bind="!v2?{open:mobileFiltersOpen,enabled:true,modalPlacement:'center',titleId:'catalog-sheet-title',initialFocus:'.catalog-sheet-close',dismissOnBackdrop:true}:{}"
            @cancel="closeFilters()" @closed="!v2&&filterToggle?.focus({preventScroll:true})" :class="{'mobile-open':!v2||mobileFiltersOpen,'v3-catalog-filter-panel':v3,'v3-catalog-popup-above':desktopFilterOpen&&popupAbove}"
            :style="desktopFilterOpen ? {maxHeight:popupMaxHeight+'px'} : undefined"
            :role="!v2||sheetActive||desktopFilterOpen?'dialog':undefined" :aria-modal="!v2||sheetActive||undefined"
            :aria-labelledby="!v2||sheetActive||desktopFilterOpen?'catalog-sheet-title':undefined" :tabindex="!v2||sheetActive||desktopFilterOpen?-1:undefined">
              <div class="catalog-sheet-header">
                <span class="catalog-sheet-handle" aria-hidden="true"></span>
                <div class="catalog-sheet-title-row">
                  <strong id="catalog-sheet-title">{{ v3 ? 'Bộ lọc' : v2Combo ? 'Bộ lọc combo' : v2 ? 'Bộ lọc sản phẩm' : 'Bộ lọc' }}</strong>
                  <button ref="sheetClose" type="button" class="catalog-sheet-close" :class="{ 'btn-ghost': !v2 }" aria-label="Đóng bộ lọc" @click="closeFilters()"><X :size="18" aria-hidden="true"/></button>
                </div>
              </div>
              <div v-if="v2Mobile && !v3" class="catalog-filter-field">
                <DopSelect label="Danh mục" :model-value="catalog.category" :options="categorySelectOptions"
                  @change="category(String($event))" />
              </div>
              <div v-if="(v3 || v2Mobile) && v2Combo && comboFacets.length" class="catalog-filter-field v3-catalog-facet-field">
                <DopSelect label="Thành phần combo" :model-value="comboFacet" :options="comboFacetSelectOptions"
                  :active="!!comboFacet" @change="selectComboFacet(String($event))" />
              </div>
              <div v-if="!v2" class="catalog-filter-field catalog-seller-field">
                <DopSelect label="Bên bán" :model-value="catalog.store ? 'store' : catalog.source"
                  :options="sellerOptions" @change="chooseSource" />
              </div>
              <div v-if="!v3 && (v2Combo || v2Mobile)" class="catalog-filter-field catalog-sort-wrap">
                <DopSelect
                  label="Sắp xếp"
                  :model-value="catalog.sort"
                  :options="sortSelectOptions"
                  :active="catalog.sort !== 'popular'"
                  @change="changeFilter({ sort: String($event) })"
                />
              </div>
              <div v-if="v3 || !v2 || v2Combo || v2Mobile" class="catalog-filter-field catalog-mobile-quick">
                <DopSelect
                  :label="v3 || v2Mobile ? 'Lọc nhanh' : 'Lọc theo'"
                  :model-value="catalog.quick"
                  :options="quickSelectOptions"
                  :active="catalog.quick !== 'all'"
                  @change="changeFilter({ quick: String($event) })"
                />
              </div>
              <div v-if="!v3" class="catalog-filter-field">
                <DopSelect
                  label="Thương hiệu"
                  :model-value="catalog.brand"
                  :options="brandSelectOptions"
                  :active="!!catalog.brand"
                  @change="changeFilter({ brand: String($event) })"
                />
              </div>
              <div class="catalog-filter-field">
                <DopSelect
                  label="Khoảng giá"
                  :model-value="catalog.maxPrice"
                  :options="priceSelectOptions"
                  :active="!!catalog.maxPrice"
                  @change="changeFilter({ maxPrice: Number($event) })"
                />
              </div>
              <div class="catalog-filter-field">
                <DopSelect
                  label="Tình trạng hàng"
                  :model-value="stockFilterValue"
                  :options="stockSelectOptions"
                  :active="catalog.inStock || catalog.outOfStock"
                  @change="changeFilter({ inStock: String($event) === 'in', outOfStock: String($event) === 'out' })"
                />
              </div>
              <div v-if="v3" class="catalog-filter-field v3-catalog-brand-field">
                <DopSelect
                  label="Thương hiệu"
                  :model-value="catalog.brand"
                  :options="brandSelectOptions"
                  :active="!!catalog.brand"
                  @change="changeFilter({ brand: String($event) })"
                />
              </div>
              <div v-if="v3 || v2Combo || v2Mobile" role="group" aria-label="Kiểu xem" class="v2-catalog-view-controls v2-combo-view-options">
                <span v-if="v3" class="v3-catalog-view-label">Kiểu xem</span>
                <button type="button" :aria-pressed="mode === 'grid'" @click="selectMode('grid')"><LayoutGrid :size="16" aria-hidden="true"/> Lưới</button>
                <button type="button" :aria-pressed="mode === 'list'" @click="selectMode('list')"><List :size="16" aria-hidden="true"/> Danh sách</button>
              </div>
              <div class="catalog-sheet-actions">
                <button v-if="activeFilterCount" type="button" class="purchase-btn purchase-btn-outline catalog-sheet-reset" :class="{ 'btn-secondary': !v2 }" @click="resetSheetFilters"><RotateCcw :size="14" aria-hidden="true"/> Xóa bộ lọc</button>
                <button ref="sheetDone" type="button" class="purchase-btn purchase-btn-primary commerce225-filter-done" :class="{ 'btn-primary': !v2 }" @click="closeFilters()"><Check :size="17" aria-hidden="true"/> Xem {{filtered.length}} {{ resultNoun }}</button>
              </div>
            </component>
          </div>
          </div>
          <div id="catalog-results" class="catalog-results-surface purchase-panel commerce-grid-rail" tabindex="-1">
            <div class="catalog213-results" :aria-busy="loading"><p v-if="hasCatalogSnapshot&&(error||(!v2&&catalogOffline))" class="commerce214-stale" :data-tone="!v2?(refreshing&&!catalogOffline?'info':'warning'):undefined" role="status">{{ !v2&&catalogOffline?'Mất kết nối. Bạn đang xem dữ liệu gần nhất.':!v2&&refreshing?'Đang cập nhật dữ liệu sản phẩm…':'Chưa cập nhật được dữ liệu mới. Bạn đang xem dữ liệu gần nhất.' }} <DopAsyncButton variant="ghost" lock-width class="purchase-text-link" :phase="!v2&&refreshing?'checking':(!v2&&catalogOffline?'recovery':'retry')" :phase-labels="retryCatalogPhaseLabels" :label="!v2&&refreshing?'Đang tải…':'Thử lại'" :disabled="!v2&&(catalogOffline||refreshing)" @click="retryCatalog" /></p>
              <p v-if="comboRecoveryReason" class="commerce214-stale" role="status" :data-tone="refreshBatchBusy && !catalogOffline ? 'info' : 'warning'">
                {{ comboRecoveryReason }}.
                <DopAsyncButton variant="ghost" lock-width class="purchase-text-link" icon="refresh"
                  :phase="refreshBatchBusy || loading || combosLoading ? 'checking' : 'retry'"
                  :reserve-labels="reserveComboRetryLabels"
                  :label="refreshBatchBusy || loading || combosLoading ? 'Đang kiểm tra…' : comboRecoveryLabel"
                  :disabled="catalogOffline || refreshBatchBusy || loading || combosLoading" @click="retryCombo" />
              </p>
              <div v-if="initialLoading" class="product-grid commerce-adaptive-grid" :class="{ 'commerce-adaptive-grid--combo': isComboView }" aria-busy="true"><ProductGrid v-if="!v2 || showV2CatalogSkeleton" :items="[]" loading :skeleton-count="PAGE_SIZE"/></div>
            <EmptyState v-else-if="error&&!hasCatalogSnapshot" variant="error" title="Chưa tải được sản phẩm" message="Kiểm tra kết nối và thử lại." :action-label="v2 ? 'Thử lại' : undefined" @action="retryCatalog">
              <template v-if="!v2" #actions>
                <DopAsyncButton variant="primary" icon="refresh" lock-width live
                  :phase="refreshing || loading ? 'checking' : 'retry'"
                  :phase-labels="retrySimplePhaseLabels"
                  :label="refreshing || loading ? 'Đang tải…' : 'Thử lại'"
                  :disabled="refreshing || loading"
                  @click="retryCatalog" />
              </template>
            </EmptyState>
            <template v-else-if="v1MixedPage">
              <template v-for="section in searchSections" :key="section.id">
                <h2 class="catalog-card-kind-heading" :id="'catalog-kind-'+section.id">{{ section.id === 'combos' && !catalog.query.trim() ? 'Combo' : section.label }}</h2>
                <div class="product-grid commerce-adaptive-grid" role="region" :aria-labelledby="'catalog-kind-'+section.id"
                  :class="{ 'commerce-adaptive-grid--combo': section.id === 'combos' }">
                  <ProductGrid :items="section.items" :keep-order="true" :eager-count="4"
                    :search-card-titles="searchCardTitles" :all-units="!!catalog.query.trim()" @wish="actions.toggleWish" />
                </div>
              </template>
            </template>
            <div v-else-if="searchComboCount" class="v3-catalog-search-sections">
              <section v-for="section in searchSections" :key="section.id" :aria-labelledby="'catalog-search-'+section.id">
                <h2 :id="'catalog-search-'+section.id">{{ section.label }}</h2>
                <div class="product-grid commerce-adaptive-grid"
                  :class="{ 'commerce-adaptive-grid--combo': section.id === 'combos' }">
                  <ProductGrid :items="section.items" :keep-order="mode === 'list' || catalog.sort !== 'popular'"
                    :stage-add="section.id === 'singles'" :eager-count="4" :search-card-titles="searchCardTitles" :all-units="!!catalog.query.trim()"
                    @wish="actions.toggleWish" />
                </div>
              </section>
            </div>
            <div v-else-if="filtered.length" class="product-grid commerce-adaptive-grid" :class="{ 'commerce-adaptive-grid--combo': isComboView || v1OnlyCombos }">
                <ProductGrid v-if="!v2Combo || comboResultItems.length"
                  :items="v2Combo ? comboResultItems : firstGridItems" :keep-order="mode === 'list' || catalog.sort !== 'popular'" :stage-add="v2 && !v2Combo" :eager-count="4" :search-card-titles="searchCardTitles" :all-units="!!catalog.query.trim()"
                  @wish="actions.toggleWish"
                />
                <section v-if="shelfCombo" class="v2-catalog-shelf-combo" aria-label="Combo cùng kệ">
                  <p>Combo cùng kệ</p>
                  <SmartComboCard :combo="shelfCombo" @wish="actions.toggleWish" />
                </section>
                <ProductGrid v-if="trailingGridItems.length" :items="trailingGridItems" :stage-add="v2"
                  :search-card-titles="searchCardTitles" :all-units="!!catalog.query.trim()" @wish="actions.toggleWish" />
              </div>
              <EmptyState v-else variant="search" :title="emptyComboCatalog ? 'Chưa có combo đang bán' : 'Chưa tìm thấy sản phẩm'" :message="emptyComboCatalog ? 'Mời bạn chọn các món lẻ trong lúc chờ combo mới.' : emptyCopy.message">
                <template v-if="emptyCopy.actions.length" #actions>
                  <button v-for="(action, idx) in emptyCopy.actions" :key="action.id" type="button" class="purchase-btn" :class="!v2 && idx === 0 ? 'btn-primary purchase-btn-primary' : (!v2 ? 'btn-secondary purchase-btn-outline' : 'purchase-btn-outline')" @click="runEmptyAction(action.id)">{{ action.label }}</button>
                </template>
              </EmptyState>
            </div>
            <div class="catalog213-pagination"><p v-if="!v2 && hasCatalogSnapshot && displayPage!==catalog.page && filtered.length" class="commerce214-stale" role="status">Đang xem trang {{ displayPage }} từ dữ liệu gần nhất. Trang {{ catalog.page }} sẽ được đối chiếu khi có dữ liệu mới.</p><nav v-if="hasCatalogSnapshot&&filtered.length&&(totalPages>1||(!v2&&displayPage!==catalog.page))" class="catalog-pagination" aria-label="Phân trang sản phẩm">
                <span class="catalog-page-summary"
                  >{{ start }}–{{ end }} / {{ filtered.length }}</span
                >
                <div class="catalog-page-controls">
                  <button type="button"
                    class="catalog-page-btn catalog-page-arrow"
                    :class="{ 'btn-ghost': !v2 }"
                    aria-label="Trang trước"
                    :disabled="displayPage === 1"
                    @click="goToPage(displayPage-1)"
                  >
                    ‹</button
                  ><template v-for="(n, idx) in pages" :key="typeof n === 'number' ? n : 'ellipsis-' + idx">
                    <button type="button" v-if="typeof n==='number'" class="catalog-page-btn" :class="{active:displayPage===n, 'btn-ghost': !v2 && displayPage!==n}" :aria-current="displayPage===n?'page':undefined" :aria-label="'Trang '+n" @click="goToPage(n)">{{n}}</button>
                    <span v-else class="catalog29-ellipsis" aria-hidden="true">…</span>
                  </template><button type="button"
                    class="catalog-page-btn catalog-page-arrow"
                    :class="{ 'btn-ghost': !v2 }"
                    aria-label="Trang sau"
                    :disabled="displayPage === totalPages"
                    @click="goToPage(displayPage+1)"
                  >
                    ›
                  </button>
                </div>
              </nav></div>
          </div>
        </div>
      </div>
    </div>
  </main>
</template>
