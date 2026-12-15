<script setup lang="ts">
import type { comboPricing } from '../domain/comboPricing'
import { money } from '../domain/format'
import ProductPack from './ProductPack.vue'
import { showroomName } from '../domain/showroomName'

defineProps<{ pricing: ReturnType<typeof comboPricing> }>()
</script>

<template>
 <ul class="feature combo-lineup" :style="{ '--parts': pricing.lines.length }"
  :data-count="pricing.lines.length" aria-label="Thành phần và giá phân bổ cho một combo">
  <li v-for="({item, price, discount, quantity, retail}, i) in pricing.lines" :key="i" class="combo-part">
   <div class="part-image"><ProductPack :sku="item.id" studio /></div>
   <strong>{{ showroomName(item, false) }}</strong>
   <small>{{ quantity > 1 ? quantity+" × " : "" }}{{ item.unit }}</small>
   <div class="part-value">
    <del v-if="discount > 0"><span class="sr">Giá mua lẻ </span>{{ money(retail) }}</del>
    <b><span class="sr">Trong combo </span>{{ money(price) }}</b>
   </div>
  </li>
 </ul>
</template>
