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
            <ArrowRight :size="17" aria-hidden="true" />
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
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: clamp(16px, 2vw, 28px);
  padding: clamp(14px, 1.8vw, 22px) clamp(18px, 2.4vw, 30px);
  border-radius: 26px;
  background: var(--commerce-paper);
  border: 1px solid color-mix(in srgb, var(--commerce-line) 78%, transparent);
  box-shadow: 0 12px 34px color-mix(in srgb, var(--commerce-ink) 6%, transparent);
}

.category-capsule-lead {
  display: flex;
  align-items: center;
  gap: 14px;
  padding-right: clamp(16px, 2vw, 26px);
  border-right: 1px solid var(--commerce-line);
}

.category-capsule-title {
  margin: 0;
  font-family: var(--font-heading);
  font-size: clamp(15px, 1.3vw, 18px);
  font-weight: 800;
  line-height: 1.25;
  letter-spacing: -0.025em;
  color: var(--commerce-ink);
}

.category-capsule-title span {
  display: block;
}

.category-capsule-all {
  flex: none;
  width: 36px;
  height: 36px;
  border-radius: 9999px;
  border: 1px solid var(--commerce-line);
  background: var(--commerce-canvas);
  color: var(--commerce-ink);
  display: grid;
  place-items: center;
  cursor: pointer;
  transition:
    background-color 160ms var(--ease-out),
    color 160ms var(--ease-out),
    border-color 160ms var(--ease-out),
    transform 160ms var(--ease-out);
}

.category-capsule-all:hover {
  background: var(--commerce-action);
  border-color: var(--commerce-action);
  color: var(--commerce-paper);
  transform: translateX(2px);
}

.category-capsule-all:focus-visible {
  outline: 2px solid var(--commerce-focus);
  outline-offset: 2px;
}

@media (max-width: 959px) {
  .category-capsule {
    grid-template-columns: 1fr;
    gap: 12px;
    padding: 14px 16px;
    border-radius: 22px;
  }
  .category-capsule-lead {
    justify-content: space-between;
    padding-right: 0;
    border-right: 0;
  }
  .category-capsule-title span {
    display: inline;
    margin-left: 4px;
  }
}

@media (max-width: 767px) {
  .category-capsule {
    padding: 14px 14px 12px;
    border-radius: 20px;
    gap: 10px;
  }
  .category-capsule-title {
    font-size: 15.5px;
  }
  .category-capsule-all {
    width: 32px;
    height: 32px;
  }
}
</style>
