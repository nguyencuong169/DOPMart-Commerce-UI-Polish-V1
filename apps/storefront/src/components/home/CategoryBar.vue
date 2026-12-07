<script setup lang="ts">
import { computed } from 'vue';
import { ArrowRight } from '@lucide/vue';
import { categories } from '../../stores/catalog';
import { actions } from '../../runtime/storefront';
import CategoryTile from '../common/CategoryTile.vue';
import { CATEGORIES } from '../../data/mockData';
defineProps<{ loading?: boolean }>();
const list = computed(() => categories.length ? categories : CATEGORIES);
function openCategory(id: string) {
  actions.openCatalogCategory(id);
}
</script>
<template>
  <section id="categories-bar" class="section-block commerce-categories" aria-labelledby="category-heading">
    <div class="container">
      <div class="commerce-category-heading">
        <div><p class="section-kicker">KHÁM PHÁ CỬA HÀNG</p><h2 id="category-heading">Hôm nay bạn muốn ăn gì?</h2></div>
        <button type="button" class="inline-link" @click="actions.openCatalogCategory('all')">Xem tất cả <ArrowRight :size="16" aria-hidden="true"/></button>
      </div>
      <div class="category-row" id="category-list">
        <CategoryTile v-for="c in list" :key="c.id" :id="c.id" :name="c.name" @select="openCategory"/>
      </div>
    </div>
  </section>
</template>
