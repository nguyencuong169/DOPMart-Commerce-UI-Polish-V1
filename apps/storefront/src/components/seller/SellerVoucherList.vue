<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import DopAsyncButton from '../common/DopAsyncButton.vue';
const v1=__STOREFRONT_DESIGN__==='v1';
import { sellerDate, sellerVnd, type SellerVoucher } from '../../composables/useSellerConsole';
import { nextSellerVoucherBoundary, sellerVoucherRemaining, sellerVoucherState, sellerVoucherStateLabels } from '../../utils/sellerVoucherState';

const props = defineProps<{ items: SellerVoucher[]; busy: boolean; usageFailed: boolean; usageBusy: boolean }>();
const emit = defineEmits<{ edit: [item: SellerVoucher]; retryUsage: [] }>();
const now = ref(Date.now());
let timer: number | undefined;
function updateClock() {
  window.clearTimeout(timer);
  now.value = Date.now();
  const next = nextSellerVoucherBoundary(props.items, now.value);
  if (next !== null) timer = window.setTimeout(updateClock, Math.min(next - now.value, 60_000));
}
onMounted(() => {
  updateClock();
  window.addEventListener('focus', updateClock);
  document.addEventListener('visibilitychange', updateClock);
});
onUnmounted(() => {
  window.clearTimeout(timer);
  window.removeEventListener('focus', updateClock);
  document.removeEventListener('visibilitychange', updateClock);
});
watch(() => props.items, updateClock);
const reserveRetryUsageLabels = ['Đang cập nhật…', 'Thử cập nhật số lượt'];
</script>

<template>
  <p v-if="usageFailed" class="seller-note" role="status">Chưa cập nhật được số lượt. Đang giữ số liệu lần trước.</p>
  <DopAsyncButton v-if="v1&&usageFailed" class="seller-use-button" variant="outline" icon="refresh" :label="usageBusy?'Đang cập nhật…':'Thử cập nhật số lượt'" :reserve-labels="reserveRetryUsageLabels" :phase="usageBusy?'checking':'retry'" :disabled="busy" @click="emit('retryUsage')"/>
  <button v-else-if="usageFailed" type="button" class="seller-use-button" :disabled="busy || usageBusy" @click="emit('retryUsage')">
    Thử cập nhật số lượt
  </button>
  <ul v-if="items.length" class="seller-voucher-list" aria-label="Voucher của gian hàng">
    <li v-for="voucher in items" :key="voucher.id" class="seller-voucher-row">
      <span class="seller-voucher-value">−{{ voucher.kind === 'percent' ? voucher.value + '%' : sellerVnd(voucher.value) }}</span>
      <div class="seller-voucher-copy">
        <strong>{{ voucher.code }}</strong>
        <small>Đơn quầy từ {{ sellerVnd(voucher.minimum) }}</small>
        <small v-if="sellerVoucherRemaining(voucher) !== null">Còn {{ sellerVoucherRemaining(voucher) }} / {{ voucher.quantityLimit }} lượt</small>
        <small v-if="voucher.startsAt">Từ <time :datetime="voucher.startsAt">{{ sellerDate(voucher.startsAt) }}</time></small>
        <small v-if="voucher.endsAt">Đến <time :datetime="voucher.endsAt">{{ sellerDate(voucher.endsAt) }}</time></small>
      </div>
      <span class="seller-voucher-state" :data-state="sellerVoucherState(voucher, now)"
        :data-active="sellerVoucherState(voucher, now) === 'active'">{{ sellerVoucherStateLabels[sellerVoucherState(voucher, now)] }}</span>
      <button type="button" class="seller-use-button" :aria-label="'Sửa voucher ' + voucher.code" :disabled="busy" @click="emit('edit', voucher)">Sửa</button>
    </li>
  </ul>
</template>
