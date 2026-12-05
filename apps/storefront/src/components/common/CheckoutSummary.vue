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
  totalLabel?: string;
  grandTotal: number;
}>()
</script>
<template>
  <div class="summary-row">
    <span style="color: var(--text-muted);">{{ subtotalLabel || 'Tạm tính' }}{{ itemCount !== undefined ? ' (' + itemCount + ' sản phẩm)' : '' }}</span>
    <span style="font-weight: 700;">{{ formatMoney(subtotal) }}</span>
  </div>
  <div class="summary-row">
    <span style="color: var(--text-muted);">Phí giao hàng</span>
    <span style="font-weight: 700;">{{ formatMoney(shippingFee) }}</span>
  </div>
  <div v-if="shippingDiscount > 0" class="summary-row">
    <span style="color: #16A34A; font-weight: 600;">Ưu đãi vận chuyển</span>
    <span style="color: #16A34A; font-weight: 700;">-{{ formatMoney(shippingDiscount) }}</span>
  </div>
  <template v-if="couponDiscount > 0 && couponCode">
    <div class="summary-row">
      <span style="color: var(--primary); font-weight: 600;">Mã {{ couponCode }}</span>
      <span style="color: var(--primary); font-weight: 700;">-{{ formatMoney(couponDiscount) }}</span>
    </div>
  </template>
  <div class="summary-total-row">
    <span style="font-size: 15px; font-weight: 700;">{{ totalLabel || 'Tổng cộng' }}</span>
    <span class="summary-total-amount">{{ formatMoney(grandTotal) }}</span>
  </div>
</template>
