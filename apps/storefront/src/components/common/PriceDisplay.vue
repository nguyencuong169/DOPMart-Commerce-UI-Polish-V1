<script setup lang="ts">
import { formatMoney } from '../../utils/formatMoney';
defineProps<{price:number; oldPrice?:number|null}>();
</script>
<template><div class="price-col"><span class="price-now">{{ formatMoney(price) }}</span><span v-if="oldPrice && oldPrice > price" class="price-was">{{ formatMoney(oldPrice) }}</span></div></template>

<style scoped>
.price-now,
.price-was {
  font-variant-numeric: tabular-nums;
}
</style>
