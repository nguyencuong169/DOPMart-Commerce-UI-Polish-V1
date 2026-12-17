<script setup lang="ts">
import { formatMoney } from '../../utils/formatMoney';
defineProps<{ price: number; oldPrice?: number | null; unitLabel?: string | null }>();
</script>
<template>
  <div class="price-col">
    <span class="price-main">
      <span class="price-now">{{ formatMoney(price) }}</span>
      <span v-if="unitLabel" class="price-unit">/ {{ unitLabel }}</span>
    </span>
    <del
      v-if="oldPrice && oldPrice > price"
      class="price-was"
      :aria-label="'Giá gốc ' + formatMoney(oldPrice)"
    >{{ formatMoney(oldPrice) }}</del>
  </div>
</template>

<style scoped>
.price-main {
  display: inline-flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 3px 4px;
  min-width: 0;
  max-width: 100%;
}
.price-now,
.price-was {
  font-variant-numeric: tabular-nums;
}
.price-unit {
  font-size: 12px;
  font-weight: 500;
  line-height: 1.2;
  color: var(--commerce-muted);
  white-space: nowrap;
}
</style>
