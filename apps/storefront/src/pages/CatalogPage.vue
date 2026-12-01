<script setup lang="ts">
import { computed } from "vue";
import {
  catalog,
  filtered,
  totalPages,
  pageItems,
  resetCatalog,
} from "../stores/catalog";
import { PRODUCTS, CATEGORIES } from "../data/mockData";
import ProductGrid from "../components/ProductGrid.vue";
import { actions } from "../runtime/storefront";
const categories = [{ id: "all", name: "Tất cả sản phẩm" }, ...CATEGORIES];
const quick = [
  { id: "all", name: "Tất cả sản phẩm" },
  { id: "new", name: "✨ Hàng mới về" },
  { id: "sale", name: "🔥 Đang giảm giá" },
  { id: "featured", name: "Nổi bật" },
];
const start = computed(() =>
  filtered.value.length ? (catalog.page - 1) * 8 + 1 : 0,
);
const end = computed(() => Math.min(catalog.page * 8, filtered.value.length));
function category(id: string, toggle = false) {
  catalog.category = toggle && catalog.category === id ? "all" : id;
  catalog.page = 1;
}
function filter(id: string, toggle = false) {
  catalog.quick = toggle && catalog.quick === id ? "all" : id;
  catalog.page = 1;
}
function count(id: string) {
  return id === "all"
    ? PRODUCTS.length
    : PRODUCTS.filter((p) => p.category === id).length;
}
</script>
<template>
  <section
    id="catalog-view"
    class="catalog-view active"
    aria-label="Tất cả sản phẩm DOP Mart"
  >
    <div class="container">
      <div class="pdp-breadcrumb">
        <button @click="actions.switchView('storefront')">Trang chủ</button
        ><span>›</span><strong>Tất cả sản phẩm</strong>
      </div>
      <div class="catalog-layout">
        <aside class="catalog-sidebar">
          <div class="catalog-side-group">
            <div class="catalog-side-heading">Danh mục sản phẩm</div>
            <button
              v-for="c in categories"
              :key="c.id"
              class="catalog-cat-btn"
              :class="{ active: catalog.category === c.id }"
              @click="category(c.id)"
            >
              <span>{{ c.name }}</span
              ><span class="catalog-count">{{ count(c.id) }}</span>
            </button>
          </div>
          <div class="catalog-side-group">
            <div class="catalog-side-heading">Bộ lọc nhanh</div>
            <button
              v-for="q in quick"
              :key="q.id"
              class="catalog-cat-btn"
              :class="{ active: catalog.quick === q.id }"
              @click="filter(q.id)"
            >
              {{ q.name }}
            </button>
          </div>
        </aside>
        <div class="catalog-main">
          <div class="catalog-toolbar">
            <div class="catalog-heading-group">
              <h1 class="catalog-h1">Sản phẩm DOP Mart</h1>
              <div class="catalog-result-meta">
                {{
                  filtered.length
                    ? `Đang hiển thị ${start}–${end} trong ${filtered.length} sản phẩm`
                    : "Không có sản phẩm phù hợp"
                }}
              </div>
            </div>
            <label class="catalog-sort-wrap"
              ><span>Sắp xếp</span
              ><select
                v-model="catalog.sort"
                class="orders-filter-select catalog-sort-select"
                @change="catalog.page = 1"
              >
                <option value="popular">Phổ biến nhất</option>
                <option value="price-asc">Giá thấp đến cao</option>
                <option value="price-desc">Giá cao đến thấp</option>
              </select></label
            >
          </div>
          <div class="catalog-mobile-pills">
            <button
              class="catalog-mchip"
              :class="{
                active: catalog.category === 'all' && catalog.quick === 'all',
              }"
              @click="resetCatalog"
            >
              Tất cả ({{ PRODUCTS.length }})</button
            ><button
              v-for="q in quick.slice(1)"
              :key="q.id"
              class="catalog-mchip"
              :class="{ 'quick-active': catalog.quick === q.id }"
              @click="filter(q.id, true)"
            >
              {{ q.name }}</button
            ><button
              v-for="c in CATEGORIES"
              :key="c.id"
              class="catalog-mchip"
              :class="{ active: catalog.category === c.id }"
              @click="category(c.id, true)"
            >
              {{ c.name }}
            </button>
          </div>
          <template v-if="filtered.length"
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
            <span class="catalog-empty-icon">🛍️</span
            ><strong>Chưa tìm thấy sản phẩm</strong>
            <p class="catalog-empty-dek">Thử chọn danh mục hoặc bộ lọc khác.</p>
            <button class="btn-pill-primary" @click="resetCatalog">
              Xem toàn bộ sản phẩm
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
