<script setup lang="ts">
import BreadcrumbTrail from "../components/common/BreadcrumbTrail.vue";
import { computed, watch, ref, nextTick, onMounted, onBeforeUnmount } from "vue";
import { SlidersHorizontal, X, ShoppingCart, ArrowRight, Check, ChevronRight, RotateCcw } from "@lucide/vue";
import {
  catalog,
  filtered,
  matchingProducts, availableBrands,
  searchHits,
  matchesCategory,
  loading, error, loadProducts, loadCombos, hasCatalogSnapshot, refreshing, initialLoading,
  totalPages,
  pageItems,
  categories,
  products,
  loadCategories,
} from "../stores/catalog";
import { useRoute, useRouter } from "vue-router";
import EmptyState from "../components/common/EmptyState.vue";
import ProductGrid from "../components/ProductGrid.vue";
import CategoryTile from "../components/common/CategoryTile.vue";
import DopSelect from "../components/common/DopSelect.vue";
import { useBrowseBasket } from "../composables/useBrowseBasket";
import { catalogBasketSummary } from "../utils/cartTotals";
import { inertOutside, trapTab } from "../utils/modalFocus";
import { describeEmptyCatalog, type CatalogEmptyAction } from "../utils/catalogEmpty";
import { formatMoney } from "../utils/formatMoney";
import { DEFAULT_FILTERS, PAGE_SIZE, clampPage, pageWindow, catalogPriceOptions, readCatalogQuery, writeCatalogQuery, type CatalogFilters } from "../utils/catalogNavigation";

import { actions } from "../runtime/storefront";
// Discounted products are reached through the "Đang giảm giá" filter and the /deals page, not as a category.
const catList = computed(() => categories.filter(c => c.id !== 'sale'));
const route=useRoute(),router=useRouter();
const mobileFiltersOpen=ref(false);
const filterToggle=ref<HTMLButtonElement|null>(null);
async function closeFilters(){if(!mobileFiltersOpen.value)return;mobileFiltersOpen.value=false;await nextTick();filterToggle.value?.focus({preventScroll:true});}
// Below 768px the filters open as a bottom sheet: a modal dialog that owns focus,
// hides the page behind it from Tab and screen readers, and closes on Escape.
const sheetPanel=ref<HTMLElement|null>(null);
const sheetClose=ref<HTMLButtonElement|null>(null);
const sheetDone=ref<HTMLButtonElement|null>(null);
const isSheetViewport=ref(false);
const sheetActive=computed(()=>mobileFiltersOpen.value&&isSheetViewport.value);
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
const activeFilterCount=computed(()=>Number(catalog.sort!=='popular')+Number(catalog.quick!=='all')+Number(!!catalog.brand)+Number(!!catalog.maxPrice)+Number(catalog.inStock||catalog.outOfStock));
const brands=availableBrands;
const priceOptions=computed(()=>catalogPriceOptions(catalog.maxPrice));
const resultsHeading=ref<HTMLElement|null>(null);
loadCategories();
loadProducts();
void loadCombos();
function readRoute(){
  if(route.name!=='catalog')return;
  const state=readCatalogQuery(route.query);
  Object.assign(catalog,state);
  if(state.category==='combo')void loadCombos();
  if(hasCatalogSnapshot.value||(!loading.value&&!error.value)){
    catalog.page=clampPage(state.page,totalPages.value);
    if(state.page!==catalog.page)void router.replace({name:'catalog',query:writeCatalogQuery(catalog)});
  }
  if(route.query.category==='sale')void router.replace({name:'catalog',query:writeCatalogQuery({...state,page:catalog.page})});
}
watch(()=>route.fullPath,readRoute,{immediate:true});
watch(loading,(busy)=>{if(!busy)readRoute();});
watch(()=>catalog.category==='combo',()=>{ if(catalog.category==='combo') void loadCombos(); });
let pendingFilters:CatalogFilters|undefined;
let navigationRevision=0;
async function navigate(patch:Partial<CatalogFilters>,pageChange=false){
  const next={...(pendingFilters??catalog),...patch,page:pageChange?clampPage(patch.page??1,totalPages.value):1};
  const revision=++navigationRevision;
  pendingFilters=next;
  try { await router.push({name:'catalog',query:writeCatalogQuery(next)}); }
  finally {if(revision===navigationRevision)pendingFilters=undefined;}
}
function changeFilter(patch:Partial<CatalogFilters>){void navigate(patch);}
// "Xóa bộ lọc" resets only what the Lọc & sắp xếp panel controls; the keyword and category stay.
const FILTER_RESET:Partial<CatalogFilters>={sort:DEFAULT_FILTERS.sort,quick:DEFAULT_FILTERS.quick,brand:DEFAULT_FILTERS.brand,maxPrice:DEFAULT_FILTERS.maxPrice,inStock:false,outOfStock:false};
function clearFilters(){void navigate(FILTER_RESET);}
function runEmptyAction(action:CatalogEmptyAction){
  if(action==='clear-query')void navigate({query:''});
  else if(action==='clear-filters')clearFilters();
  else void navigate({category:'all'});
}
async function resetSheetFilters(){clearFilters();await nextTick();sheetDone.value?.focus({preventScroll:true});}
// The toolbar's own reset button disappears once the filters are gone, so focus moves to the results heading.
async function resetToolbarFilters(){clearFilters();await nextTick();resultsHeading.value?.focus({preventScroll:true});}
async function goToPage(page:number){
  if(page===catalog.page)return;
  await navigate({page},true);
  await nextTick();
  resultsHeading.value?.focus({preventScroll:true});
  resultsHeading.value?.scrollIntoView({block:'start',behavior:'instant'});
}
const isComboView=computed(()=>catalog.category==='combo');
const currentCategory = computed(() => categories.find(item => item.id === catalog.category && item.id !== 'all')?.name
  ?? (isComboView.value ? 'Combo' : ''));
const {lines: basketLines, route: basketRoute, forGroup} = useBrowseBasket();
const cartCount = computed(() => basketLines.value.reduce((sum, line) => sum + line.qty, 0));
const basket=computed(()=>catalogBasketSummary(basketLines.value,products));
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
const quickSelectOptions = computed(() =>
  quick.map((q) => ({ value: q.id, label: q.name })),
);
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
const hasActiveFilters=computed(()=>catalog.quick!=='all'||!!catalog.brand||!!catalog.maxPrice||catalog.inStock||catalog.outOfStock);
const emptyCopy=computed(()=>describeEmptyCatalog({
  query:catalog.query.trim(),
  categoryName:catalog.category!=='all'?currentCategory.value:'',
  hasFilters:hasActiveFilters.value,
  hasProducts:products.length>0,
}));
const pages=computed(()=>pageWindow(catalog.page,totalPages.value));
const approximate=computed(()=>catalog.query.trim()&&filtered.value.length>0&&searchHits.value.some(hit=>hit.approximate&&filtered.value.some(p=>p.id===hit.product.id)));
const start = computed(() =>
  filtered.value.length ? (catalog.page - 1) * PAGE_SIZE + 1 : 0,
);
const end = computed(() => Math.min(catalog.page * PAGE_SIZE, filtered.value.length));
function category(id:string,toggle=false){void navigate({category:toggle&&catalog.category===id?'all':id});}
function filter(id:string){void navigate({quick:id});}
function count(id: string) {
  return id === "all"
    ? matchingProducts.value.length
    : matchingProducts.value.filter((p) => matchesCategory(p, id)).length;
}
</script>
<template>
  <section
    id="catalog-view"
    class="catalog-view active"
    aria-label="Tất cả sản phẩm"
  >
    <div class="container">
      <BreadcrumbTrail :parents="currentCategory ? [{ label: 'Sản phẩm', to: '/products' }] : []"
        :current="currentCategory || 'Sản phẩm'" />
      <div class="catalog-layout" :class="{ 'catalog-combo-showroom': isComboView }">
        <aside class="catalog-sidebar" aria-label="Danh mục và bộ lọc sản phẩm">
          <div class="catalog-side-group">
            <h2 class="catalog-side-heading">Danh mục sản phẩm</h2>
            <CategoryTile
              id="all"
              name="Tất cả sản phẩm"
              variant="row"
              :count="count('all')"
              :selected="catalog.category === 'all'"
              @select="category('all')"
            />
            <CategoryTile
              v-for="c in catList"
              :key="c.id"
              :id="c.id"
              :name="c.name"
              :icon="c.icon"
              variant="row"
              :count="count(c.id)"
              :selected="catalog.category === c.id"
              @select="category(c.id, true)"
            />
          </div>
          <div class="catalog-side-group">
            <h2 class="catalog-side-heading">Lọc theo</h2>
            <button
              v-for="q in quick"
              :key="q.id"
              class="catalog-cat-btn catalog-quick-btn"
              :class="{ active: catalog.quick === q.id }"
              :aria-pressed="catalog.quick === q.id"
              @click="filter(q.id)"
            >
              {{ q.name }}
            </button>
          </div>
        </aside>
        <div class="catalog-main catalog-compact">
            <div class="catalog-toolbar-surface"><div ref="resultsHeading" class="catalog-heading-group" tabindex="-1">
              <h1>{{ catalog.query ? `Kết quả cho “${catalog.query}”` : (isComboView ? 'Tất cả Combo' : (categories.find(c=>c.id===catalog.category)&&catalog.category!=='all' ? categories.find(c=>c.id===catalog.category)?.name : 'Tất cả sản phẩm')) }}</h1>
              <p class="catalog-result-meta" aria-live="polite">{{ initialLoading ? 'Đang tải sản phẩm…' : error && !hasCatalogSnapshot ? 'Chưa tải được sản phẩm' : filtered.length ? `${filtered.length} sản phẩm` : '0 sản phẩm' }}</p>
              <button v-if="activeFilterCount" type="button" class="catalog-meta-reset" @click="resetToolbarFilters"><RotateCcw :size="13" aria-hidden="true"/> Xóa bộ lọc</button>
              <span v-if="refreshing" class="commerce214-refresh-label" role="status">Đang cập nhật…</span>
            </div>
          <nav class="catalog-mobile-pills" aria-label="Danh mục sản phẩm">
            <CategoryTile
              id="all"
              name="Tất cả"
              variant="pill"
              :selected="catalog.category === 'all'"
              @select="category('all')"
            />
            <CategoryTile
              v-for="c in catList"
              :key="c.id"
              :id="c.id"
              :name="c.name"
              :icon="c.icon"
              variant="pill"
              :selected="catalog.category === c.id"
              @select="category(c.id, true)"
            />
          </nav>
          <p v-if="approximate" class="commerce28-match-note">Bao gồm kết quả gần đúng theo từ khóa của bạn.</p>
          <div class="catalog-controls-row">
            <span class="catalog-mobile-count" aria-live="polite">{{ initialLoading ? 'Đang tải…' : error && !hasCatalogSnapshot ? '0 sản phẩm' : `${filtered.length} sản phẩm` }}</span>
            <button ref="filterToggle" type="button" class="catalog-filter-toggle" :aria-expanded="mobileFiltersOpen" :aria-haspopup="isSheetViewport?'dialog':undefined" aria-controls="catalog-filter-panel" @click="mobileFiltersOpen=!mobileFiltersOpen">
              <SlidersHorizontal :size="15" aria-hidden="true"/>
              <span class="filter-label-desktop">Bộ lọc</span>
              <span class="filter-label-mobile">Lọc &amp; sắp xếp</span>
              <span v-if="activeFilterCount" class="catalog-filter-count">{{activeFilterCount}}</span>
              <ChevronRight class="filter-chevron-mobile" :size="14" aria-hidden="true"/>
            </button>
          <div v-if="mobileFiltersOpen" class="catalog-sheet-backdrop" aria-hidden="true" @click="closeFilters"></div>
          <div id="catalog-filter-panel" ref="sheetPanel" class="catalog-extra-filters" :class="{'mobile-open':mobileFiltersOpen}" :role="sheetActive?'dialog':undefined" :aria-modal="sheetActive||undefined" :aria-labelledby="sheetActive?'catalog-sheet-title':undefined" :tabindex="sheetActive?-1:undefined">
              <div class="catalog-sheet-header">
                <span class="catalog-sheet-handle" aria-hidden="true"></span>
                <div class="catalog-sheet-title-row">
                  <strong id="catalog-sheet-title">Lọc &amp; sắp xếp</strong>
                  <button ref="sheetClose" type="button" class="catalog-sheet-close" aria-label="Đóng bộ lọc" @click="closeFilters"><X :size="18" aria-hidden="true"/></button>
                </div>
              </div>
              <div class="catalog-filter-field catalog-sort-wrap">
                <DopSelect
                  label="Sắp xếp"
                  :model-value="catalog.sort"
                  :options="sortSelectOptions"
                  :active="catalog.sort !== 'popular'"
                  @change="changeFilter({ sort: String($event) })"
                />
              </div>
              <div class="catalog-filter-field catalog-mobile-quick">
                <DopSelect
                  label="Lọc theo"
                  :model-value="catalog.quick"
                  :options="quickSelectOptions"
                  :active="catalog.quick !== 'all'"
                  @change="changeFilter({ quick: String($event) })"
                />
              </div>
              <div class="catalog-filter-field">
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
              <div class="catalog-sheet-actions">
                <button v-if="activeFilterCount" type="button" class="purchase-btn purchase-btn-outline catalog-sheet-reset" @click="resetSheetFilters"><RotateCcw :size="14" aria-hidden="true"/> Xóa bộ lọc</button>
                <button ref="sheetDone" type="button" class="purchase-btn purchase-btn-primary commerce225-filter-done" @click="closeFilters"><Check :size="17" aria-hidden="true"/> Xem {{filtered.length}} sản phẩm</button>
              </div>
            </div>
          </div>
          </div>
          <div v-if="cartCount" class="catalog29-basket commerce219-basket" :data-empty="!cartCount" :aria-label="forGroup ? 'Giỏ nhóm hiện tại' : 'Giỏ hàng hiện tại'">
            <span class="catalog29-basket-icon"><ShoppingCart :size="18" aria-hidden="true"/></span>
            <div class="catalog29-basket-copy" aria-live="polite"><strong>{{cartCount}} món trong {{forGroup ? 'giỏ nhóm' : 'giỏ'}}</strong><span>{{!basket.reviewRequired?'Tạm tính '+formatMoney(basket.subtotal):'Xem giỏ để kiểm tra số lượng và giá'}}</span></div>
            <RouterLink class="catalog29-basket-link" :to="basketRoute">{{forGroup ? 'Xem giỏ nhóm' : 'Xem giỏ'}} <ArrowRight :size="15" aria-hidden="true"/></RouterLink>
          </div>
          <div id="catalog-results" class="catalog-results-surface purchase-panel" tabindex="-1">
            <div class="catalog213-results" :aria-busy="loading"><p v-if="error&&hasCatalogSnapshot" class="commerce214-stale" role="status">Chưa cập nhật được dữ liệu mới. Bạn đang xem dữ liệu gần nhất. <button class="purchase-text-link" @click="loadProducts">Thử lại</button></p><div v-if="initialLoading" class="product-grid" aria-busy="true"><ProductGrid :items="[]" loading :skeleton-count="PAGE_SIZE"/></div>
            <EmptyState v-else-if="error&&!hasCatalogSnapshot" variant="error" title="Chưa tải được sản phẩm" message="Kiểm tra kết nối và thử lại." action-label="Thử lại" @action="loadProducts"/>
            <div v-else-if="filtered.length" class="product-grid">
                <ProductGrid
                  :items="pageItems" :eager-count="4"
                  @wish="actions.toggleWish"
                />
              </div>
              <EmptyState v-else variant="search" title="Chưa tìm thấy sản phẩm" :message="emptyCopy.message">
                <template v-if="emptyCopy.actions.length" #actions>
                  <button v-for="action in emptyCopy.actions" :key="action.id" type="button" class="purchase-btn purchase-btn-outline" @click="runEmptyAction(action.id)">{{ action.label }}</button>
                </template>
              </EmptyState>
            </div>
            <div class="catalog213-pagination"><nav v-if="hasCatalogSnapshot&&filtered.length&&totalPages>1" class="catalog-pagination" aria-label="Phân trang sản phẩm">
                <span class="catalog-page-summary"
                  >{{ start }}–{{ end }} / {{ filtered.length }}</span
                >
                <div class="catalog-page-controls">
                  <button
                    class="catalog-page-btn catalog-page-arrow"
                    aria-label="Trang trước"
                    :disabled="catalog.page === 1"
                    @click="goToPage(catalog.page-1)"
                  >
                    ‹</button
                  ><template v-for="n in pages" :key="n">
                    <button v-if="typeof n==='number'" class="catalog-page-btn" :class="{active:catalog.page===n}" :aria-current="catalog.page===n?'page':undefined" :aria-label="'Trang '+n" @click="goToPage(n)">{{n}}</button>
                    <span v-else class="catalog29-ellipsis" aria-hidden="true">…</span>
                  </template><button
                    class="catalog-page-btn catalog-page-arrow"
                    aria-label="Trang sau"
                    :disabled="catalog.page === totalPages"
                    @click="goToPage(catalog.page+1)"
                  >
                    ›
                  </button>
                </div>
              </nav></div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
