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
  prepaidBalance?: number;
  prepaidRemaining?: number;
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
  <div v-if="prepaidAmount != null && prepaidAmount > 0" class="checkout-prepaid-choice" data-testid="prepaid-applied">
    <div v-if="prepaidBalance != null" class="summary-row"><span>Số dư thẻ</span><span>{{ formatMoney(prepaidBalance) }}</span></div>
    <div class="summary-row"><span class="commerce218-summary-label">Thanh toán bằng thẻ</span><strong class="commerce218-summary-value">−{{ formatMoney(prepaidAmount) }}</strong></div>
    <div v-if="prepaidRemaining != null" class="summary-row"><span>Số dư sau đơn</span><strong>{{ formatMoney(prepaidRemaining) }}<small v-if="prepaidRemaining === 0"> · Dùng hết</small></strong></div>
  </div>
  <div class="summary-total-row">
    <span class="commerce218-summary-total-label">{{ totalLabel || 'Tổng cộng' }}</span>
    <span class="summary-total-amount">{{ formatMoney(grandTotal) }}</span>
  </div>
</template>
