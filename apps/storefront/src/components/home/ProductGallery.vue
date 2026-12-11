<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { ChevronDown, ChevronUp } from '@lucide/vue';
import { categories, comboComponents, matchesCategory, products } from '../../stores/catalog';
import { stockLimit } from '../../utils/guestCart';
import EmptyState from '../common/EmptyState.vue';
import ProductArtworkImage from '../common/ProductArtworkImage.vue';
import ComboArtwork from '../common/ComboArtwork.vue';
import PriceDisplay from '../common/PriceDisplay.vue';

const props = defineProps<{ loading: boolean; failed: boolean }>();
const route = useRoute();
const router = useRouter();
const gallery = ref<HTMLElement>();
const category = computed(() => typeof route.query.gallery === 'string' ? route.query.gallery : 'all');
const items = computed(() => products.filter(product => matchesCategory(product, category.value)));
const batchSize = ref(8);
const requestedPage = computed(() => {
  const value = Number(route.query.galleryPage ?? 1);
  return Number.isSafeInteger(value) && value > 0 ? value : 1;
});
const pageCount = computed(() => Math.max(1, Math.ceil(items.value.length / batchSize.value)));
const page = computed(() => Math.min(requestedPage.value, pageCount.value));
const visible = computed(() => items.value.slice((page.value - 1) * batchSize.value, page.value * batchSize.value));
let lastPageAction = 0;
function updateGallery(id: string, target: number) {
  const query = { ...route.query };
  if (id === 'all') delete query.gallery;
  else query.gallery = id;
  if (target > 1) query.galleryPage = String(target);
  else delete query.galleryPage;
  return router.replace({ name: 'storefront', query });
}
function updateSize() {
  const size = window.innerWidth <= 700 ? (window.innerHeight < 680 ? 4 : 6) : window.innerWidth <= 1050 ? 6 : 8;
  if (batchSize.value === size) return;
  const index = (page.value - 1) * batchSize.value;
  batchSize.value = size;
  if (index > 0) void updateGallery(category.value, Math.floor(index / size) + 1);
}
async function turn(delta: number, event: MouseEvent) {
  const target = page.value + delta;
  if (target < 1 || target > pageCount.value) return;
  const action = ++lastPageAction;
  await updateGallery(category.value, target);
  if (event.detail === 0 && action === lastPageAction) {
    await nextTick();
    gallery.value?.querySelector<HTMLAnchorElement>('a')?.focus({ preventScroll: true });
  }
}
watch([pageCount, () => props.loading], ([total, loading]) => {
  if (!loading && !props.failed && requestedPage.value > total) void updateGallery(category.value, total);
});
onMounted(() => {
  updateSize();
  window.addEventListener('resize', updateSize, { passive: true });
});
onBeforeUnmount(() => window.removeEventListener('resize', updateSize));
</script>

<template>
  <section class="dop-gallery" aria-labelledby="dop-gallery-title">
    <div class="container dop-gallery-inner">
      <div class="dop-gallery-heading">
        <div>
          <p class="dop-gallery-kicker">Small money — Big Happy</p>
          <h1 id="dop-gallery-title">Chọn món yêu thích.</h1>
        </div>
        <RouterLink class="dop-gallery-all" :to="{ name: 'catalog', query: category === 'all' ? {} : { category } }">Xem danh mục</RouterLink>
      </div>
      <div class="dop-gallery-filters" role="group" aria-label="Lọc theo danh mục">
        <button type="button" :aria-pressed="category === 'all'" @click="updateGallery('all', 1)">Tất cả</button>
        <button v-for="item in categories" :key="item.id" type="button" :aria-pressed="category === item.id" @click="updateGallery(item.id, 1)">{{ item.name }}</button>
      </div>
      <p v-if="loading" role="status" class="dop-gallery-state">Đang tải danh mục…</p>
      <div v-else-if="visible.length" class="dop-gallery-body">
        <ul ref="gallery" class="dop-gallery-grid" aria-label="Sản phẩm">
          <li v-for="item in visible" :key="item.id">
            <RouterLink class="dop-gallery-tile" :to="{ name: 'pdp', query: { id: item.id } }">
              <span class="dop-gallery-art">
                <ComboArtwork v-if="comboComponents.get(item.id)?.length" :items="comboComponents.get(item.id) ?? []" />
                <ProductArtworkImage v-else :product="item" alt="" />
              </span>
              <strong>{{ item.name }}</strong>
              <PriceDisplay :price="item.price" :old-price="item.oldPrice" />
              <small>{{ stockLimit(item) > 0 ? 'Còn hàng' : 'Hết hàng' }}</small>
            </RouterLink>
          </li>
        </ul>
        <nav v-if="pageCount > 1" class="dop-gallery-pager" aria-label="Trang sản phẩm">
          <button type="button" aria-label="Trang sản phẩm trước" :disabled="page === 1" @click="turn(-1, $event)"><ChevronUp :size="20" aria-hidden="true" /></button>
          <span aria-live="polite">{{ page }} / {{ pageCount }}</span>
          <button type="button" aria-label="Trang sản phẩm sau" :disabled="page === pageCount" @click="turn(1, $event)"><ChevronDown :size="20" aria-hidden="true" /></button>
        </nav>
      </div>
      <EmptyState v-else-if="!failed" variant="search" title="Chưa có sản phẩm trong danh mục" message="Thử chọn một danh mục khác." action-label="Xem tất cả" @action="updateGallery('all', 1)" />
    </div>
  </section>
</template>

<style scoped>
.dop-gallery {
  background: radial-gradient(ellipse at 70% 20%, var(--commerce-paper), var(--commerce-canvas) 72%);
  padding-block: clamp(20px, 5vw, 58px) clamp(22px, 4vw, 46px);
}
.dop-gallery-heading { display: flex; align-items: end; justify-content: space-between; gap: 12px; }
.dop-gallery-heading h1 { margin: 0; font-size: clamp(1.55rem, 4.6vw, 3.5rem); line-height: 1.08; letter-spacing: -.045em; }
.dop-gallery-kicker { margin-block: 0 .55rem; color: var(--commerce-muted); font-weight: 650; }
.dop-gallery-all { min-height: 44px; display: inline-flex; align-items: center; color: var(--commerce-action); flex-shrink: 0; font-weight: 700; }
.dop-gallery-filters { display: flex; gap: 8px; overflow-x: auto; padding: 12px 3px; margin-inline: -3px; }
.dop-gallery-filters button, .dop-gallery-pager button {
  min-height: 44px; border: 1px solid var(--commerce-line); border-radius: 999px;
  padding-inline: 14px; color: inherit; background: var(--commerce-paper); white-space: nowrap;
}
.dop-gallery-filters button[aria-pressed='true'] {
  border-color: var(--commerce-action); color: var(--commerce-action);
  background: color-mix(in srgb, var(--commerce-action) 9%, var(--commerce-paper));
}
.dop-gallery-filters button:hover, .dop-gallery-pager button:not(:disabled):hover { border-color: var(--commerce-action-hover); }
.dop-gallery :is(button, a):focus-visible { outline: 2px solid var(--commerce-focus); outline-offset: 2px; }
.dop-gallery-body { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: clamp(8px, 2vw, 22px); }
.dop-gallery-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: clamp(4px, 1.25vw, 15px); list-style: none; padding: 0; margin: 0; }
.dop-gallery-tile { color: inherit; display: grid; grid-template-rows: auto minmax(2.5em, auto) auto auto; text-align: center; gap: 4px; padding: 8px 4px; text-decoration: none; border-radius: 18px; }
.dop-gallery-tile:hover { background: color-mix(in srgb, var(--commerce-action) 6%, var(--commerce-paper)); }
.dop-gallery-tile strong { font-size: clamp(.8rem, 1.25vw, 1rem); overflow-wrap: anywhere; align-self: center; line-height: 1.25; }
.dop-gallery-tile small, .dop-gallery-state { color: var(--commerce-muted); }
.dop-gallery-tile :deep(.price-col) { justify-content: center; align-items: center; }
.dop-gallery-art { display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); place-items: center; height: clamp(76px, 15vh, 160px); min-width: 0; overflow: hidden; }
.dop-gallery-art > :deep(img) { display: block; width: 100%; height: 100%; max-height: 100%; min-height: 0; object-fit: contain; }
.dop-gallery-art > :deep(.commerce223-combo-art) { width: min(100%, 172px); height: 100%; }
.dop-gallery-pager { align-self: center; display: grid; place-items: center; gap: 7px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.dop-gallery-pager button { width: 44px; min-width: 44px; padding: 0; display: grid; place-items: center; }
.dop-gallery-pager button:disabled { background: var(--commerce-disabled-bg); color: var(--commerce-disabled-ink); }
@media (max-width: 1050px) { .dop-gallery-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 700px) {
  .dop-gallery-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .dop-gallery-heading { flex-wrap: wrap; align-items: center; }
  .dop-gallery-all { font-size: .8rem; }
  .dop-gallery-tile { padding-block: 5px; }
  .dop-gallery-pager { gap: 4px; font-size: .75rem; }
}
</style>
