<script setup lang="ts">
import { computed } from 'vue';
import { categories } from '../../stores/catalog';
import { actions } from '../../runtime/storefront';
import CategoryTile from '../common/CategoryTile.vue';
import HorizontalCarousel from '../common/HorizontalCarousel.vue';
import SectionHeader from '../common/SectionHeader.vue';
const props = defineProps<{ loading?: boolean }>();
const v1 = __STOREFRONT_DESIGN__ === 'v1';
const list = computed(() => categories);
const showSkeleton = computed(() => Boolean(props.loading && !list.value.length));
const SKELETON_COUNT = 7;
function openCategory(id: string) {
  actions.openCatalogCategory(id);
}
</script>
<template>
  <section v-if="list.length || showSkeleton" id="categories-bar" class="section-block commerce-categories" aria-labelledby="category-heading" :aria-busy="showSkeleton">
    <div class="container">
      <SectionHeader
        compact
        :title="v1 ? 'DOP Catalog' : 'Danh mục'"
        heading-id="category-heading"
        action-label="Xem tất cả"
        @action="actions.openCatalogCategory('all')"
      >
        <template v-if="v1" #before-title>
          <span class="home-shelf-kicker">DANH MỤC</span>
        </template>
      </SectionHeader>
      <HorizontalCarousel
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
