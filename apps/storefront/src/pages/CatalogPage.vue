<script setup lang="ts">
import { computed, watch, ref } from "vue";
import { SlidersHorizontal } from "@lucide/vue";
import {
  catalog,
  filtered,
  matchingProducts,
  matchesCategory,
  loading, error, loadProducts,
  totalPages,
  pageItems,
  resetCatalog,
  categories,
  products,
  loadCategories,
} from "../stores/catalog";
import { useRoute, useRouter } from "vue-router";
import ProductGrid from "../components/ProductGrid.vue";

import { actions } from "../runtime/storefront";
const catList = categories;
const route=useRoute(),router=useRouter();
const mobileFiltersOpen=ref(false);
const activeFilterCount=computed(()=>Number(catalog.quick!=='all')+Number(!!catalog.brand)+Number(!!catalog.maxPrice)+Number(catalog.inStock));
const brands=computed(()=>[...new Set(products.map(p=>p.brand).filter(Boolean))].sort());
watch(()=>route.fullPath,()=>{
  catalog.category=typeof route.query.category==='string'?route.query.category:'all';
  catalog.quick=typeof route.query.quick==='string'?route.query.quick:'all';
  catalog.query=typeof route.query.q==='string'?route.query.q:'';
  catalog.brand=typeof route.query.brand==='string'?route.query.brand:'';
  catalog.maxPrice=Math.max(0,Number(route.query.maxPrice)||0);
  catalog.inStock=route.query.inStock==='1';
  catalog.sort=typeof route.query.sort==='string'?route.query.sort:'popular';
  catalog.page=1;
},{immediate:true});
function syncFilters(){
  void router.push({name:'catalog',query:{...(catalog.category!=='all'?{category:catalog.category}:{}),...(catalog.quick!=='all'?{quick:catalog.quick}:{}),...(catalog.query?{q:catalog.query}:{}),...(catalog.brand?{brand:catalog.brand}:{}),...(catalog.maxPrice?{maxPrice:catalog.maxPrice}:{}),...(catalog.inStock?{inStock:'1'}:{}),...(catalog.sort!=='popular'?{sort:catalog.sort}:{})}});
}
function clearFilters(){resetCatalog();catalog.sort='popular';syncFilters();}
function clearExtraFilters(){Object.assign(catalog,{quick:'all',brand:'',maxPrice:0,inStock:false,page:1});syncFilters();}

const quick = [
  { id: "all", name: "Mọi trạng thái" },
  { id: "new", name: "Hàng mới về" },
  { id: "sale", name: "Đang giảm giá" },
  { id: "featured", name: "Nổi bật" },
];
const start = computed(() =>
  filtered.value.length ? (catalog.page - 1) * 8 + 1 : 0,
);
const end = computed(() => Math.min(catalog.page * 8, filtered.value.length));
function category(id: string, toggle = false) {
  catalog.category = toggle && catalog.category === id ? "all" : id;
  catalog.page = 1;
  syncFilters();
}
function filter(id: string, toggle = false) {
  catalog.quick = toggle && catalog.quick === id ? "all" : id;
  catalog.page = 1;
  syncFilters();
}
function count(id: string) {
  return id === "all"
    ? matchingProducts.value.length
    : matchingProducts.value.filter((p) => matchesCategory(p, id)).length;
}
loadCategories();
loadProducts();
</script>
<template>
  <section
    id="catalog-view"
    class="catalog-view active"
    aria-label="Tất cả sản phẩm DOP Mart"
  >
    <div class="container">
      <nav class="catalog-breadcrumb" aria-label="Đường dẫn">
        <RouterLink to="/">Trang chủ</RouterLink><span aria-hidden="true">›</span><span aria-current="page">Sản phẩm</span>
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
        <div class="catalog-main">
            <div class="catalog-heading-group">
              <h1>{{ catalog.query ? `Kết quả cho “${catalog.query}”` : (categories.find(c=>c.id===catalog.category)?.name || 'Tất cả sản phẩm') }}</h1>
              <p class="catalog-result-meta" aria-live="polite">{{ loading ? 'Đang tải sản phẩm…' : error ? 'Chưa tải được sản phẩm' : filtered.length ? `Hiển thị ${start}–${end} trong ${filtered.length} sản phẩm` : 'Không có sản phẩm phù hợp' }}</p>
            </div>
          <nav class="catalog-mobile-pills" aria-label="Danh mục sản phẩm">
            <button class="catalog-mchip" :class="{active:catalog.category==='all'}" :aria-pressed="catalog.category==='all'" @click="category('all')">Tất cả</button>
            <button v-for="c in catList" :key="c.id" class="catalog-mchip" :class="{active:catalog.category===c.id}" :aria-pressed="catalog.category===c.id" @click="category(c.id,true)">{{c.name}}</button>
          </nav>
          <div class="catalog-controls-row">
            <button class="catalog-filter-toggle" :aria-expanded="mobileFiltersOpen" aria-controls="catalog-filter-panel" @click="mobileFiltersOpen=!mobileFiltersOpen"><SlidersHorizontal :size="17" aria-hidden="true"/> Bộ lọc <span v-if="activeFilterCount" class="catalog-filter-count">{{activeFilterCount}}</span></button>
            <label class="catalog-sort-wrap"
              ><span>Sắp xếp</span
              ><select
                v-model="catalog.sort"
                class="orders-filter-select catalog-sort-select"
                @change="syncFilters"
              >
                <option value="popular">Nổi bật</option>
                <option value="new">Hàng mới về</option>
                <option value="price-asc">Giá thấp đến cao</option>
                <option value="price-desc">Giá cao đến thấp</option>
              </select></label
            >
          </div>
          <div id="catalog-filter-panel" class="catalog-extra-filters" :class="{'mobile-open':mobileFiltersOpen}">
              <label class="catalog-mobile-quick">Trạng thái <select v-model="catalog.quick" @change="syncFilters"><option v-for="q in quick" :key="q.id" :value="q.id">{{q.name}}</option></select></label>
              <label>Thương hiệu <select v-model="catalog.brand" @change="syncFilters"><option value="">Tất cả</option><option v-for="b in brands" :key="b" :value="b">{{b}}</option></select></label>
              <label>Khoảng giá <select v-model.number="catalog.maxPrice" @change="syncFilters"><option :value="0">Mọi mức giá</option><option :value="15000">Đến 15.000đ</option><option :value="30000">Đến 30.000đ</option><option :value="50000">Đến 50.000đ</option></select></label>
              <label v-if="products.some(p=>p.inventory)" class="stock-filter"><input type="checkbox" v-model="catalog.inStock" @change="syncFilters"/> Còn hàng</label>
              <button v-if="activeFilterCount" class="inline-link catalog-reset-filters" @click="clearExtraFilters">Xóa bộ lọc</button>
            </div>
          <div v-if="loading" class="product-grid" aria-busy="true"><div v-for="n in 8" :key="n" class="shelf-skeleton skeleton-row"></div></div>
          <div v-else-if="error" class="commerce-load-error" role="alert">Không tải được sản phẩm. <button @click="loadProducts">Thử lại</button></div>
          <template v-else-if="filtered.length"
            ><div class="product-grid">
              <ProductGrid
                :items="pageItems"
                @open="actions.openDetail"
                @wish="actions.toggleWish"
                @add="actions.addToCart"
              />
            </div>
            <div class="catalog-pagination">
              <span class="catalog-page-summary"
                >{{ start }}–{{ end }} / {{ filtered.length }}</span
              >
              <div class="catalog-page-controls">
                <button
                  class="catalog-page-btn catalog-page-arrow"
                  aria-label="Trang trước"
                  :disabled="catalog.page === 1"
                  @click="catalog.page--"
                >
                  ‹</button
                ><button
                  v-for="n in totalPages"
                  :key="n"
                  class="catalog-page-btn"
                  :class="{ active: catalog.page === n }"
                  :aria-current="catalog.page === n ? 'page' : undefined"
                  @click="catalog.page = n"
                >
                  {{ n }}</button
                ><button
                  class="catalog-page-btn catalog-page-arrow"
                  aria-label="Trang sau"
                  :disabled="catalog.page === totalPages"
                  @click="catalog.page++"
                >
                  ›
                </button>
              </div>
            </div></template
          >
          <div v-else class="catalog-empty-state">
            <span class="catalog-empty-icon">
              <svg
                viewBox="0 0 24 24"
                width="40"
                height="40"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <path
                  d="M17 16V8a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2z"
                />
                <path d="M17 16H7" />
                <path d="M7 20h10a2 2 0 0 0 2-2v-4a2 2 0 0 0-2-2h-1" />
                <path d="M5 8l2 2M12 10l2 2M14 14l2 2" />
              </svg> </span
            ><strong>Chưa tìm thấy sản phẩm</strong>
            <p class="catalog-empty-dek">Thử chọn danh mục hoặc bộ lọc khác.</p>
            <button class="btn-pill-primary" @click="clearFilters">
              Xem toàn bộ sản phẩm
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
