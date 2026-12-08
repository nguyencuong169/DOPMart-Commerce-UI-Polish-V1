<script setup lang="ts">
import { formatMoney } from '../../utils/formatMoney';
defineProps<{price:number; oldPrice?:number|null}>();
</script>
<template><div class="price-col"><span class="price-now">{{ formatMoney(price) }}</span><del v-if="oldPrice && oldPrice > price" class="price-was" :aria-label="'Giá gốc '+formatMoney(oldPrice)">{{ formatMoney(oldPrice) }}</del></div></template>

<style scoped>
.price-now,
.price-was {
  font-variant-numeric: tabular-nums;
}
</style>
