<script setup lang="ts">
import { computed, watch, ref, nextTick } from "vue";
import { SlidersHorizontal, X, ShoppingCart, ArrowRight, Check } from "@lucide/vue";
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
import DopSelect from "../components/common/DopSelect.vue";
import EmptyState from "../components/common/EmptyState.vue";
import ProductGrid from "../components/ProductGrid.vue";
import { cartCount, commerce } from "../stores/commerce";
import { catalogBasketSummary } from "../utils/cartTotals";
import { formatMoney } from "../utils/formatMoney";
import { DEFAULT_FILTERS, PAGE_SIZE, clampPage, pageWindow, catalogPriceOptions, readCatalogQuery, writeCatalogQuery, type CatalogFilters } from "../utils/catalogNavigation";

import { actions } from "../runtime/storefront";
const catList = categories;
const route=useRoute(),router=useRouter();
const mobileFiltersOpen=ref(false);
const filterToggle=ref<HTMLButtonElement|null>(null);
async function closeFilters(){if(!mobileFiltersOpen.value)return;mobileFiltersOpen.value=false;await nextTick();filterToggle.value?.focus({preventScroll:true});}
const activeFilterCount=computed(()=>Number(catalog.quick!=='all')+Number(!!catalog.brand)+Number(!!catalog.maxPrice)+Number(catalog.inStock||catalog.outOfStock));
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
function clearFilters(){void navigate({...DEFAULT_FILTERS,category:isComboView.value?"combo":"all"});}
async function goToPage(page:number){
  if(page===catalog.page)return;
  await navigate({page},true);
  await nextTick();
  resultsHeading.value?.focus({preventScroll:true});
  resultsHeading.value?.scrollIntoView({block:'start',behavior:'instant'});
}
const isComboView=computed(()=>catalog.category==='combo');
const basket=computed(()=>catalogBasketSummary(commerce.cart,products));
const quick = [
  { id: "all", name: "Mọi trạng thái" },
  { id: "new", name: "Hàng mới về" },
  { id: "sale", name: "Đang giảm giá" },
  { id: "featured", name: "Nổi bật" },
];
const activeChips=computed(()=>{
  const list:{key:keyof CatalogFilters;label:string;reset:Partial<CatalogFilters>}[]=[];
  if(catalog.query)list.push({key:'query',label:'“'+catalog.query+'”',reset:{query:''}});
  if(catalog.category!=='all'&&!isComboView.value)list.push({key:'category',label:categories.find(c=>c.id===catalog.category)?.name??catalog.category,reset:{category:'all'}});
  if(catalog.quick!=='all')list.push({key:'quick',label:quick.find(q=>q.id===catalog.quick)?.name??catalog.quick,reset:{quick:'all'}});
  if(catalog.brand)list.push({key:'brand',label:catalog.brand,reset:{brand:''}});
  if(catalog.maxPrice)list.push({key:'maxPrice',label:'Đến '+formatMoney(catalog.maxPrice),reset:{maxPrice:0}});
  if(catalog.inStock)list.push({key:'inStock',label:'Còn hàng',reset:{inStock:false,outOfStock:false}});
  if(catalog.outOfStock)list.push({key:'outOfStock',label:'Hết hàng',reset:{inStock:false,outOfStock:false}});
  return list;
});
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
    aria-label="Tất cả sản phẩm DOP Mart"
  >
    <div class="container">
      <nav class="catalog-breadcrumb" aria-label="Đường dẫn">
        <RouterLink to="/">Trang chủ</RouterLink><span aria-hidden="true">›</span><span aria-current="page">{{ isComboView ? "Combo" : "Sản phẩm" }}</span>
      </nav>
      <div class="catalog-layout">
        <aside class="catalog-sidebar" aria-label="Danh mục và bộ lọc sản phẩm">
          <div class="catalog-side-group">
            <h2 class="catalog-side-heading">Danh mục sản phẩm</h2>
            <button class="catalog-mchip" :class="{active:catalog.category==='all'}" :aria-pressed="catalog.category==='all'" @click="category('all')"><span>Tất cả sản phẩm</span><span class="catalog-count">{{count('all')}}</span></button>
              <button
                v-for="c in catList"
                :key="c.id"
                class="catalog-mchip"
                :class="{ active: catalog.category === c.id }"
                :aria-pressed="catalog.category === c.id"
                @click="category(c.id, true)"
              >
              <span>{{ c.name }}</span
              ><span class="catalog-count">{{ count(c.id) }}</span>
            </button>
          </div>
          <div class="catalog-side-group">
            <h2 class="catalog-side-heading">Bộ lọc nhanh</h2>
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
              <p class="catalog29-kicker">DOP MART · CỬA HÀNG</p>
              <h1>{{ catalog.query ? `Kết quả cho “${catalog.query}”` : (isComboView ? 'Tất cả Combo' : (categories.find(c=>c.id===catalog.category)?.name || 'Tất cả sản phẩm')) }}</h1>
              <p class="catalog-result-meta" aria-live="polite">{{ initialLoading ? 'Đang tải sản phẩm…' : error && !hasCatalogSnapshot ? 'Chưa tải được sản phẩm' : filtered.length ? `Hiển thị ${start}–${end} trong ${filtered.length} sản phẩm` : 'Không có sản phẩm phù hợp' }}</p>
              <span v-if="refreshing" class="commerce214-refresh-label" role="status">Đang cập nhật…</span>
            </div>
          <nav class="catalog-mobile-pills" aria-label="Danh mục sản phẩm">
            <button class="catalog-mchip" :class="{active:catalog.category==='all'}" :aria-pressed="catalog.category==='all'" @click="category('all')">Tất cả</button>
            <button v-for="c in catList" :key="c.id" class="catalog-mchip" :class="{active:catalog.category===c.id}" :aria-pressed="catalog.category===c.id" @click="category(c.id,true)">{{c.name}}</button>
          </nav>
          <p v-if="approximate" class="commerce28-match-note">Bao gồm kết quả gần đúng theo từ khóa của bạn.</p>
          <div class="catalog-controls-row">
            <button ref="filterToggle" type="button" class="catalog-filter-toggle" :aria-expanded="mobileFiltersOpen" aria-controls="catalog-filter-panel" @click="mobileFiltersOpen=!mobileFiltersOpen"><SlidersHorizontal :size="17" aria-hidden="true"/> Bộ lọc <span v-if="activeFilterCount" class="catalog-filter-count">{{activeFilterCount}}</span></button>
          <div id="catalog-filter-panel" class="catalog-extra-filters" :class="{'mobile-open':mobileFiltersOpen}" @keydown.esc="closeFilters">
              <DopSelect class="catalog-mobile-quick" label="Trạng thái" :model-value="catalog.quick" :options="quick.map(q=>({value:q.id,label:q.name}))" @change="changeFilter({quick:String($event)})"/>
<DopSelect label="Thương hiệu" :model-value="catalog.brand" :options="[{value:'',label:'Tất cả'},...brands.map(b=>({value:b,label:b}))]" @change="changeFilter({brand:String($event)})"/>
<DopSelect label="Khoảng giá" :model-value="catalog.maxPrice" :options="[{value:0,label:'Mọi mức giá'},...priceOptions.map(p=>({value:p,label:'Đến '+formatMoney(p)}))]" @change="changeFilter({maxPrice:Number($event)})"/>
<DopSelect label="Tình trạng hàng" :model-value="catalog.inStock?'in':catalog.outOfStock?'out':'all'" :options="[{value:'all',label:'Tất cả'},{value:'in',label:'Còn hàng'},{value:'out',label:'Hết hàng'}]" @change="changeFilter({inStock:$event==='in',outOfStock:$event==='out'})"/>
<button type="button" class="purchase-btn purchase-btn-primary commerce225-filter-done" @click="closeFilters"><Check :size="17" aria-hidden="true"/> Xem {{filtered.length}} sản phẩm</button>
            </div>
            <DopSelect class="catalog-sort-wrap" label="Sắp xếp" :model-value="catalog.sort" :options="[{value:'popular',label:catalog.query.trim()?'Phù hợp nhất':'Nổi bật'},{value:'new',label:'Hàng mới về'},{value:'price-asc',label:'Giá thấp đến cao'},{value:'price-desc',label:'Giá cao đến thấp'},{value:'discount-desc',label:'Ưu đãi cao nhất'}]" @change="changeFilter({sort:String($event)})"/>
          </div>
          <div v-if="activeChips.length" class="catalog213-filter-slot"><div class="catalog29-active" aria-label="Bộ lọc đang áp dụng">
            <span class="catalog29-active-label">Đang lọc</span>
            <button v-for="chip in activeChips" :key="chip.key" type="button" class="catalog29-chip" :aria-label="'Bỏ lọc '+chip.label" @click="navigate(chip.reset)"><span>{{chip.label}}</span><X :size="14" aria-hidden="true"/></button>
            <button type="button" class="catalog29-clear" @click="clearFilters">Xóa tất cả</button>
          </div>
          
          </div>
          </div>
          <div v-if="cartCount" class="catalog29-basket commerce219-basket" :data-empty="!cartCount" aria-label="Giỏ hàng hiện tại">
            <span class="catalog29-basket-icon"><ShoppingCart :size="20" aria-hidden="true"/></span>
            <div class="catalog29-basket-copy" aria-live="polite"><strong>{{cartCount ? cartCount+' món trong giỏ' : 'Giỏ hàng của bạn'}}</strong><span>{{!cartCount?'Chưa có sản phẩm':!basket.reviewRequired?'Tạm tính '+formatMoney(basket.subtotal):'Xem giỏ để kiểm tra số lượng và giá'}}</span></div>
            <RouterLink class="catalog29-basket-link" to="/cart">Xem giỏ <ArrowRight :size="16" aria-hidden="true"/></RouterLink>
          </div>
          <div class="catalog213-results" :aria-busy="loading"><p v-if="error&&hasCatalogSnapshot" class="commerce214-stale" role="status">Chưa cập nhật được dữ liệu mới. Bạn đang xem dữ liệu gần nhất. <button class="purchase-text-link" @click="loadProducts">Thử lại</button></p><div v-if="initialLoading" class="product-grid" aria-busy="true"><ProductGrid :items="[]" loading :skeleton-count="8"/></div>
          <EmptyState v-else-if="error&&!hasCatalogSnapshot" variant="error" title="Chưa tải được sản phẩm" message="Kiểm tra kết nối và thử lại." action-label="Thử lại" @action="loadProducts"/>
          <div v-else-if="filtered.length" class="product-grid">
              <ProductGrid
                :items="pageItems" :eager-count="4"
                @wish="actions.toggleWish"
              />
            </div>
            <EmptyState v-else variant="search" title="Chưa tìm thấy sản phẩm" message="Thử chọn danh mục hoặc bộ lọc khác."  :action-label="isComboView ? 'Xóa bộ lọc combo' : 'Xem toàn bộ sản phẩm'" @action="clearFilters"/>
          </div>
          <div v-if="hasCatalogSnapshot&&filtered.length&&totalPages>1" class="catalog213-pagination"><nav class="catalog-pagination" aria-label="Phân trang sản phẩm">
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
  </section>
</template>

<style scoped>
.catalog-heading-group,.catalog-main,.catalog-controls-row{min-width:0}
.catalog-heading-group h1,.catalog29-chip span{overflow-wrap:anywhere}
.catalog29-chip{max-width:100%}
.catalog29-chip svg{flex:none}
.catalog213-pagination{margin-top:var(--commerce-section-gap)}
@media(max-width:767px){.catalog29-active{gap:6px;flex-wrap:wrap}.catalog29-chip,.catalog29-clear{min-height:var(--commerce-touch)}}
.catalog-controls-row .catalog-sort-wrap{display:grid;min-width:0;width:100%;align-items:stretch;white-space:normal}
.catalog-controls-row .catalog-sort-wrap :deep(.dop-select-label){display:block}
@media(min-width:768px){
#catalog-view .catalog-toolbar-surface{display:flex!important;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:12px}
#catalog-view .catalog-heading-group{flex:1 1 180px;min-width:0}
#catalog-view .catalog-controls-row{display:grid!important;grid-template-columns:minmax(0,3fr) minmax(0,1fr);align-items:end;gap:8px;width:min(100%,600px);max-width:100%;min-width:0;flex:0 1 600px;margin-left:auto}
#catalog-view .catalog-controls-row :deep(.dop-select){display:grid;grid-template-columns:minmax(0,1fr);gap:5px}
#catalog-view .catalog-controls-row :deep(.dop-select-label){display:block;white-space:nowrap}
#catalog-view .catalog-controls-row :deep(.dop-select-trigger){min-height:44px}
#catalog-view .catalog213-filter-slot,#catalog-view .commerce28-match-note{flex:0 0 100%}
#catalog-view .catalog-mobile-pills{display:none}
@media(min-width:768px) and (max-width:1100px){#catalog-view .catalog-controls-row{flex-basis: min(100%,560px);width:min(100%,560px)}}
#catalog-view .catalog-extra-filters{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));align-items:end;gap:10px;width:100%;min-width:0}
#catalog-view .catalog-extra-filters :deep(.dop-select){width:100%;min-width:0;max-width:none}
#catalog-view .catalog-extra-filters :deep(.catalog-mobile-quick),#catalog-view .catalog-filter-toggle,#catalog-view .commerce225-filter-done{display:none!important}
}
@media(max-width:767px){#catalog-view .catalog-controls-row .catalog-sort-wrap{width:auto;min-width:138px;max-width:50%}}
.catalog-controls-row .catalog-sort-wrap :deep(.dop-select-list){left:auto;right:0}.catalog-toolbar-surface,.catalog-controls-row,.catalog-extra-filters{overflow:visible}.catalog-extra-filters :deep(.dop-select){min-width:0}@media(min-width:768px){.catalog-extra-filters :deep(.catalog-mobile-quick){display:none}}@media(max-width:767px){.catalog-extra-filters :deep(.dop-select-list){width:100%;max-width:100%}}
</style>
