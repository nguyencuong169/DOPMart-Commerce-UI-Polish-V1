<script setup lang="ts">
import { computed } from 'vue';
import { ArrowRight } from '@lucide/vue';
import { categories } from '../../stores/catalog';
import { actions } from '../../runtime/storefront';
import CategoryTile from '../common/CategoryTile.vue';

defineProps<{ loading?: boolean }>();
const list = computed(() => categories);

function openCategory(id: string) {
  actions.openCatalogCategory(id);
}
</script>

<template>
  <section id="categories-bar" class="section-block commerce-categories" aria-labelledby="category-heading">
    <div class="container">
      <div class="category-capsule">
        <div class="category-capsule-lead">
          <div class="category-capsule-title-wrap">
            <h2 id="category-heading" class="category-capsule-title">
              Danh mục<span>nổi bật</span>
            </h2>
          </div>
          <button
            type="button"
            class="category-capsule-all"
            aria-label="Xem tất cả danh mục"
            @click="actions.openCatalogCategory('all')"
          >
            <span>Xem tất cả</span>
            <ArrowRight :size="16" aria-hidden="true" />
          </button>
        </div>

        <div class="category-row" id="category-list">
          <CategoryTile
            v-for="c in list"
            :key="c.id"
            :id="c.id"
            :name="c.name"
            :icon="c.icon"
            @select="openCategory"
          />
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.category-capsule {
  display: flex;
  flex-direction: column;
  gap: clamp(14px, 1.4vw, 18px);
  padding: clamp(16px, 1.8vw, 22px) clamp(18px, 2.2vw, 28px);
  border-radius: 24px;
  background: var(--commerce-paper);
  border: 1px solid color-mix(in srgb, var(--commerce-line) 76%, transparent);
  box-shadow: 0 16px 40px color-mix(in srgb, var(--commerce-ink) 7%, transparent);
}

.category-capsule-lead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  width: 100%;
}

.category-capsule-title {
  margin: 0;
  font-family: var(--font-heading);
  font-size: clamp(17px, 1.4vw, 21px);
  font-weight: 800;
  line-height: 1.25;
  letter-spacing: -0.025em;
  color: var(--commerce-ink);
}

.category-capsule-title span {
  display: inline;
  margin-left: 5px;
}

.category-capsule-all {
  flex: none;
  height: 36px;
  padding: 0 14px;
  border-radius: 9999px;
  border: 1px solid color-mix(in srgb, var(--commerce-line) 95%, transparent);
  background: var(--commerce-neutral);
  color: var(--commerce-ink);
  font: 700 13.5px/1 var(--font-body);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color 160ms var(--ease-out),
    color 160ms var(--ease-out),
    border-color 160ms var(--ease-out),
    transform 160ms var(--ease-out);
}

.category-capsule-all svg {
  flex: none;
  transition: transform 160ms var(--ease-out);
}

.category-capsule-all:hover {
  background: var(--commerce-action);
  border-color: var(--commerce-action);
  color: var(--commerce-paper);
}

.category-capsule-all:hover svg {
  transform: translateX(2px);
}

.category-capsule-all:focus-visible {
  outline: 2px solid var(--commerce-focus);
  outline-offset: 2px;
}

@media (max-width: 767px) {
  .category-capsule {
    padding: 14px 14px 12px;
    border-radius: 20px;
    gap: 11px;
  }
  .category-capsule-title {
    font-size: 16px;
  }
  .category-capsule-all {
    height: 32px;
    padding: 0 11px;
    font-size: 12.5px;
    gap: 4px;
  }
}
</style>
