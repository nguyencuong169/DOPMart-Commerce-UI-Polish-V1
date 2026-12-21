<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { ArrowRight, TicketPercent } from '@lucide/vue';
import { RouterLink } from 'vue-router';
import { request } from '../../services/customer';
import { formatMoney } from '../../utils/formatMoney';
import { pickHeadlineOffer, type Promotion } from '../../utils/promoSpotlight';

const offer = ref<Promotion>();

onMounted(async () => {
  try {
    offer.value = pickHeadlineOffer(await request<Promotion[]>('/promotions'));
  } catch {
    // The deals page remains available when the promotion preview fails.
    offer.value = undefined;
  }
});
</script>
<template>
  <section id="home-voucher-break" class="deals-voucher" aria-labelledby="deals-voucher-heading">
    <div class="container deals-voucher-inner">
      <div class="deals-voucher-ticket">
        <template v-if="offer">
          <strong>−{{ offer.value }}%</strong>
          <span>{{ offer.code }}</span>
        </template>
        <TicketPercent v-else :size="40" aria-hidden="true" />
      </div>
      <div class="deals-voucher-copy">
        <h2 id="deals-voucher-heading">{{ offer ? 'Giảm thêm cho cả đơn' : 'Mã giảm giá tại DOP Mart' }}</h2>
        <p>
          {{ offer
            ? `Giảm ${offer.value}% cho đơn từ ${formatMoney(offer.minimum)}. Dùng cùng hàng giảm giá và combo, mỗi đơn 1 mã.`
            : 'Xem các mã giảm giá đang có tại DOP Mart.' }}
        </p>
      </div>
      <RouterLink class="home-banner-button home-banner-button--primary deals-voucher-action" to="/deals#deals-vouchers">
        Xem mã giảm giá <ArrowRight :size="16" aria-hidden="true" />
      </RouterLink>
    </div>
  </section>
</template>
