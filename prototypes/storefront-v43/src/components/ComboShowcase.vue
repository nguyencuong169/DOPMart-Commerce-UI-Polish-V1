<script setup lang="ts">
import type { comboPricing } from '../domain/comboPricing'
import { money } from '../domain/format'
import ProductPack from './ProductPack.vue'

defineProps<{ pricing: ReturnType<typeof comboPricing> }>()
</script>

<template>
 <ul class="feature combo-lineup" :style="{ '--parts': pricing.lines.length }"
  :data-count="pricing.lines.length" aria-label="Thành phần và giá phân bổ cho một combo">
  <li v-for="({item, price, discount}, i) in pricing.lines" :key="i" class="combo-part">
   <div class="part-image"><ProductPack :sku="item.id" /></div>
   <strong>{{ item.name }}</strong>
   <small>{{ item.unit }}</small>
   <div class="part-value">
    <del v-if="discount > 0"><span class="sr">Giá mua lẻ </span>{{ money(item.price) }}</del>
    <b><span class="sr">Trong combo </span>{{ money(price) }}</b>
   </div>
  </li>
 </ul>
</template>
