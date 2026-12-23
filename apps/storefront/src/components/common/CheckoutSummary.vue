<script setup lang="ts">
import { formatMoney } from '../../utils/formatMoney';
defineProps<{
  itemCount?: number;
  subtotalLabel?: string;
  subtotal: number;
  shippingFee: number;
  shippingDiscount: number;
  couponDiscount: number;
  couponCode?: string | null;
  couponLabel?: string;
  totalLabel?: string;
  prepaidAmount?: number;
  grandTotal: number;
}>()
</script>
<template>
  <div class="summary-row">
    <span class="commerce218-summary-label">{{ subtotalLabel || 'Tạm tính' }}{{ itemCount !== undefined ? ' (' + itemCount + ' sản phẩm)' : '' }}</span>
    <span class="commerce218-summary-value">{{ formatMoney(subtotal) }}</span>
  </div>
  <div class="summary-row">
    <span class="commerce218-summary-label">Phí giao hàng</span>
    <span class="commerce218-summary-value">{{ shippingFee === 0 ? 'Miễn phí' : formatMoney(shippingFee) }}</span>
  </div>
  <div v-if="shippingDiscount > 0" class="summary-row">
    <span class="commerce218-summary-savings">Ưu đãi vận chuyển</span>
    <span class="commerce218-summary-savings commerce218-summary-value">-{{ formatMoney(shippingDiscount) }}</span>
  </div>
  <template v-if="couponDiscount > 0 && (couponCode || couponLabel)">
    <div class="summary-row">
      <span class="commerce218-summary-savings">{{ couponLabel || ('Mã ' + couponCode) }}</span>
      <span class="commerce218-summary-savings commerce218-summary-value">-{{ formatMoney(couponDiscount) }}</span>
    </div>
  </template>
  <div v-if="prepaidAmount != null && prepaidAmount > 0" class="summary-row" data-testid="prepaid-applied">
    <span class="commerce218-summary-label">Thanh toán bằng thẻ</span>
    <span class="commerce218-summary-value">−{{ formatMoney(prepaidAmount) }}</span>
  </div>
  <div class="summary-total-row">
    <span class="commerce218-summary-total-label">{{ totalLabel || 'Tổng cộng' }}</span>
    <span class="summary-total-amount">{{ formatMoney(grandTotal) }}</span>
  </div>
</template>
