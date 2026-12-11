<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { ArrowUpRight, ChevronDown, ChevronUp, UsersRound } from '@lucide/vue';
import { categories, comboComponents, matchesCategory, productDisplayNames, products } from '../../stores/catalog';
import { stockLimit } from '../../utils/guestCart';
import { actions } from '../../runtime/storefront';
import EmptyState from '../common/EmptyState.vue';
import ProductPackshot from '../common/ProductPackshot.vue';
import ComboArtwork from '../common/ComboArtwork.vue';
import PriceDisplay from '../common/PriceDisplay.vue';

const props = defineProps<{ loading: boolean; failed: boolean }>();
const emit = defineEmits<{ retry: [] }>();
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
  <section id="home-gallery" class="dop-gallery bg-blue-950" aria-labelledby="dop-gallery-title">
    <div class="dop-gallery-light bg-radial-[ellipse_at_58%_36%] from-blue-800 via-blue-950 to-slate-950" aria-hidden="true"></div>
    <div class="container dop-gallery-inner">
      <div class="dop-gallery-heading">
        <div>
          <p class="dop-gallery-kicker">The everyday collection</p>
          <h2 id="dop-gallery-title">Chọn món yêu thích.</h2>
        </div>
        <span v-if="!loading && items.length" class="dop-gallery-count">{{ items.length }} sản phẩm</span>
      </div>
      <div class="dop-gallery-filters" role="group" aria-label="Lọc theo danh mục">
        <button type="button" :aria-pressed="category === 'all'" @click="updateGallery('all', 1)">Tất cả</button>
        <button v-for="item in categories" :key="item.id" type="button" :aria-pressed="category === item.id" @click="updateGallery(item.id, 1)">{{ item.name }}</button>
      </div>
      <p v-if="loading" role="status" class="dop-gallery-state">Đang tải danh mục…</p>
      <EmptyState v-else-if="failed && !visible.length" class="dop-gallery-message" variant="error"
        title="Chưa tải được sản phẩm" message="Kiểm tra kết nối và thử lại." action-label="Thử lại" @action="emit('retry')" />
      <div v-else-if="visible.length" class="dop-gallery-body">
        <ul ref="gallery" class="dop-gallery-grid" aria-label="Sản phẩm">
          <li v-for="(item, index) in visible" :key="item.id">
            <RouterLink class="dop-gallery-tile" :to="{ name: 'pdp', query: { id: item.id } }" :title="item.name" :aria-label="item.name">
              <span class="dop-gallery-art">
                <ComboArtwork v-if="comboComponents.get(item.id)?.length" :items="comboComponents.get(item.id) ?? []" />
                <ProductPackshot v-else :product="item" alt="" :eager="index < 4" />
              </span>
              <strong>{{ productDisplayNames.get(item.id) ?? item.name }}</strong>
              <PriceDisplay :price="item.price" :old-price="item.oldPrice" />
              <small v-if="stockLimit(item) === 0">Hết hàng</small>
            </RouterLink>
          </li>
        </ul>
        <nav v-if="pageCount > 1" class="dop-gallery-pager" aria-label="Trang sản phẩm">
          <button type="button" aria-label="Trang sản phẩm trước" :disabled="page === 1" @click="turn(-1, $event)"><ChevronUp :size="20" aria-hidden="true" /></button>
          <span class="dop-gallery-rail" aria-hidden="true"><i :style="{ '--gallery-progress': (page / pageCount * 100) + '%' }"></i></span>
          <span class="dop-gallery-page" aria-live="polite">{{ page }} / {{ pageCount }}</span>
          <button type="button" aria-label="Trang sản phẩm sau" :disabled="page === pageCount" @click="turn(1, $event)"><ChevronDown :size="20" aria-hidden="true" /></button>
        </nav>
      </div>
      <EmptyState v-else class="dop-gallery-message" variant="search" title="Chưa có sản phẩm trong danh mục" message="Thử chọn một danh mục khác." action-label="Xem tất cả" @action="updateGallery('all', 1)" />
      <div class="dop-gallery-links">
        <RouterLink :to="{ name: 'catalog', query: category === 'all' ? {} : { category } }">
          Xem danh mục <ArrowUpRight :size="16" aria-hidden="true" />
        </RouterLink>
        <a href="/#group-order-banner" @click.exact.prevent="actions.openStorefrontSection('group-order-banner')">
          <UsersRound :size="17" aria-hidden="true" /> Đặt nhóm
        </a>
      </div>
    </div>
  </section>
</template>

<style scoped>
.dop-gallery {
  --gallery-ink: var(--text-inverse);
  --gallery-muted: color-mix(in srgb, var(--gallery-ink) 82%, transparent);
  --gallery-line: color-mix(in srgb, var(--gallery-ink) 32%, transparent);
  --gallery-wash: color-mix(in srgb, var(--gallery-ink) 11%, transparent);
  position: relative; isolation: isolate; overflow: hidden;
  color: var(--gallery-ink); background-color: var(--color-blue-950, var(--commerce-ink));
}
.dop-gallery-light { position: absolute; z-index: -1; inset: 0; pointer-events: none; }
.dop-gallery-inner {
  display: grid; grid-template-rows: auto auto minmax(0,1fr) auto;
  min-height: max(0px, calc(100svh - var(--commerce-sticky-height) - max(0px, var(--commerce-nav-space) - 8px)));
  padding-block: clamp(12px, 3svh, 34px) 6px;
}
.dop-gallery-heading { display: flex; align-items: end; justify-content: space-between; gap: 12px; }
.dop-gallery-heading h2 {
  color: var(--gallery-ink); margin: 0;
  font: 830 clamp(1.42rem, 3.5vw, 3.25rem)/1.06 var(--font-heading); letter-spacing: -.045em;
}
.dop-gallery-kicker {
  margin: 0 0 .45rem; color: var(--gallery-muted); font-size: .7rem; line-height: 1.2;
  font-weight: 700; letter-spacing: .12em; text-transform: uppercase;
}
.dop-gallery-count { color: var(--gallery-muted); flex: 0 0 auto; font-size: .8rem; }
.dop-gallery-filters {
  display: flex; gap: 7px; overflow-x: auto; scrollbar-width: thin;
  padding: 6px 3px; margin-inline: -3px;
}
.dop-gallery-filters button, .dop-gallery-pager button {
  min-height: 44px; border: 1px solid transparent; border-radius: var(--radius-pill);
  color: var(--gallery-muted); background: transparent;
}
.dop-gallery-filters button { flex: 0 0 auto; padding-inline: 13px; font-size: .8rem; font-weight: 650; }
.dop-gallery-filters button[aria-pressed='true'] {
  border-color: var(--gallery-line); color: var(--gallery-ink); background: var(--gallery-wash);
}
.dop-gallery-filters button:hover, .dop-gallery-pager button:not(:disabled):hover { background: var(--gallery-wash); color: var(--gallery-ink); }
.dop-gallery :is(button, a):focus-visible { outline: 2px solid var(--gallery-ink); outline-offset: 2px; }
.dop-gallery-body { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: clamp(3px, 1.6vw, 24px); align-items: center; }
.dop-gallery-grid {
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: clamp(4px, 1vw, 12px); list-style: none; padding: 0; margin: 0;
}
.dop-gallery-tile {
  color: inherit; display: grid; justify-items: center; align-content: start;
  text-align: center; gap: 4px; min-width: 0; padding: 3px 6px 8px;
  text-decoration: none; border-radius: var(--radius-card);
}
.dop-gallery-tile:hover { background: var(--gallery-wash); color: var(--gallery-ink); }
.dop-gallery-tile strong {
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
  min-height: 2.5em; max-width: 24ch; font-size: clamp(.75rem, 1.05vw, .95rem);
  overflow-wrap: anywhere; line-height: 1.25; font-weight: 700;
}
.dop-gallery-tile small, .dop-gallery-state { color: var(--gallery-muted); }
.dop-gallery-tile :deep(.price-col) { justify-content: center; align-items: center; gap: 5px; flex-wrap: wrap; }
.dop-gallery-tile :deep(.price-now) { color: var(--gallery-ink); font-size: clamp(.86rem, 1.18vw, 1rem); }
.dop-gallery-tile :deep(.price-was) { color: var(--gallery-muted); }
.dop-gallery-art {
  display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); place-items: center;
  width: 100%; min-width: 0; height: clamp(90px, 20svh, 220px); position: relative; isolation: isolate;
}
.dop-gallery-art::after {
  content: ""; position: absolute; z-index: -1; bottom: 5%; left: 25%;
  width: 50%; height: 11%; border-radius: 50%;
  background: radial-gradient(ellipse at center, color-mix(in srgb, var(--commerce-ink) 88%, transparent), transparent 72%);
}
.dop-gallery-art > :deep(.product-packshot) {
  width: min(100%, clamp(90px, 20svh, 220px)); height: 100%;
  filter: drop-shadow(0 5px 7px color-mix(in srgb, var(--commerce-ink) 35%, transparent));
  transition: transform var(--motion-normal) var(--ease-out);
}
@media (hover:hover) { .dop-gallery-tile:hover .dop-gallery-art > :deep(.product-packshot) { transform: translateY(-3px); } }
.dop-gallery-art > :deep(.commerce223-combo-art) { width: min(100%, 188px); max-height: 100%; }
.dop-gallery-pager { display: grid; place-items: center; gap: 4px; color: var(--gallery-muted); white-space: nowrap; }
.dop-gallery-pager button { width: 44px; padding: 0; display: grid; place-items: center; }
.dop-gallery-pager button:disabled { opacity: .5; }
.dop-gallery-page { font-size: .72rem; font-variant-numeric: tabular-nums; }
.dop-gallery-rail { position: relative; width: 2px; height: 38px; border-radius: var(--radius-pill); background: var(--gallery-line); }
.dop-gallery-rail i { display: block; height: var(--gallery-progress, 0); border-radius: inherit; background: var(--gallery-ink); }
.dop-gallery-links {
  display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center;
  gap: 0 10px; border-top: 1px solid var(--gallery-line); margin-top: 7px;
}
.dop-gallery-links a {
  display: inline-flex; align-items: center; gap: 6px; min-height: 44px;
  color: var(--gallery-ink); font-size: .82rem; font-weight: 700;
}
.dop-gallery-links a:hover { text-decoration: underline; }
.dop-gallery-message {
  align-self: center; background: var(--commerce-paper); color: var(--commerce-ink);
  border-radius: var(--commerce-panel-radius);
}
.dop-gallery-state { align-self: center; }
@media (max-width: 1050px) { .dop-gallery-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 700px) {
  .dop-gallery-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 3px 6px; }
  .dop-gallery-inner { padding-block-start: 14px; }
  .dop-gallery-count { font-size: .68rem; }
  .dop-gallery-kicker { font-size: .61rem; }
  .dop-gallery-art { height: clamp(72px, 12svh, 128px); }
  .dop-gallery-art > :deep(.product-packshot) { width: min(100%, clamp(72px, 12svh, 128px)); }
  .dop-gallery-tile { gap: 2px; padding: 2px 3px 6px; }
  .dop-gallery-filters button { padding-inline: 11px; }
}
@media (max-width: 355px) { .dop-gallery-count { display: none; } }
@media (prefers-reduced-motion: reduce) { .dop-gallery-art > :deep(.product-packshot) { transition: none; } }
</style>
