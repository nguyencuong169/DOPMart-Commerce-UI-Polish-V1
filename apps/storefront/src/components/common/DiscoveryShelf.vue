<script setup lang="ts">
import { RouterLink } from 'vue-router';
import type {Component} from 'vue';
import DopTaskHeading from './DopTaskHeading.vue';
import { ArrowRight, Clock3 } from '@lucide/vue';
import type { Product } from '../../types';
import ProductGrid from '../ProductGrid.vue';
import { actions } from '../../runtime/storefront';
defineProps<{items:Product[];title:string;description:string;kind?:'recent'|'suggested';clearable?:boolean;smallestUnit?:boolean;homeRow?:boolean;homeSwipe?:boolean;titleIcon?:Component}>();
const emit=defineEmits<{clear:[]}>();
</script>
<template>
  <section v-if="items.length" class="commerce28-shelf commerce-grid-rail" :data-discovery="kind||'suggested'">
    <div class="commerce28-shelf-head"><div><p class="commerce28-eyebrow"><Clock3 v-if="kind==='recent'" :size="16" aria-hidden="true"/>{{kind==='recent'?'TIẾP TỤC KHÁM PHÁ':'GỢI Ý TỪ DOP MART'}}</p><DopTaskHeading v-if="titleIcon" :title="title" :icon="titleIcon"/><h2 v-else>{{title}}</h2><p class="commerce28-description">{{description}}</p></div><button v-if="clearable" type="button" class="purchase-text-link" @click="emit('clear')">Xóa lịch sử xem</button><RouterLink v-else to="/products" class="purchase-text-link">Xem thêm <ArrowRight :size="16" aria-hidden="true"/></RouterLink></div>
    <div class="product-grid commerce28-grid commerce-adaptive-grid" :class="{ 'commerce-adaptive-grid--combo': items.every(item => item.category === 'combo'), 'commerce-adaptive-grid--home': homeRow }"><ProductGrid :items="items" :smallest-unit="smallestUnit" @wish="actions.toggleWish"/></div>
    <p v-if="homeSwipe && items.length>2" class="commerce28-swipe-hint">Vuốt xem thêm <ArrowRight :size="14" aria-hidden="true"/></p>
  </section>
</template>
