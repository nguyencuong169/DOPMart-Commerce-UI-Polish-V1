<script setup lang="ts">
import { computed } from 'vue';
import { categories, products } from '../../stores/catalog';
import { actions } from '../../runtime/storefront';
import { makeProductSvgDataUrl } from '../../utils/productArtwork';
import { CATEGORIES } from '../../data/mockData';
defineProps<{ loading?: boolean }>();
const list = computed(()=>categories.length?categories:CATEGORIES);
const artwork = (id:string)=>products.find(p=>p.category===id)?.artType || ({ drinks:'cola-bottle', snacks:'lays', noodles:'haohao', candy:'chocopie', dry:'dryjar', combo:'combo', sale:'combo' } as Record<string,string>)[id] || 'combo';
</script>
<template>
  <section id="categories-bar" class="section-block commerce-categories" aria-labelledby="category-heading">
    <div class="container">
      <div class="commerce-category-heading"><div><p class="section-kicker">MUA SẮM THEO DANH MỤC</p><h2 id="category-heading">Hôm nay bạn muốn ăn gì?</h2></div><button class="inline-link" @click="actions.openCatalogCategory('all')">Tất cả sản phẩm →</button></div>
      <div class="category-row" id="category-list">
        <button v-for="c in list" :key="c.id" class="cat-card" @click="actions.openCatalogCategory(c.id)">
          <span class="cat-art"><img :src="makeProductSvgDataUrl(artwork(c.id))" alt="" loading="lazy" decoding="async"/></span>
          <span class="cat-label">{{c.name}}</span>
        </button>
      </div>
    </div>
  </section>
</template>
