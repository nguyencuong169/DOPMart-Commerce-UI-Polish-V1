<script setup lang="ts">
import type { comboPricing } from '../domain/comboPricing'
import ProductPack from './ProductPack.vue'
import { showroomName } from '../domain/showroomName'

defineProps<{ pricing: ReturnType<typeof comboPricing> }>()
</script>

<template>
 <ul class="feature combo-lineup" :style="{ '--parts': pricing.lines.length }"
  :data-count="pricing.lines.length" aria-label="Thành phần combo">
  <li v-for="({item, quantity}, i) in pricing.lines" :key="i" class="combo-part">
   <div class="part-image"><ProductPack :sku="item.id" studio /></div>
   <strong>{{ showroomName(item) }}</strong>
   <small>{{ quantity > 1 ? quantity+" × " : "" }}{{ item.unit }}</small>
  </li>
 </ul>
</template>
