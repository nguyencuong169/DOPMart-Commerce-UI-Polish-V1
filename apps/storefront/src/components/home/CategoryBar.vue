<script setup lang="ts">
import { computed } from 'vue';
import { ArrowRight, Tag, Cookie, Package } from '@lucide/vue';
import { categories, products } from '../../stores/catalog';
import { actions } from '../../runtime/storefront';
import { makeProductThumbnailUrl, getProductThumbnail, NO_PRODUCT_ARTWORK } from '../../utils/productArtwork';
import { CATEGORIES } from '../../data/mockData';
defineProps<{ loading?: boolean }>();
const list = computed(() => categories.length ? categories : CATEGORIES);
const art: Record<string,string> = { drinks:'cola', snacks:'classic44', noodles:'haohao', dry:'peanuts', candy:'danisa-200', combo:'combo' };
function artwork(id: string) {
  if (id === 'sale') return null;
  if (art[id]) return makeProductThumbnailUrl(art[id]);
  const image = getProductThumbnail(products.find(p => p.category === id));
  return image === NO_PRODUCT_ARTWORK ? null : image;
}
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
        <button v-for="c in list" :key="c.id" type="button" class="cat-card" :data-category="c.id" @click="openCategory(c.id)">
          <span class="cat-art">
            <img v-if="artwork(c.id)" :src="artwork(c.id)!" alt="" width="84" height="72" loading="lazy" decoding="async"/>
            <Tag v-else-if="c.id==='sale'" aria-hidden="true"/>
            <Cookie v-else-if="c.id==='candy'" aria-hidden="true"/>
            <Package v-else aria-hidden="true"/>
          </span>
          <span class="cat-label">{{ c.name }}</span>
        </button>
      </div>
    </div>
  </section>
</template>
