<script setup lang="ts">
import { displayedSellerGroups } from '../utils/v1SellerDisplay';
import { computed, onMounted, ref } from 'vue';
import { Truck } from '@lucide/vue';
import type { CartItem } from '../types';
import { products, loadProducts } from '../stores/catalog';
import * as customer from '../services/customer';
import { formatMoney } from '../utils/formatMoney';
import {
  computeVoucherProgress,
  isDopVoucherEligible,
  normalizePromoThresholds,
  type PromoThreshold,
} from '../utils/voucherProgress';
import { belongsToProduct, canonicalCartUnit, personalBasketProjection, personalBrowsePurchasePlan } from '../utils/productPurchase';
import { imageForSaleUnit } from '../utils/productArtwork';
import { useCartActionScope } from '../composables/useCartActionScope';
import VoucherProgressMeter from './common/VoucherProgressMeter.vue';
import SmartCartItemCard, { type SmartCartItemView } from './cart/SmartCartItemCard.vue';
import DopAsyncButton from './common/DopAsyncButton.vue';

const props = defineProps<{ items: CartItem[]; applied: { code: string; amount: number } | null }>();
const availablePromos = ref<PromoThreshold[]>([]);
const cartScope = useCartActionScope();
const v1 = __STOREFRONT_DESIGN__ === 'v1';
const basket = computed(() => {
  const catalog = new Map(products.map(product => [product.id, product]));
  for (const {product} of props.items) {
    if (product && !catalog.has(product.id)) catalog.set(product.id, product);
  }
  return personalBasketProjection([...catalog.values()], props.items);
});

onMounted(async () => {
  void loadProducts();
  try {
    const rows = await customer.request<PromoThreshold[]>('/promotions');
    availablePromos.value = normalizePromoThresholds(rows);
  } catch {
    availablePromos.value = [];
  }
});
const emit = defineEmits<{ change: [id: string, delta: number]; order: []; close: []; gotoShelf: [] }>();

function itemProduct(item: CartItem) {
  const pid = item.productId || item.id.split(':')[0];
  const product = products.find(p => v1 ? belongsToProduct(item, p) : p.id === pid) ?? item.product;
  if (!product) return undefined;
  if (item.unitId) {
    const matched = product.units?.find(u => u.id === item.unitId);
    return { ...product, imagePath: matched ? imageForSaleUnit(product, matched) : null };
  }
  return product;
}

function itemUnitPrice(item: CartItem) {
  if (typeof item.unitPrice === 'number') return item.unitPrice;
  const product = itemProduct(item);
  if (!product) return 0;
  if (item.unitId && product.units?.length) {
    const matched = product.units.find(u => u.id === item.unitId);
    if (matched) return matched.price;
  }
  return product.price;
}

function itemDisplayName(item: CartItem) {
  return itemProduct(item)?.name || item.product?.name || 'Sản phẩm DOP Mart';
}

function toCompactCartItem(item: CartItem): SmartCartItemView | null {
  const product = itemProduct(item);
  if (!product) return null;
  const unitPrice = itemUnitPrice(item);
  const lineState = cartScope.getLineState(item.id);
  const stock = product.inventory?.availableQuantity ?? product.inventory?.quantity ?? 99;
  const unit = product.units?.find(u => u.id === canonicalCartUnit(item, product));
  const maxLimit = !v1 ? Math.min(99, Math.max(1, stock)) : product.inventory
    ? personalBrowsePurchasePlan(product, props.items, products, 1, unit, basket.value).limit
    : Math.min(99, item.stock ?? item.qty);
  return {
    id: item.id,
    productId: product.id,
    name: itemDisplayName(item),
    product,
    unitId: item.unitId,
    unitName: item.unitName,
    unitPrice,
    qty: item.qty,
    optimisticQty: lineState.optimisticQty,
    lineTotal: unitPrice * item.qty,
    stock,
    maxLimit,
    checked: item.checked !== false,
  };
}

const total = computed(() =>
  props.items.reduce((sum, it) => sum + itemUnitPrice(it) * it.qty, 0)
);

const showSeller = __STOREFRONT_DESIGN__ !== 'v2';
const itemGroups = computed(() => displayedSellerGroups(props.items, itemProduct, showSeller));
const hasSelfFulfilled = computed(() => itemGroups.value.some(group => group.selfFulfilled));
const dopSubtotal = computed(() => props.items.filter(item => isDopVoucherEligible(itemProduct(item), item.unitId, itemUnitPrice(item)))
  .reduce((sum, item) => sum + itemUnitPrice(item) * item.qty, 0));
const voucherProgress = computed(() =>
  dopSubtotal.value > 0
    ? computeVoucherProgress(dopSubtotal.value, availablePromos.value)
    : null
);

function change(id: string, d: number) {
  if (cartScope.getLineState(id).busy) return;
  emit('change', id, d);
}
function placeOrder() { emit('order'); }
</script>
<template>
<div>
  <div v-if="props.items.length" class="cart-list-content">
    <div class="cart-freeship reached">
      <Truck :size="15" aria-hidden="true" />
      <span>{{ hasSelfFulfilled ? 'Quầy tự vận hành giao phần của mình' : 'Miễn phí giao hàng nội bộ văn phòng' }}</span>
    </div>
    <VoucherProgressMeter compact :progress="voucherProgress" />
    <div class="cart-rows">
      <template v-for="sellerGroup in itemGroups" :key="sellerGroup.storeId ? 'seller:' + sellerGroup.storeId : 'dop'">
        <h4 v-if="sellerGroup.name" class="market-seller-group">{{ sellerGroup.name }}</h4>
        <template v-for="item in sellerGroup.lines" :key="item.id">
          <SmartCartItemCard
            v-if="toCompactCartItem(item)"
            variant="compact"
            :item="toCompactCartItem(item)!"
            :busy="cartScope.getLineState(item.id).busy"
            :pending-side="cartScope.getLineState(item.id).side"
            :error="cartScope.getLineState(item.id).error"
            @step="(d) => change(item.id, d)"
          />
        </template>
      </template>
    </div>
    <div class="cart-total">
      <span>Tạm tính</span>
      <span>{{ formatMoney(total) }}</span>
    </div>
    <DopAsyncButton
      variant="primary"
      icon="arrow"
      lock-width
      class="btn-pill-primary cart-order-cta"
      label="Thanh toán ngay"
      @click="placeOrder"
    />
  </div>
  <div v-else class="cart-empty">
    <p class="cart-empty-copy">Giỏ hàng của bạn đang trống.</p>
    <DopAsyncButton
      variant="primary"
      icon="arrow"
      lock-width
      class="btn-pill-primary cart-order-cta"
      label="Khám phá cửa hàng"
      @click="emit('close'); emit('gotoShelf')"
    />
  </div>
</div>
</template>

<style scoped>
.cart-list-content { display: flex; flex-direction: column; gap: 10px; }
.cart-freeship { display: flex; align-items: center; gap: 7px; background: var(--status-success-bg); border-radius: var(--radius-sm); padding: var(--space-2) var(--space-3); font-size: var(--text-label); }
.cart-freeship.reached { color: var(--status-success-text); font-weight: var(--font-semibold); }
.cart-rows { display: flex; flex-direction: column; gap: 6px; max-height: 320px; overflow-y: auto; overscroll-behavior: contain; }
.cart-total { display: flex; align-items: center; justify-content: space-between; margin-top: 6px; padding-top: var(--space-2); font-size: var(--text-body); font-weight: var(--font-semibold); color: var(--text-primary); font-variant-numeric: tabular-nums; }
.cart-total span:last-child { color: var(--cta-primary-bg); font-weight: var(--font-bold); font-size: 18px; }
.cart-order-cta { width: 100%; margin-top: 10px; display: inline-flex; align-items: center; justify-content: center; gap: var(--space-2); min-height: var(--btn-height-md); }
.cart-empty { display: flex; flex-direction: column; align-items: center; text-align: center; padding: var(--space-6) var(--space-2); color: var(--text-muted); }
.cart-empty-copy { margin: 0 0 14px; font-size: var(--text-body); }
</style>
