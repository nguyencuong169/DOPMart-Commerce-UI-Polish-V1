<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { ArrowUpRight } from '@lucide/vue';
import { useRouter } from 'vue-router';
import { categories, categoriesError, categoriesLoading, hasCategorySnapshot, hasCatalogSnapshot, error, loadCategories, products } from '../../stores/catalog';
import { actions } from '../../runtime/storefront';
import CategoryTile from '../common/CategoryTile.vue';
import HorizontalCarousel from '../common/HorizontalCarousel.vue';
import SectionHeader from '../common/SectionHeader.vue';
import EmptyState from '../common/EmptyState.vue';
const v1 = __STOREFRONT_DESIGN__ === 'v1';
const list = computed(() => categories);
const router = useRouter();
const showMoodShortcut = computed(() => products.length > 0 || (v1 && !hasCatalogSnapshot.value && !error.value));
const hasCombo = computed(() => products.some(product => product.category === 'combo'));
const comboHref = computed(() => hasCombo.value ? '#combo-shelf' : router.resolve({ name: 'catalog', query: { category: 'combo' } }).href);

function followQuickLink(event: MouseEvent, id: 'home-mood' | 'combo-shelf') {
  // Let modified clicks retain normal anchor behavior.
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const target = document.getElementById(id);
  if (!target) {
    if (id === 'combo-shelf') actions.openCatalogCategory('combo');
    return;
  }
  // The existing scroll helper honors reduced motion and the page scroll-padding.
  const heading = target.querySelector<HTMLElement>('h2');
  if (heading) {
    heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: true });
  }
  actions.scrollToSection(id);
}
const showSkeleton = computed(() => !list.value.length && (categoriesLoading.value || (v1 && !hasCategorySnapshot.value && !categoriesError.value)));
const SKELETON_COUNT = 7;
const section = ref<HTMLElement | null>(null);
async function retryCategories() {
  await loadCategories(true);
  await nextTick();
  if (document.activeElement !== document.body) return;
  section.value?.querySelector<HTMLElement>('.commerce27-state button, .commerce214-stale button, [data-category]')?.focus();
}
function openCategory(id: string) {
  actions.openCatalogCategory(id);
}
</script>
<template>
  <section v-if="v1 || list.length || showSkeleton || categoriesError" ref="section" id="categories-bar" class="section-block commerce-categories" aria-labelledby="category-heading" :aria-busy="categoriesLoading || showSkeleton">
    <div class="container">
      <SectionHeader
        compact
        :title="v1 ? 'DOP Catalog' : 'Danh mục'"
        heading-id="category-heading"
        action-label="Xem tất cả"
        @action="actions.openCatalogCategory('all')"
      >
        <template v-if="v1" #before-action>
          <div class="catalog-quick-links">
            <a v-if="showMoodShortcut" href="#home-mood" aria-label="Mood · Giờ nghỉ này, chọn gì ngon?" @click="followQuickLink($event, 'home-mood')">
              Mood <ArrowUpRight :size="13" aria-hidden="true" />
            </a>
            <a class="catalog-quick-combo" :href="comboHref" aria-label="Combo · Khám phá combo" @click="followQuickLink($event, 'combo-shelf')">
              Combo <ArrowUpRight :size="13" aria-hidden="true" />
            </a>
          </div>
        </template>
      </SectionHeader>
      <EmptyState
        v-if="categoriesError && !list.length"
        variant="error"
        heading-level="h3"
        compact
        title="Chưa tải được danh mục"
        message="Kiểm tra kết nối và thử lại."
        action-label="Thử lại"
        @action="retryCategories"
      />
      <p v-else-if="categoriesError" role="status" class="commerce214-stale">
        Chưa cập nhật được danh mục.
        <button type="button" class="purchase-text-link" @click="retryCategories">Thử lại</button>
      </p>
      <p v-if="v1 && !list.length && !showSkeleton && !categoriesError" role="status" class="commerce214-stale">Chưa có danh mục đang hiển thị. <button type="button" class="purchase-text-link" @click="retryCategories">Tải lại</button></p>
      <HorizontalCarousel
        v-if="list.length || showSkeleton"
        label="Danh mục sản phẩm"
        track-id="category-list"
        track-class="category-row"
        item-variant="category"
      >
        <template v-if="showSkeleton">
          <span class="commerce27-sr-only" role="status">Đang tải danh mục…</span>
          <div
            v-for="n in SKELETON_COUNT"
            :key="n"
            class="cat-card shared-category-tile cat-skeleton-tile"
            aria-hidden="true"
          >
            <span class="cat-skeleton-media"></span>
            <span class="cat-skeleton-label"></span>
          </div>
        </template>
        <template v-else>
          <CategoryTile v-for="c in list" :key="c.id" :id="c.id" :name="c.name" :icon="c.icon" @select="openCategory"/>
        </template>
      </HorizontalCarousel>
    </div>
  </section>
</template>
<style scoped>
.cat-skeleton-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 0 0 10px;
  border-radius: 14px;
  border: 1px solid color-mix(in srgb, var(--commerce-line) 75%, transparent);
  background: var(--commerce-paper);
  overflow: hidden;
  pointer-events: none;
}
.cat-skeleton-media,
.cat-skeleton-label {
  display: block;
  background: linear-gradient(
    90deg,
    var(--commerce-skeleton) 0%,
    var(--commerce-skeleton-highlight) 50%,
    var(--commerce-skeleton) 100%
  );
  background-size: 200% 100%;
  animation: cat-skeleton-shimmer 1.4s ease-in-out infinite;
}
.cat-skeleton-media {
  width: 100%;
  aspect-ratio: 4 / 3;
}
.cat-skeleton-label {
  width: 68%;
  height: 14px;
  border-radius: 6px;
}
@keyframes cat-skeleton-shimmer {
  0% { background-position: 100% 0; }
  100% { background-position: -100% 0; }
}
@media (prefers-reduced-motion: reduce) {
  .cat-skeleton-media,
  .cat-skeleton-label {
    animation: none;
    background: var(--commerce-skeleton);
  }
}
</style>
