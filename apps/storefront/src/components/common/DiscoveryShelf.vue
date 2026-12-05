<script setup lang="ts">
import { RouterLink } from 'vue-router';
import { ArrowRight, Clock3, Sparkles } from '@lucide/vue';
import type { Product } from '../../types';
import ProductGrid from '../ProductGrid.vue';
import { actions } from '../../runtime/storefront';
defineProps<{items:Product[];title:string;description:string;kind?:'recent'|'suggested';clearable?:boolean}>();
const emit=defineEmits<{clear:[]}>();
</script>
<template>
  <section v-if="items.length" class="commerce28-shelf" :data-discovery="kind||'suggested'">
    <div class="commerce28-shelf-head"><div><p class="commerce28-eyebrow"><Clock3 v-if="kind==='recent'" :size="17" aria-hidden="true"/><Sparkles v-else :size="17" aria-hidden="true"/>{{kind==='recent'?'TIẾP TỤC KHÁM PHÁ':'GỢI Ý TỪ DOP MART'}}</p><h2>{{title}}</h2><p class="commerce28-description">{{description}}</p></div><button v-if="clearable" type="button" class="purchase-text-link" @click="emit('clear')">Xóa lịch sử xem</button><RouterLink v-else to="/products" class="purchase-text-link">Xem thêm <ArrowRight :size="16" aria-hidden="true"/></RouterLink></div>
    <div class="product-grid commerce28-grid"><ProductGrid :items="items" @open="actions.openDetail" @wish="actions.toggleWish" @add="actions.addToCart"/></div>
  </section>
</template>
