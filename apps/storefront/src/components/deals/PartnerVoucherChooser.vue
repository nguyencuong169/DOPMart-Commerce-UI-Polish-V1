<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { availablePartnerVouchers, dealsState, loadPartnerVouchers } from '../../stores/deals';
import { formatMoney } from '../../utils/formatMoney';
import DopAsyncButton from '../common/DopAsyncButton.vue';

const props = defineProps<{ storeId: string; code?: string; disabled?: boolean; error?: string; checkingCode?: string; errorId?: string }>();
const emit = defineEmits<{ pick: [code: string]; clear: [] }>();
const offers = computed(() =>
  availablePartnerVouchers(props.storeId).filter(offer => offer.code !== props.code || props.checkingCode === offer.code),
);
onMounted(() => {
  if (!dealsState.partnerOffers.length) void loadPartnerVouchers();
});

function offerLabel(offer: (typeof offers.value)[number]): string {
  const discount = offer.kind === 'percent' ? `${offer.value}%` : formatMoney(offer.value ?? 0);
  const parts = [`${offer.code} · giảm ${discount}`];
  if (offer.saved) parts.push('Đã lưu');
  if (offer.minimum) parts.push(`từ ${formatMoney(offer.minimum)}`);
  if (offer.accountLimit) parts.push(`${offer.accountLimit} lượt`);
  return parts.join(' · ');
}
const clearPhaseLabels = { idle: 'Bỏ mã gian hàng này', pending: 'Đang gỡ mã…' };
const offerPhaseLabelsById = computed(() => new Map(
  offers.value.map(offer => [offer.id, { idle: offerLabel(offer), checking: `${offer.code} · Đang kiểm tra…` }]),
));
</script>
<template>
  <div>
    <p v-if="error" :id="errorId" class="checkout25-error" role="alert">{{ error }}</p>
    <DopAsyncButton
      v-if="code || checkingCode === ''"
      variant="ghost"
      icon="none"
      lock-width
      class="purchase-text-link"
      :phase="checkingCode === '' ? 'pending' : 'idle'"
      :label="checkingCode === '' ? 'Đang gỡ mã…' : 'Bỏ mã gian hàng này'"
      :phase-labels="clearPhaseLabels"
      :disabled="disabled"
      @click="emit('clear')"
    />
    <details v-if="offers.length" class="cart215-vouchers">
      <summary class="purchase-text-link">Chọn voucher của gian hàng ({{ offers.length }})</summary>
      <div class="customer216-voucher-actions">
        <DopAsyncButton
          v-for="offer in offers"
          :key="offer.id"
          variant="outline"
          icon="none"
          :lock-width="false"
          class="purchase-btn purchase-btn-outline"
          :phase="checkingCode === offer.code ? 'checking' : 'idle'"
          :label="checkingCode === offer.code ? `${offer.code} · Đang kiểm tra…` : offerLabel(offer)"
          :phase-labels="offerPhaseLabelsById.get(offer.id)"
          :aria-pressed="code === offer.code && checkingCode !== offer.code"
          :disabled="disabled || code === offer.code"
          @click="emit('pick', offer.code)"
        />
      </div>
    </details>
    <p v-else-if="dealsState.partnerError" class="purchase-note">
      {{ dealsState.partnerError }}
      <button type="button" class="purchase-text-link" @click="loadPartnerVouchers(true)">Thử lại</button>
    </p>
  </div>
</template>
