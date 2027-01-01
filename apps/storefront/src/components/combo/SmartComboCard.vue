<script setup lang="ts">
import { computed, inject, ref, watch, type ComputedRef } from 'vue';
import type { Product } from '../../types';
import type { ShelfBadgeContext } from '../../utils/productCardDisplay';
import { comboComposition, homeComboPurchaseReason, combosError, combosLoading, hasComboSnapshot, hasCatalogSnapshot, loadCombos, refreshProducts } from '../../stores/catalog';
import { stockLimit } from '../../utils/guestCart';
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
}>(), { shelfContext: 'default' });
const emit = defineEmits<{ wish: [id: string]; retryContents: [] }>();
defineOptions({ inheritAttrs: false });

const legacy = typeof __STOREFRONT_DESIGN__ !== 'undefined' && __STOREFRONT_DESIGN__ === 'v2';
// V1 CatalogPage already owns the single global combo-refresh CTA. Keep
// card retry for item-level missing artwork and other designs, not N copies.
const catalogReason = inject<ComputedRef<string> | undefined>('catalog-browse-purchase-reason', undefined);
const catalogV1 = (typeof __STOREFRONT_DESIGN__ === 'undefined' || __STOREFRONT_DESIGN__ === 'v1') && !!catalogReason;
const catalogComboReason = computed(() => catalogV1 ? homeComboPurchaseReason(props.combo) : '');
const catalogHandlesError = computed(() => !!catalogComboReason.value);
const retrying = ref(false);
const attempted = ref(false);
let generation = 0;
const contents = computed(() => comboComposition.value.get(props.combo.id) ?? []);
const missingCount = computed(() => props.meta?.missingCount ?? (legacy ? 0 : contents.value.filter(line =>
  line.product.inventory != null && stockLimit(line.product) < line.quantity).length));
const comboState = computed<'loading-art' | 'content-error' | 'sold-out' | 'partial-out' | 'ready'>(() => {
  if (props.loading || props.meta?.loadingContents || retrying.value || (!legacy && combosLoading.value && (catalogV1 || !contents.value.length))) return 'loading-art';
  if (stockLimit(props.combo) <= 0) return 'sold-out';
  if (catalogComboReason.value || props.meta?.contentsError || (!legacy && (combosError.value || ((!contents.value.length) && (attempted.value || hasComboSnapshot.value))))) return 'content-error';
  if (missingCount.value > 0) return 'partial-out';
  return 'ready';
});

async function retryContents() {
  if (retrying.value) return;
  const current = generation;
  retrying.value = true;
  emit('retryContents');
  try { await Promise.all([refreshProducts(), loadCombos(true)]); }
  finally {
    if (current === generation) { attempted.value = true; retrying.value = false; }
  }
}

watch(() => props.combo.id, async () => {
  const current = ++generation;
  attempted.value = false;
  retrying.value = false;
  // The owning catalog loads both snapshots. Reuse its request gate rather
  // than creating a second fetch per card or treating an initial empty array as an error.
  if (legacy || contents.value.length || combosLoading.value || hasComboSnapshot.value || combosError.value || !hasCatalogSnapshot.value) return;
  await loadCombos();
  if (current === generation) attempted.value = true;
}, { immediate: true });
const retryPhaseLabels = { retry: 'Thử lại', checking: 'Đang tải…' };
const retryImagePhaseLabels = { retry: 'Thử lại ảnh combo', checking: 'Đang tải…' };
</script>

<template>
  <!-- V2 keeps its existing shelf wrapper and contents presentation. -->
  <div v-if="legacy" class="smart-combo-card" :data-combo-state="comboState">
    <ProductCard v-bind="$attrs" :product="combo" :loading="loading" :eager="eager"
      :preview-only="previewOnly" :shelf-context="shelfContext" @wish="emit('wish', $event)" />
    <p v-if="comboState === 'partial-out' && missingCount" class="smart-combo-note smart-combo-note--warn" role="status">
      {{ missingCount }} món trong combo tạm hết
    </p>
    <div v-else-if="comboState === 'content-error'" class="smart-combo-note smart-combo-note--error" role="alert">
      <span>Chưa tải đủ ảnh combo</span>
      <DopAsyncButton variant="ghost" icon="refresh" label="Thử lại" phase="retry"
        :phase-labels="retryPhaseLabels" lock-width @click="emit('retryContents')" />
    </div>
  </div>
  <!-- The single existing card stays the grid item; V3 retains its pack-count geometry. -->
  <ProductCard v-else v-bind="$attrs" :product="combo" :loading="loading" :eager="eager"
    :preview-only="previewOnly" :shelf-context="shelfContext" class="smart-combo-card"
    :data-combo-state="comboState" @wish="emit('wish', $event)">
    <template #combo-status>
      <div v-if="(comboState === 'content-error' || retrying) && !catalogHandlesError" class="smart-combo-note smart-combo-note--error" :role="retrying ? 'status' : 'alert'">
        <DopAsyncButton variant="ghost" icon="refresh" :label="retrying ? 'Đang tải…' : 'Thử lại ảnh combo'"
          :phase="retrying ? 'checking' : 'retry'" :phase-labels="retryImagePhaseLabels"
          lock-width @click="retryContents" />
      </div>
      <p v-else-if="comboState === 'partial-out'" class="smart-combo-note smart-combo-note--warn" role="status">
        Có món sắp hết
      </p>
    </template>
  </ProductCard>
</template>

<style scoped>
.smart-combo-card:not(.commerce-product-card) {
  display: flex;
  flex-direction: column;
  min-width: 0;
  height: 100%;
}
.smart-combo-card:not(.commerce-product-card) > :deep(.commerce-product-card) {
  flex: 1;
}
.smart-combo-note {
  margin: var(--space-1) 0 0;
  padding: var(--space-1) var(--space-2);
  border-radius: var(--radius-sm);
  font-size: var(--text-xs);
  font-weight: var(--font-semibold);
  min-width: 0;
  overflow-wrap: anywhere;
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
  flex-wrap: wrap;
  gap: var(--space-2);
  background: var(--status-danger-bg);
  color: var(--status-danger-text);
}
</style>
