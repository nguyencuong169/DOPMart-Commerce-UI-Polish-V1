<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { ChevronDown, ChevronUp, Plus, SlidersHorizontal, UsersRound, X } from '@lucide/vue';
import { availableBrands, catalog, categories, comboComponents, error, filtered, hasCatalogSnapshot, initialLoading, productDisplayNames } from '../../stores/catalog';
import { commerce } from '../../stores/commerce';
import { actions } from '../../runtime/storefront';
import { DEFAULT_FILTERS, readCatalogQuery, writeCatalogQuery, type CatalogFilters } from '../../utils/catalogNavigation';
import { formatMoney } from '../../utils/formatMoney';
import { stockLimit } from '../../utils/guestCart';
import type { Product } from '../../types';
import ProductPackshot from '../common/ProductPackshot.vue';

defineEmits<{ retry: [] }>();
const route = useRoute();
const router = useRouter();
const grid = ref<HTMLElement>();
const dialog = ref<HTMLDialogElement>();
const filters = computed(() => readCatalogQuery(route.query));
const draft = ref<CatalogFilters>({ ...DEFAULT_FILTERS });
const batchSize = ref(8);
const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / batchSize.value)));
const page = computed(() => Math.min(filters.value.page, pageCount.value));
const visible = computed(() => filtered.value.slice((page.value - 1) * batchSize.value, page.value * batchSize.value));
const activeCategory = computed(() => categories.find(c => c.id === filters.value.category)?.name);
const headline = computed(() => filters.value.query ? `Kết quả cho “${filters.value.query}”` : activeCategory.value ?? 'Chọn món yêu thích.');
const activeCount = computed(() => Number(!!filters.value.brand) + Number(!!filters.value.maxPrice)
  + Number(filters.value.inStock || filters.value.outOfStock) + Number(filters.value.quick !== 'all') + Number(filters.value.sort !== 'popular'));
const adding = ref<string | null>(null);
const notice = ref('');
const hasFailure = computed(() => Boolean(error.value) && !hasCatalogSnapshot.value);
const stockChoice = computed({
  get: () => draft.value.inStock ? 'available' : draft.value.outOfStock ? 'sold' : '',
  set: value => { draft.value.inStock = value === 'available'; draft.value.outOfStock = value === 'sold'; },
});
watch(filters, (value) => Object.assign(catalog, value), { immediate: true, flush: 'sync' });

function go(next: Partial<CatalogFilters>, replace = false) {
  const destination = { name: 'catalog', query: writeCatalogQuery({ ...filters.value, page: 1, ...next }) };
  return replace ? router.replace(destination) : router.push(destination);
}
function reset() { return router.push({ name: 'catalog' }); }
function selectCategory(category: string) { void go({ category }); }
function viewportSize() { return innerWidth <= 700 ? (innerHeight < 680 ? 4 : 6) : innerWidth <= 1050 ? 6 : 8; }
function updateSize() {
  const size = viewportSize();
  if (batchSize.value === size) return;
  const first = (page.value - 1) * batchSize.value;
  batchSize.value = size;
  if (first > 0 && hasCatalogSnapshot.value) void go({ page: Math.floor(first / size) + 1 }, true);
}
async function turn(delta: number, event?: MouseEvent) {
  const next = page.value + delta;
  if (next < 1 || next > pageCount.value) return;
  await go({ page: next });
  if (event?.detail === 0) {
    await nextTick();
    grid.value?.querySelector<HTMLAnchorElement>('a')?.focus({ preventScroll: true });
  }
}
watch([pageCount, initialLoading, hasCatalogSnapshot], ([total, busy, hasData]) => {
  if (hasData && !busy && !error.value && filters.value.page > total) void go({ page: total }, true);
});
onMounted(() => {
  batchSize.value = viewportSize();
  addEventListener('resize', updateSize, { passive: true });
});
onBeforeUnmount(() => removeEventListener('resize', updateSize));

async function openFilters() {
  draft.value = { ...filters.value };
  await nextTick();
  dialog.value?.showModal();
}
function closeDialog() { dialog.value?.close(); }
function applyFilters() { closeDialog(); void go({ ...draft.value, page: 1 }); }
function resetFilters() {
  closeDialog();
  void go({ ...DEFAULT_FILTERS, category: filters.value.category, query: filters.value.query });
}
function atLimit(product: Product) {
  return (commerce.cart.find(line => line.id === product.id)?.qty ?? 0) >= stockLimit(product);
}
async function add(product: Product) {
  if (adding.value || atLimit(product)) return;
  adding.value = product.id;
  notice.value = '';
  try {
    if (await actions.addToCart(product.id)) notice.value = `Đã thêm ${productDisplayNames.value.get(product.id) ?? product.name} vào giỏ.`;
  } finally { adding.value = null; }
}
let touchStart: { x: number; y: number } | null = null;
function startSwipe(event: TouchEvent) {
  const point = event.touches.length === 1 ? event.touches[0] : undefined;
  touchStart = point ? { x: point.clientX, y: point.clientY } : null;
}
function endSwipe(event: TouchEvent) {
  const origin = touchStart;
  touchStart = null;
  const point = event.changedTouches[0];
  if (!origin || !point) return;
  const dx = point.clientX - origin.x, dy = point.clientY - origin.y;
  if (Math.abs(dx) > 56 && Math.abs(dx) > 1.55 * Math.abs(dy)) void turn(dx < 0 ? 1 : -1);
}
</script>

<template>
    <main id="dop-shop-products" class="dop-shop-main">
      <div class="dop-shop-heading">
        <div><p>Bộ sưu tập văn phòng</p><h1 tabindex="-1">{{ headline }}</h1></div>
        <button type="button" class="dop-shop-filter-button" aria-label="Bộ lọc" @click="openFilters"><SlidersHorizontal :size="16" aria-hidden="true" /> <span>Bộ lọc</span><b v-if="activeCount">{{ activeCount }}</b></button>
      </div>
      <div class="dop-shop-toolbar" role="group" aria-label="Danh mục sản phẩm">
        <button type="button" :aria-pressed="filters.category === 'all'" @click="selectCategory('all')">Tất cả</button>
        <button v-for="category in categories" :key="category.id" type="button" :aria-pressed="filters.category === category.id"
          @click="selectCategory(category.id)">{{ category.name }}</button>
      </div>

      <div v-if="hasFailure" class="dop-shop-state" role="alert">
        <strong>Chưa tải được sản phẩm.</strong><span>Kiểm tra kết nối rồi thử lại.</span>
        <button type="button" class="dop-shop-pill" @click="$emit('retry')">Thử lại</button>
      </div>
      <div v-else-if="initialLoading" class="dop-shop-state" role="status">Đang tải sản phẩm…</div>
      <div v-else-if="!visible.length" class="dop-shop-state">
        <strong>Chưa tìm thấy sản phẩm.</strong><button type="button" class="dop-shop-pill" @click="reset">Xem tất cả</button>
      </div>
      <div v-else class="dop-shop-results">
        <p v-if="error" class="dop-shop-stale" role="status">Đang dùng danh mục đã tải. <button type="button" @click="$emit('retry')">Thử lại</button></p>
        <ul ref="grid" class="dop-shop-grid" aria-label="Danh sách sản phẩm" @touchstart.passive="startSwipe" @touchend.passive="endSwipe">
          <li v-for="(product,index) in visible" :key="product.id" class="dop-shop-card">
            <RouterLink class="dop-shop-tile" :to="{ name: 'pdp', query: { id: product.id } }" :title="product.name" :aria-label="product.name">
              <span class="dop-shop-art">
                <span v-if="comboComponents.get(product.id)?.length" class="dop-shop-combo">
                  <ProductPackshot v-for="item in comboComponents.get(product.id)?.slice(0,4)" :key="item.id" :product="item" alt="" :eager="index < 4" />
                </span>
                <ProductPackshot v-else :product="product" alt="" :eager="index < 4" :priority="index === 0 && page === 1" />
              </span>
              <strong>{{ productDisplayNames.get(product.id) ?? product.name }}</strong>
            </RouterLink>
            <div class="dop-shop-buy">
              <span><strong>{{ formatMoney(product.price) }}</strong><del v-if="product.oldPrice && product.oldPrice > product.price">{{ formatMoney(product.oldPrice) }}</del></span>
              <small v-if="stockLimit(product) === 0">Hết hàng</small>
              <button v-else type="button" class="dop-shop-add" :aria-label="'Thêm ' + product.name + ' vào giỏ'" :disabled="adding !== null || atLimit(product)" @click="add(product)">
                <Plus :size="17" aria-hidden="true" />
              </button>
            </div>
          </li>
        </ul>
        <nav v-if="pageCount > 1" class="dop-shop-rail" aria-label="Trang sản phẩm">
          <button type="button" class="dop-shop-icon" aria-label="Trang trước" :disabled="page === 1" @click="turn(-1, $event)"><ChevronUp :size="19" aria-hidden="true" /></button>
          <span class="dop-shop-line" aria-hidden="true"><i :style="{ height: (page / pageCount * 100) + '%' }"></i></span>
          <span aria-live="polite">{{ page }}/{{ pageCount }}</span>
          <button type="button" class="dop-shop-icon" aria-label="Trang sau" :disabled="page === pageCount" @click="turn(1, $event)"><ChevronDown :size="19" aria-hidden="true" /></button>
        </nav>
      </div>

      <div class="dop-shop-foot">
        <span>{{ filtered.length }} sản phẩm</span>
        <RouterLink :to="{ name: 'cart', hash: '#cart-group-order' }"><UsersRound :size="17" aria-hidden="true" /> Đặt nhóm</RouterLink>
      </div>
      <p class="dop-shop-sr" aria-live="polite">{{ notice }}</p>
    </main>

    <dialog ref="dialog" class="dop-shop-dialog" aria-labelledby="dop-shop-dialog-title" @click.self="closeDialog">
      <div class="dop-shop-dialog-inner">
        <header><h2 id="dop-shop-dialog-title">Bộ lọc</h2>
          <button type="button" class="dop-shop-icon" aria-label="Đóng" @click="closeDialog"><X :size="21" aria-hidden="true" /></button></header>
        <form class="dop-shop-form" @submit.prevent="applyFilters">
          <label>Thương hiệu<select v-model="draft.brand"><option value="">Tất cả</option><option v-for="brand in availableBrands" :key="brand" :value="brand">{{ brand }}</option></select></label>
          <label>Giá tối đa<input v-model.number="draft.maxPrice" type="number" min="0" step="100" /></label>
          <label>Tồn kho<select v-model="stockChoice"><option value="">Tất cả</option><option value="available">Còn hàng</option><option value="sold">Hết hàng</option></select></label>
          <label>Nhóm lọc<select v-model="draft.quick"><option value="all">Tất cả</option><option value="featured">Nổi bật</option><option value="new">Mới</option><option value="sale">Giảm giá</option></select></label>
          <label>Sắp xếp<select v-model="draft.sort"><option value="popular">Phù hợp</option><option value="price-asc">Giá thấp đến cao</option><option value="price-desc">Giá cao đến thấp</option><option value="new">Mới nhất</option><option value="discount-desc">Giảm nhiều nhất</option></select></label>
          <div class="dop-shop-form-actions"><button type="button" class="dop-shop-pill" @click="resetFilters">Đặt lại</button><button type="submit" class="dop-shop-pill">Áp dụng</button></div>
        </form>
      </div>
    </dialog>
</template>
