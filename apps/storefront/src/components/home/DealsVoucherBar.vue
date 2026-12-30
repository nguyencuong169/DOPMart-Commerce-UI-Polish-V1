<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { ArrowRight, TicketPercent } from '@lucide/vue';
import { RouterLink } from 'vue-router';
import { request } from '../../services/customer';
import { formatMoney } from '../../utils/formatMoney';
import { pickHeadlineOffer, type Promotion } from '../../utils/promoSpotlight';

const offer = ref<Promotion>();
const status = ref<'loading' | 'available' | 'empty' | 'error'>('loading');
const compact = computed(() => status.value !== 'available');
const statusHeading = computed(() => ({
  loading: 'Đang tải mã ưu đãi…',
  available: 'Mã giảm giá tại DOP Mart',
  empty: 'Chưa có mã ưu đãi đang áp dụng',
  error: 'Chưa tải được mã ưu đãi',
}[status.value]));

onMounted(async () => {
  try {
    const rows = await request<Promotion[]>('/promotions');
    if (!Array.isArray(rows)) throw new Error('Invalid voucher catalog');
    offer.value = pickHeadlineOffer(rows);
    status.value = rows.length > 0 ? 'available' : 'empty';
  } catch {
    // The deals page remains available when the promotion preview fails.
    offer.value = undefined;
    status.value = 'error';
  }
});
</script>
<template>
  <section id="home-voucher-break" class="deals-voucher" :class="{'deals-voucher--compact': compact}" :data-voucher-status="status" aria-labelledby="deals-voucher-heading">
    <div class="container deals-voucher-inner">
      <div class="deals-voucher-ticket">
        <template v-if="offer">
          <strong>−{{ offer.value }}%</strong>
          <span>{{ offer.code }}</span>
        </template>
        <TicketPercent v-else :size="compact ? 24 : 40" aria-hidden="true" />
      </div>
      <div class="deals-voucher-copy">
        <h2 id="deals-voucher-heading">{{ offer ? 'Ưu đãi món nguyên giá' : statusHeading }}</h2>
        <p v-if="!compact">
          {{ offer
            ? `Giảm ${offer.value}% cho món lẻ nguyên giá từ ${formatMoney(offer.minimum)}. Mỗi đơn 1 mã, không giảm trên combo hoặc món đã giảm.`
            : 'Xem các mã giảm giá đang có tại DOP Mart.' }}
        </p>
      </div>
      <RouterLink class="btn-primary home-banner-button home-banner-button--primary deals-voucher-action" to="/deals#deals-vouchers">
        {{ compact ? 'Kho mã ưu đãi' : 'Xem mã giảm giá' }} <ArrowRight :size="16" aria-hidden="true" />
      </RouterLink>
    </div>
  </section>
</template>
