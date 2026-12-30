<script setup lang="ts">
import { computed } from 'vue';
import type { Product } from '../../types';
import type { ShelfBadgeContext } from '../../utils/productCardDisplay';
import { stockLimit } from '../../utils/guestCart';
import ProductCard from '../ProductCard.vue';

export interface ComboStateMeta {
  loadingContents?: boolean;
  contentsError?: boolean;
  missingCount?: number;
  savingsAmount?: number;
}

const props = withDefaults(defineProps<{
  combo: Product;
  meta?: ComboStateMeta;
  loading?: boolean;
  eager?: boolean;
  previewOnly?: boolean;
  shelfContext?: ShelfBadgeContext;
}>(), { shelfContext: 'combo' });

const emit = defineEmits<{
  wish: [id: string];
  retryContents: [];
}>();

const comboState = computed<'loading-art' | 'ready' | 'partial-out' | 'sold-out' | 'content-error'>(() => {
  if (props.loading || props.meta?.loadingContents) return 'loading-art';
  if (props.meta?.contentsError) return 'content-error';
  if (stockLimit(props.combo) <= 0) return 'sold-out';
  if ((props.meta?.missingCount ?? 0) > 0) return 'partial-out';
  return 'ready';
});
</script>

<template>
  <div class="smart-combo-card" :data-combo-state="comboState">
    <ProductCard
      :product="combo"
      :loading="loading"
      :eager="eager"
      :preview-only="previewOnly"
      :shelf-context="shelfContext"
      @wish="emit('wish', $event)"
    />
  </div>
</template>

<style scoped>
.smart-combo-card {
  display: contents;
}
</style>
