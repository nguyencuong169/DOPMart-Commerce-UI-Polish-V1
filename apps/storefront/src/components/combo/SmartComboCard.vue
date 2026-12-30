<script setup lang="ts">
import { computed } from 'vue';
import type { Product } from '../../types';
import type { ShelfBadgeContext } from '../../utils/productCardDisplay';
import ProductCard from '../ProductCard.vue';
import DopAsyncButton from '../common/DopAsyncButton.vue';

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
}>(), {
  shelfContext: 'default',
});

const emit = defineEmits<{
  wish: [id: string];
  retryContents: [];
}>();

const comboState = computed<'loading-art' | 'content-error' | 'sold-out' | 'partial-out' | 'ready'>(() => {
  if (props.loading || props.meta?.loadingContents) return 'loading-art';
  if (props.meta?.contentsError) return 'content-error';
  const stock = props.combo.inventory?.availableQuantity ?? props.combo.inventory?.quantity ?? 99;
  if (stock <= 0) return 'sold-out';
  if ((props.meta?.missingCount ?? 0) > 0) return 'partial-out';
  return 'ready';
});
</script>

<template>
  <div class="smart-combo-card" :data-combo-state="comboState">
    <ProductCard
      :product="combo"
      :eager="eager"
      :shelf-context="shelfContext"
      @wish="emit('wish', $event)"
    />
    <p
      v-if="comboState === 'partial-out' && meta?.missingCount"
      class="smart-combo-note smart-combo-note--warn"
      role="status"
    >
      {{ meta.missingCount }} món trong combo tạm hết
    </p>
    <div v-else-if="comboState === 'content-error'" class="smart-combo-note smart-combo-note--error" role="alert">
      <span>Chưa tải đủ ảnh combo</span>
      <DopAsyncButton
        variant="ghost"
        icon="refresh"
        label="Thử lại"
        phase="retry"
        :phase-labels="{ retry: 'Thử lại', checking: 'Đang tải…' }"
        lock-width
        @click="emit('retryContents')"
      />
    </div>
  </div>
</template>

<style scoped>
.smart-combo-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  height: 100%;
}
.smart-combo-card > :deep(.commerce-product-card) {
  flex: 1;
}
.smart-combo-note {
  margin: var(--space-1) 0 0;
  padding: var(--space-1) var(--space-2);
  border-radius: var(--radius-sm);
  font-size: var(--text-xs);
  font-weight: var(--font-semibold);
  line-height: 1.4;
}
.smart-combo-note--warn {
  background: var(--status-warning-bg);
  color: var(--status-warning-text);
}
.smart-combo-note--error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  background: var(--status-danger-bg);
  color: var(--status-danger-text);
}
</style>
