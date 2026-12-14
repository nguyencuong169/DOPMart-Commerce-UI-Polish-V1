<script setup lang="ts">
import { computed, nextTick, ref, watch, onBeforeUnmount } from 'vue';
import { RouterLink } from 'vue-router';
import { Heart, Plus, Minus, ShoppingCart, Check, LoaderCircle, X } from '@lucide/vue';
import type { Product, ProductUnit } from '../types';
import { commerce, wishlistPending } from '../stores/commerce';
import { useTransientConfirmation } from '../composables/useTransientConfirmation';
import { actions } from '../runtime/storefront';
import ProductArtworkImage from './common/ProductArtworkImage.vue';
import { discountPercent } from '../utils/discountPercent';
import PriceDisplay from './common/PriceDisplay.vue';
import { stockLimit } from '../utils/guestCart';
import { formatMoney } from '../utils/formatMoney';

import { comboComponents } from '../stores/catalog';
import ComboArtwork from './common/ComboArtwork.vue';
const props = defineProps<{ product: Product; loading?: boolean; eager?: boolean }>();
const emit = defineEmits<{ wish: [id: string] }>();
const favorite = computed(() => commerce.wishlist.includes(props.product.id));
const soldOut = computed(() => stockLimit(props.product) === 0);
const discount = computed(() => discountPercent(props.product.price, props.product.oldPrice));
const cartLines = computed(() =>
  commerce.cart.filter((i) => i.id === props.product.id || i.productId === props.product.id),
);
const inCart = computed(() => cartLines.value.reduce((sum, i) => sum + i.qty, 0));
const primaryCartLine = computed(() => cartLines.value[0]);
const atLimit = computed(() => {
  if (hasUnits.value) {
    const baseStock = stockLimit(props.product);
    const usedBase = cartLines.value.reduce((sum, i) => sum + i.qty * (i.unitMultiplier || 1), 0);
    const minMult = Math.min(...units.value.map((u) => u.multiplier || 1));
    return baseStock - usedBase < minMult;
  }
  return inCart.value >= stockLimit(props.product);
});
const displayedStock = computed(() => props.product.inventory?.quantity ?? 0);
const stockCaption = computed(() => {
  if (displayedStock.value <= 0) return 'Hết hàng';
  if (displayedStock.value <= 5) return `Còn ${displayedStock.value} sản phẩm`;
  return 'Còn hàng';
});
const adding = ref(false);
const stepping = ref(false);
const { confirmed: showAdded, confirm, clear } = useTransientConfirmation();
const wishing = computed(() => wishlistPending.value === props.product.id);
const hasUnits = computed(() => (props.product.units?.length ?? 0) > 1);
const units = computed(() => props.product.units ?? []);
const showUnitPicker = ref(false);
let alive = true;
watch(
  () => props.product.id,
  () => {
    clear();
    showUnitPicker.value = false;
  },
);
const components = computed(() => comboComponents.value.get(props.product.id) ?? []);
function unitInCartQty(unitId: string) {
  return cartLines.value.find((i) => i.unitId === unitId)?.qty ?? 0;
}
const purchase = ref<HTMLElement>();
async function focusPurchase(selector: string) {
  await nextTick();
  const row = purchase.value;
  if (!row || (document.activeElement !== document.body && !row.contains(document.activeElement)))
    return;
  row.querySelector<HTMLButtonElement>(selector)?.focus({ preventScroll: true });
}
function closePicker() {
  showUnitPicker.value = false;
  void focusPurchase('.cart-add-btn');
}

async function addOne(event: MouseEvent) {
  if (adding.value || stepping.value || props.loading || soldOut.value) return;
  if (hasUnits.value) {
    showUnitPicker.value = true;
    void focusPurchase('.card-unit-option');
    return;
  }
  if (atLimit.value) return;
  const id = props.product.id;
  clear();
  adding.value = true;
  try {
    if ((await actions.addToCart(id, 1)) && alive && props.product.id === id) confirm();
  } finally {
    adding.value = false;
    if (event.detail === 0 && props.product.id === id)
      void focusPurchase(
        atLimit.value ? '.card-qty-btn:enabled' : '.card-qty-btn--plus:enabled, .cart-add-btn',
      );
  }
}
async function addWithUnit(u: ProductUnit, index: number) {
  if (adding.value || props.loading) return;
  adding.value = true;
  try {
    if ((await actions.addToCart(props.product.id, 1, u.id)) && alive) {
      closePicker();
      confirm();
    }
  } finally {
    adding.value = false;
    if (showUnitPicker.value) void focusPurchase('.card-unit-option:nth-child(' + (index + 1) + ')');
  }
}
async function stepQuantity(delta: number, event: MouseEvent) {
  if (stepping.value || adding.value || props.loading) return;
  if (delta > 0 && (soldOut.value || atLimit.value)) return;
  stepping.value = true;
  try {
    if (inCart.value === 0 && delta > 0) {
      await actions.addToCart(props.product.id, 1);
    } else if (primaryCartLine.value) {
      await actions.changeCart(primaryCartLine.value.id, delta);
    }
  } finally {
    stepping.value = false;
    if (event.detail === 0)
      void focusPurchase(
        delta > 0 && !atLimit.value ? '.card-qty-btn--plus' : '.card-qty-btn:enabled, .cart-add-btn',
      );
  }
}
onBeforeUnmount(() => {
  alive = false;
});
</script>

<template>
  <article
    class="product-card commerce-product-card"
    :class="{
      loading,
      'commerce-combo-card': product.category === 'combo',
      'commerce-sold-out': soldOut && !loading,
    }"
    :aria-busy="loading || adding || stepping || wishing || undefined"
  >
    <div class="commerce-card-visual">
      <div class="product-top">
        <span v-if="discount > 0" class="badge badge-sale">−{{ discount }}%</span>
        <span v-else-if="product.isNew" class="badge badge-new">Mới</span>
        <span v-else-if="product.isFeatured" class="badge badge-hot">Nổi bật</span>
        <span v-else class="badge-spacer" aria-hidden="true"></span>
        <button
          type="button"
          class="wish-btn"
          :class="{ active: favorite }"
          :aria-pressed="favorite"
          :aria-label="'Yêu thích ' + product.name"
          :disabled="loading || wishlistPending !== null"
          :aria-busy="wishing || undefined"
          @click="emit('wish', product.id)"
        >
          <LoaderCircle v-if="wishing" class="commerce214-spinner" :size="17" aria-hidden="true" /><Heart
            v-else
            :size="17"
            :fill="favorite ? 'currentColor' : 'none'"
            aria-hidden="true"
          />
        </button>
      </div>
      <RouterLink
        class="product-media"
        :to="{ name: 'pdp', query: { id: product.id } }"
        :aria-label="'Xem ' + product.name"
        :aria-disabled="loading || undefined"
        @click="loading && $event.preventDefault()"
      >
        <span v-if="loading" class="skeleton-row" aria-hidden="true"></span>
        <ComboArtwork v-if="components.length" :items="components" :eager="eager" />
        <ProductArtworkImage v-else class="product-img" :product="product" :eager="eager" />
      </RouterLink>
      <div v-if="soldOut && !loading" class="commerce-stock-ribbon">
        <strong>{{ displayedStock > 0 ? 'Tạm hết hàng' : 'DOP Mart · Hết hàng' }}</strong
        ><span>{{
          displayedStock > 0
            ? 'Số lượng đang được giữ cho các đơn khác'
            : 'Nhắn DOP để yêu cầu nhập hàng'
        }}</span>
      </div>
    </div>
    <div class="commerce-card-copy">
      <RouterLink
        class="product-title"
        :to="{ name: 'pdp', query: { id: product.id } }"
        :title="product.name"
        :aria-disabled="loading || undefined"
        @click="loading && $event.preventDefault()"
        >{{ product.name }}</RouterLink
      >
      <div class="commerce-card-subinfo">
        <span v-if="hasUnits" class="commerce-units-tag">{{
          units.map((u) => u.name).join(' · ')
        }}</span>
        <span class="commerce-stock-quantity" :data-low="displayedStock > 0 && displayedStock <= 5">{{
          stockCaption
        }}</span>
      </div>
    </div>
    <div ref="purchase" class="product-bottom">
      <PriceDisplay :price="product.price" :old-price="product.oldPrice" />

      <!-- Unit Picker Popover when user clicked + on multi-unit item -->
      <div
        v-if="showUnitPicker"
        class="card-unit-popover"
        role="group"
        aria-label="Chọn quy cách"
        @keydown.esc.stop.prevent="closePicker"
        @click.stop
      >
        <div class="card-unit-header">
          <span class="card-unit-title">Chọn quy cách</span>
          <button
            type="button"
            class="card-unit-close"
            @click="closePicker"
            aria-label="Đóng chọn quy cách"
          >
            <X :size="13" aria-hidden="true" />
          </button>
        </div>
        <div class="card-unit-list">
          <button
            v-for="(u, index) in units"
            :key="u.id"
            type="button"
            class="card-unit-option"
            :disabled="loading || adding"
            @click="addWithUnit(u, index)"
          >
            <div class="card-unit-info">
              <span class="card-unit-name">{{ u.name }}</span>
              <span v-if="unitInCartQty(u.id) > 0" class="card-unit-multiplier"
                >({{ unitInCartQty(u.id) }})</span
              >
              <span v-else-if="u.multiplier > 1" class="card-unit-multiplier">x{{ u.multiplier }}</span>
            </div>
            <strong class="card-unit-price">{{ formatMoney(u.price) }}</strong>
          </button>
        </div>
      </div>

      <!-- Inline Quantity Stepper (- qty +) when single-unit item is already in cart -->
      <div
        v-else-if="!hasUnits && inCart > 0 && !soldOut"
        class="card-qty-stepper"
        role="group"
        :aria-label="'Số lượng ' + product.name + ' trong giỏ'"
      >
        <button
          type="button"
          class="card-qty-btn"
          :aria-label="
            inCart === 1 ? 'Xóa ' + product.name + ' khỏi giỏ' : 'Giảm số lượng ' + product.name
          "
          :disabled="loading || stepping || adding"
          @click="stepQuantity(-1, $event)"
        >
          <Minus :size="14" aria-hidden="true" />
        </button>
        <span class="card-qty-value" aria-live="polite">{{ inCart }}</span>
        <button
          type="button"
          class="card-qty-btn card-qty-btn--plus"
          :aria-label="'Tăng số lượng ' + product.name"
          :disabled="atLimit || loading || stepping || adding"
          @click="stepQuantity(1, $event)"
        >
          <Plus :size="14" aria-hidden="true" />
        </button>
      </div>

      <!-- Small cards have room for a visible label below the price. -->
      <button
        v-else
        type="button"
        class="cart-add-btn"
        :class="{ added: showAdded, 'has-unit-cart': hasUnits && inCart > 0 }"
        :aria-label="hasUnits ? 'Chọn loại cho ' + product.name : 'Thêm ' + product.name + ' vào giỏ'"
        :title="
          soldOut
            ? 'Hết hàng'
            : atLimit
              ? 'Đã đạt giới hạn'
              : hasUnits
                ? 'Chọn quy cách'
                : 'Thêm vào giỏ'
        "
        :disabled="soldOut || (!hasUnits && atLimit) || loading || adding"
        :aria-busy="adding || undefined"
        @click="addOne"
      >
        <LoaderCircle v-if="adding" class="commerce214-spinner" :size="17" aria-hidden="true" />
        <Check v-else-if="showAdded" :size="16" aria-hidden="true" />
        <template v-else>
          <Plus class="cart-add-plus-icon" :size="20" aria-hidden="true" />
          <ShoppingCart class="cart-add-cart-icon" :size="17" aria-hidden="true" />
          <span v-if="hasUnits && inCart > 0" class="cart-unit-badge-count" aria-hidden="true">{{
            inCart
          }}</span>
        </template>
        <span class="card-action-label" aria-hidden="true">{{
          soldOut
            ? 'Hết hàng'
            : adding
              ? 'Đang thêm'
              : showAdded
                ? 'Đã thêm'
                : hasUnits
                  ? 'Chọn loại'
                  : 'Thêm'
        }}</span>
        <span class="sr-only" aria-live="polite">{{
          adding
            ? 'Đang thêm'
            : showAdded
              ? 'Đã thêm'
              : soldOut
                ? 'Hết hàng'
                : atLimit
                  ? 'Đã đủ'
                  : hasUnits && inCart > 0
                    ? `Chọn quy cách (${inCart})`
                    : 'Thêm vào giỏ'
        }}</span>
      </button>
    </div>
  </article>
</template>
<style scoped>
.commerce-card-subinfo {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-top: 3px;
}
.commerce-units-tag {
  display: inline-block;
  font-size: 11px;
  line-height: 1.3;
  color: var(--commerce-action);
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.commerce-stock-quantity {
  display: block;
  font-size: 12px;
  line-height: 1.35;
  color: var(--commerce-muted);
  font-variant-numeric: tabular-nums;
}
.badge-spacer {
  flex: 1;
}
.product-bottom {
  position: relative;
}
.card-unit-popover {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  background: var(--commerce-paper);
  border: 1px solid var(--commerce-line);
  border-radius: 10px;
  padding: 8px;
  box-shadow: 0 4px 16px color-mix(in srgb, var(--commerce-heading) 18%, transparent);
  z-index: 25;
}
.card-unit-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
  padding: 0 2px;
}
.card-unit-title {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--commerce-muted);
}
.card-unit-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: none;
  background: var(--commerce-neutral);
  color: var(--commerce-text);
  cursor: pointer;
}
.card-unit-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.card-unit-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-height: 44px;
  flex-wrap: wrap;
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid var(--commerce-line);
  background: var(--commerce-canvas);
  cursor: pointer;
  text-align: left;
  transition: all 0.12s ease;
}
.card-unit-option:hover {
  border-color: var(--commerce-action);
  background: color-mix(in srgb, var(--commerce-action) 6%, var(--commerce-canvas));
}
.card-unit-info {
  display: flex;
  align-items: center;
  gap: 4px;
}
.card-unit-name {
  font-size: 12px;
  font-weight: 500;
  color: var(--commerce-text);
}
.card-unit-multiplier {
  font-size: 10px;
  font-weight: 700;
  padding: 0 4px;
  border-radius: 3px;
  background: color-mix(in srgb, var(--commerce-action) 12%, transparent);
  color: var(--commerce-action);
}
.card-unit-price {
  font-size: 12px;
  font-weight: 750;
  color: var(--commerce-heading);
}
.cart-unit-badge-count {
  position: absolute;
  top: -4px;
  right: -4px;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  border-radius: 9999px;
  background: var(--commerce-action);
  color: var(--commerce-paper);
  font-size: 10px;
  font-weight: 750;
  display: flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
  box-shadow: 0 1px 3px color-mix(in srgb, var(--commerce-heading) 20%, transparent);
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
</style>
