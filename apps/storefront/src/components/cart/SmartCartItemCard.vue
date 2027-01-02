<script setup lang="ts">
import { computed, useId } from 'vue';
import type { RouteLocationRaw } from 'vue-router';
import { Trash2 } from '@lucide/vue';
import type { Product } from '../../types';
import type { CartPendingSide } from '../../composables/useCartActionScope';
import { formatMoney } from '../../utils/formatMoney';
import CatalogProductArtwork from '../common/CatalogProductArtwork.vue';
import CartProductName from '../common/CartProductName.vue';
import QuantitySelector from '../common/QuantitySelector.vue';
import DopAsyncButton from '../common/DopAsyncButton.vue';

export interface SmartCartItemView {
  id: string;
  productId: string;
  name: string;
  product: Pick<Product, 'id' | 'name' | 'price' | 'unit' | 'imagePath'> & Partial<Product>;
  unitId?: string;
  unitName?: string;
  unitPrice: number;
  oldUnitPrice?: number | null;
  qty: number;
  optimisticQty?: number | null;
  lineTotal: number;
  stock: number;
  maxLimit: number;
  checked: boolean;
}

const props = withDefaults(defineProps<{
  item: SmartCartItemView;
  to?: RouteLocationRaw;
  variant?: 'full' | 'compact' | 'group';
  selectable?: boolean;
  includeUnitInLabel?: boolean;
  editable?: boolean;
  removable?: boolean;
  busy?: boolean;
  pendingSide?: CartPendingSide;
  removing?: boolean;
  stockReview?: boolean;
  sharedStockNote?: string | null;
  error?: string;
  increaseDisabled?: boolean;
  quietIncreaseLock?: boolean;
  increaseTitle?: string;
  v2?: boolean;
  v3?: boolean;
  stageToneStyle?: Record<string, string>;
  sellerChip?: string;
}>(), {
  variant: 'full',
  selectable: false,
  editable: true,
  removable: true,
  busy: false,
  pendingSide: null,
  removing: false,
  stockReview: false,
  v2: false,
  v3: false,
});

const emit = defineEmits<{
  toggleCheck: [];
  changeQty: [next: number];
  step: [delta: number, event: MouseEvent];
  remove: [];
  fixStock: [targetQty: number];
}>();

defineSlots<{ 'meta-extra'?(): unknown; 'actions-extra'?(): unknown }>();

const stepperSide = computed(() =>
  props.pendingSide === 'dec' || props.pendingSide === 'inc' ? props.pendingSide : null,
);

const cardState = computed<'removing' | 'error' | 'stock-review' | 'updating' | 'unchecked' | 'ready'>(() => {
  if (props.removing) return 'removing';
  if (props.error) return 'error';
  if (props.stockReview) return 'stock-review';
  if (props.pendingSide !== null || props.item.optimisticQty != null) return 'updating';
  if (props.selectable && !props.item.checked) return 'unchecked';
  return 'ready';
});

const unitBadgeLabel = computed(() =>
  props.item.unitName || (!props.v2 && props.item.product.unit ? props.item.product.unit : ''),
);

const rowLabel = computed(() => props.includeUnitInLabel && unitBadgeLabel.value
  ? props.item.name + ' · ' + unitBadgeLabel.value : props.item.name);
const effectiveQty = computed(() => props.item.optimisticQty ?? props.item.qty);
// Only an explicitly removable personal line can reach zero. Use the same
// removal event as the trash action so undo keeps the exact unit and check state.
const canRemoveLast = computed(() => !props.v2 && props.removable);
const hintId = useId();
const atLimit = computed(() => props.item.qty >= props.item.maxLimit);
const quantityHint = computed(() => {
  if (props.v2 || props.stockReview || !props.editable) return '';
  if (props.increaseDisabled && !props.quietIncreaseLock) return props.increaseTitle || '';
  if (props.sharedStockNote) return props.sharedStockNote;
  const limit = props.item.maxLimit;
  if (props.variant === 'compact') {
    if (__STOREFRONT_DESIGN__ !== 'v1') return '';
    if (!limit) return 'Kiểm tra tồn kho';
    return limit === 99 ? 'Tối đa 99' : 'Kho đủ cho ' + limit;
  }
  if (limit >= 99 || !props.item.product.inventory) return 'Tối đa ' + limit;
  return atLimit.value ? 'Kho chỉ còn ' + limit : 'Còn ' + limit + ' trong kho';
});
</script>

<template>
  <!-- Group Order member basket row -->
  <article
    v-if="variant === 'group'"
    class="cart25-row gs-line"
    :class="{ 'gs-line-edit': editable }"
    :data-state="cardState"
  >
    <div class="cart25-product">
      <span class="cart25-image gs-photo-tile">
        <CatalogProductArtwork class="gs-photo" :product="item.product" />
      </span>
      <div class="cart25-product-copy">
        <strong class="cart25-product-name">{{ item.name }}</strong>
        <div class="gs-cart-copy-meta">
          <span v-if="item.unitName || item.product.unit" class="cart25-item-unit-badge">
            {{ item.unitName || item.product.unit }}
          </span>
          <span v-if="sellerChip" class="market-seller-chip">{{ sellerChip }}</span>
          <slot name="meta-extra" />
        </div>
      </div>
    </div>
    <div class="gs-line-calculation">
      <div class="cart25-quantity gs-qty">
        <QuantitySelector
          v-if="editable"
          :model-value="item.qty"
          :display-value="item.optimisticQty"
          :rollback-error="error"
          :pending-side="stepperSide"
          :min="0"
          :max="item.maxLimit"
          :increase-disabled="increaseDisabled"
          :increase-title="increaseTitle"
          :aria-describedby="increaseDisabled && increaseTitle ? hintId : undefined"
          :disabled="busy || removing"
          :label="'Số lượng ' + item.name"
          :decrease-label="item.qty === 1
            ? 'Xóa ' + item.name + ' · ' + (item.unitName || item.product.unit)
            : 'Giảm số lượng ' + item.name.toLowerCase() + ' · ' + (item.unitName || item.product.unit)"
          :increase-label="'Tăng số lượng ' + item.name.toLowerCase() + ' · ' + (item.unitName || item.product.unit)"
          @update:model-value="emit('changeQty', $event)"
          @step="(d, e) => emit('step', d, e)"
        />
        <span v-else class="gs-read-quantity">{{ item.qty }}</span>
        <small v-if="editable && increaseDisabled && increaseTitle" :id="hintId" class="cart25-quantity-hint" role="status">{{ increaseTitle }}</small>
      </div>
      <div class="gs-calc-prices">
        <div class="gs-calc-operand">
          <div class="cart25-unit-price"><strong>{{ formatMoney(item.unitPrice) }}</strong></div>
          <span class="gs-calc-sign" aria-hidden="true">×</span>
        </div>
        <div class="gs-calc-result" role="group" aria-label="Thành tiền">
          <span class="gs-calc-sign" aria-hidden="true">=</span>
          <strong class="cart25-line-total gs-line-price">{{ formatMoney(item.lineTotal) }}</strong>
        </div>
      </div>
    </div>
    <p v-if="error" class="smart-cart-row-error" role="alert">{{ error }}</p>
  </article>

  <!-- Mini-cart drawer compact row -->
  <article
    v-else-if="variant === 'compact'"
    class="cart-row smart-cart-row--compact"
    :data-state="cardState"
  >
    <div class="cart-thumb">
      <CatalogProductArtwork :product="item.product" eager />
    </div>
    <div class="cart-row-info">
      <CartProductName v-if="to" :to="to" :name="item.name" class="cart-row-name" />
      <div v-else class="cart-row-name">{{ item.name }}</div>
      <div class="cart-row-meta">
        <span v-if="item.unitName" class="cart-row-unit">{{ item.unitName }}</span>
        <span class="cart-row-price">{{ formatMoney(item.unitPrice) }}</span>
        <slot name="meta-extra" />
      </div>
      <small v-if="quantityHint" :id="hintId" class="row-limit" :class="{ 'is-limit': atLimit }">{{ quantityHint }}</small>
      <p v-if="error" class="smart-cart-row-error" role="alert">{{ error }}</p>
    </div>
    <div class="smart-cart-compact-controls">
      <QuantitySelector
        v-if="editable"
        :model-value="item.qty"
        :display-value="item.optimisticQty"
        :rollback-error="error"
        :pending-side="stepperSide"
        :min="0"
        :max="item.maxLimit"
        :increase-disabled="increaseDisabled"
        :increase-title="increaseTitle || (atLimit ? quantityHint : undefined)"
        :aria-describedby="quantityHint ? hintId : undefined"
        :disabled="busy || removing"
        :label="'Số lượng ' + item.name"
        :decrease-label="item.qty === 1 ? 'Xóa ' + item.name + ' khỏi giỏ' : 'Giảm ' + item.name"
        :increase-label="'Tăng ' + item.name"
        @step="(d, e) => emit('step', d, e)"
      />
      <slot name="actions-extra" />
    </div>
  </article>

  <!-- Full CartPage row -->
  <article
    v-else
    class="cart25-row"
    :data-state="cardState"
  >
    <div class="cart25-product">
      <label v-if="selectable" class="purchase-check cart25-item-check">
        <input
          type="checkbox"
          :checked="item.checked"
          :aria-label="'Chọn ' + rowLabel"
          :disabled="busy || removing"
          @change="emit('toggleCheck')"
        />
      </label>
      <RouterLink
        v-if="to"
        :to="to"
        class="cart25-image"
        :data-stage-category="v2 && !v3 ? item.product.category : undefined"
        :data-v2-tone="v3 ? 'pack' : undefined"
        :style="v3 && item.product.category !== 'combo' ? stageToneStyle : undefined"
        :aria-label="'Xem ' + rowLabel"
      >
        <CatalogProductArtwork :product="item.product" />
      </RouterLink>
      <span v-else class="cart25-image">
        <CatalogProductArtwork :product="item.product" />
      </span>
      <div class="cart25-product-copy">
        <CartProductName v-if="to" :to="to" :name="item.name" :accessible-name="includeUnitInLabel ? rowLabel : undefined" />
        <strong v-else class="cart25-product-name">{{ item.name }}</strong>
        <span v-if="unitBadgeLabel" class="cart25-item-unit-badge">{{ unitBadgeLabel }}</span>
        <small v-if="v2 && selectable && !item.checked" class="v2-cart-unselected">Không tính vào đơn</small>
        <small
          v-if="item.product.inventory && stockReview"
          class="cart25-stock"
          :class="{ 'cart25-stock--review': !v2 && stockReview }"
        >
          <template v-if="!v2 && stockReview">Đã chọn {{ effectiveQty }} · </template>Còn {{ item.stock }} {{ item.unitName || 'sản phẩm' }}
        </small>
        <span v-if="!v2" class="cart25-mobile-price">
          <template v-if="stockReview">
            {{ formatMoney(item.unitPrice) }}<span class="cart25-unit-suffix"> / {{ item.unitName || 'sản phẩm' }}</span>
          </template>
          <template v-else>
            <small v-if="item.qty > 1">{{ formatMoney(item.unitPrice) }} × {{ item.qty }} =</small>
            <strong>{{ formatMoney(item.lineTotal) }}</strong>
          </template>
        </span>
        <slot name="meta-extra" />
      </div>
    </div>
    <div v-if="!v2" class="cart25-unit-price">
      <strong>{{ formatMoney(item.unitPrice) }}</strong>
      <del v-if="item.oldUnitPrice && item.oldUnitPrice > item.unitPrice">
        {{ formatMoney(item.oldUnitPrice) }}
      </del>
    </div>
    <div class="cart25-quantity">
      <!-- CartPage restores focus after acknowledgement, including the group fallback at the stock limit. -->
      <QuantitySelector
        v-if="editable"
        :retain-focus="false"
        :model-value="item.qty"
        :display-value="item.optimisticQty"
        :rollback-error="error"
        :pending-side="stepperSide"
        :min="canRemoveLast ? 0 : 1"
        :max="item.maxLimit"
        :decrease-label="canRemoveLast && item.qty === 1 ? 'Giảm về 0 và xóa ' + rowLabel + ' khỏi giỏ' : undefined"
        :increase-disabled="increaseDisabled"
        :quiet-increase-lock="quietIncreaseLock"
        :increase-title="increaseTitle || (atLimit && quantityHint ? quantityHint : undefined)"
        :aria-describedby="quantityHint ? hintId : undefined"
        :disabled="busy || removing"
        :tabindex="v2 ? undefined : -1"
        :label="'Số lượng ' + rowLabel"
        @update:model-value="$event === 0 && canRemoveLast ? emit('remove') : emit('changeQty', $event)"
        @step="(d, e) => emit('step', d, e)"
      />
      <button
        v-if="stockReview"
        type="button"
        class="purchase-text-link cart25-stock-review"
        :disabled="busy || removing"
        @click="emit('fixStock', Math.min(99, item.stock))"
      >
        {{ v2 ? 'Cập nhật số lượng' : 'Giảm còn ' + item.stock }}
      </button>
      <small
        v-else-if="quantityHint"
        :id="hintId"
        class="cart25-quantity-hint"
        :class="{ 'is-limit': atLimit && (!increaseDisabled || quietIncreaseLock) }"
        role="status"
      >{{ quantityHint }}</small>
      <p v-if="error" class="smart-cart-row-error" role="alert">{{ error }}</p>
    </div>
    <strong class="cart25-line-total">
      <template v-if="!v2 && stockReview">
        <span aria-hidden="true">—</span><span class="sr-only">Chưa tính thành tiền</span>
      </template>
      <template v-else>{{ formatMoney(item.lineTotal) }}</template>
      <del v-if="v2 && (item.oldUnitPrice ?? 0) * item.qty > item.lineTotal">
        {{ formatMoney((item.oldUnitPrice ?? 0) * item.qty) }}
      </del>
    </strong>
    <template v-if="removable">
      <DopAsyncButton
        v-if="!v2"
        icon="trash"
        icon-only
        variant="ghost"
        class="cart25-trash"
        :label="(removing ? 'Đang xóa ' : 'Xóa ') + rowLabel"
        :phase="removing ? 'pending' : 'idle'"
        :disabled="busy || removing"
        @click="emit('remove')"
      />
      <button
        v-else
        class="cart25-trash"
        type="button"
        :aria-label="'Xóa ' + item.name"
        :disabled="busy || removing"
        @click="emit('remove')"
      >
        <Trash2 :size="19" aria-hidden="true" />
      </button>
    </template>
    <slot name="actions-extra" />
  </article>
</template>

<style scoped>
.row-limit {
  font-size: var(--text-xs);
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}
.row-limit.is-limit { color: var(--text-primary); font-weight: var(--font-semibold); }
.smart-cart-row--compact {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-2) 0;
  border-bottom: 1px solid var(--border-subtle);
  transition: opacity var(--motion-base) var(--ease-out), transform var(--motion-base) var(--ease-out);
}
.smart-cart-row--compact[data-state="removing"] {
  opacity: 0.48;
  transform: translateX(-6px);
}
.smart-cart-row--compact .cart-thumb {
  width: 48px;
  height: 48px;
  display: grid;
  place-items: center;
  overflow: hidden;
  background: var(--bg-subtle);
  border-radius: var(--radius-sm);
  flex-shrink: 0;
}
.smart-cart-row--compact .cart-thumb :deep(img),
.smart-cart-row--compact .cart-thumb :deep(.commerce223-combo-art) {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.smart-cart-row--compact .cart-row-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.smart-cart-row--compact .cart-row-name {
  font-size: var(--text-label);
  font-weight: var(--font-semibold);
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.smart-cart-row--compact .cart-row-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.smart-cart-row--compact .cart-row-unit {
  font-size: var(--text-xs);
  font-weight: var(--font-semibold);
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--cta-secondary-hover);
  color: var(--cta-secondary-text);
}
.smart-cart-row--compact .cart-row-price {
  font-size: var(--text-label);
  color: var(--cta-primary-bg);
  font-weight: var(--font-bold);
  font-variant-numeric: tabular-nums;
}
.smart-cart-compact-controls {
  flex: none;
  display: flex;
  align-items: center;
}
.smart-cart-compact-controls :deep(.purchase-quantity) {
  min-height: var(--btn-height-md);
}
.smart-cart-compact-controls :deep(.purchase-quantity button) {
  min-width: var(--btn-height-md);
  min-height: var(--btn-height-md);
}
.smart-cart-row-error {
  margin: var(--space-1) 0 0;
  font-size: var(--text-xs);
  font-weight: var(--font-semibold);
  color: var(--status-danger-text);
  line-height: 1.4;
}
@media (prefers-reduced-motion: reduce) {
  .smart-cart-row--compact {
    transition: none;
  }
}
</style>
