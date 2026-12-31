<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref } from 'vue';
import { ArrowRight, TicketPercent } from '@lucide/vue';
import { RouterLink } from 'vue-router';
import DopAsyncButton from '../common/DopAsyncButton.vue';
import HomeRewardsStage from './HomeRewardsStage.vue';
import { request } from '../../services/customer';
import { formatMoney } from '../../utils/formatMoney';
import { pickHeadlineOffer, validPromotionSnapshot, currentlyAdvertisablePromotions, type Promotion, type TimedPromotion } from '../../utils/promoSpotlight';

const v1 = __STOREFRONT_DESIGN__ === 'v1';
const offer = ref<Promotion>();
const status = ref<'loading' | 'available' | 'empty' | 'error'>('loading');
const refreshingAdvertised = ref(false);
const compact = computed(() => status.value !== 'available' && !refreshingAdvertised.value);
const statusHeading = computed(() => ({
  loading: refreshingAdvertised.value ? 'Đang xác minh mã ưu đãi…' : 'Đang tải mã ưu đãi…',
  available: 'Mã giảm giá tại DOP Mart',
  empty: 'Chưa có mã ưu đãi đang áp dụng',
  error: 'Chưa tải được mã ưu đãi',
}[status.value]));

let alive=true;
let pending: AbortController|undefined;
let refreshTimer: ReturnType<typeof setInterval>|undefined;
let expiryTimer: ReturnType<typeof setTimeout>|undefined;
const busy=ref(false);
let refreshQueued = false;
let refreshScheduled = false;
function drainRefresh() {
  if (!alive || document.hidden || pending || !refreshQueued || refreshScheduled) return;
  refreshScheduled = true;
  queueMicrotask(() => {
    refreshScheduled = false;
    if (!alive || document.hidden || pending || !refreshQueued) return;
    refreshQueued = false;
    void refreshOffers();
  });
}
function refreshVisible() {
  if (!alive || document.hidden) return;
  refreshQueued = true;
  drainRefresh();
}
async function refreshOffers() {
  if(!alive || pending)return;
  const controller=new AbortController();
  pending=controller;
  busy.value=true;
  if (v1 && status.value==='available') {
    refreshingAdvertised.value = true;
    offer.value = undefined;
    status.value = 'loading';
    clearTimeout(expiryTimer); expiryTimer = undefined;
  }
  try {
    const rows = await request<TimedPromotion[]>('/promotions','GET',undefined,controller.signal);
    if(!alive || controller.signal.aborted)return;
    if (v1 && refreshQueued) {
      // A newer invalidation arrived while this snapshot was in flight.
      // Do not re-advertise this superseded offer while the trailing read runs.
      offer.value = undefined; status.value = 'loading';
      clearTimeout(expiryTimer); expiryTimer = undefined;
      return;
    }
    if (!Array.isArray(rows) || (v1 && !validPromotionSnapshot(rows))) throw new Error('Invalid voucher catalog');
    const now=Date.now();
    const valid=v1 ? currentlyAdvertisablePromotions(rows,now) : rows.filter(row=>row && typeof row.code==='string' && (!row.endsAt || Date.parse(row.endsAt)>now));
    offer.value = pickHeadlineOffer(valid);
    status.value = valid.length > 0 ? 'available' : 'empty';
    clearTimeout(expiryTimer);
    // The server owns eligibility. Stop advertising the current snapshot at
    // its earliest known expiry, even if the network has become unavailable.
    const end=Math.min(...valid.map(row=>row.endsAt?Date.parse(row.endsAt):Infinity));
    if(v1 && Number.isFinite(end) && end-now<=2_147_483_647)expiryTimer=setTimeout(()=>{
      // Expired does not mean a request is running (the tab may be hidden).
      if(status.value==='available'){offer.value=undefined;status.value='empty';refreshVisible();}
    },Math.max(0,end-now));
  } catch {
    if(!alive || controller.signal.aborted)return;
    // An invalidated snapshot no longer owns an expiry timer.
    clearTimeout(expiryTimer);expiryTimer=undefined;
    // Never promote an offer whose availability cannot be confirmed.
    offer.value = undefined;
    status.value = 'error';
  } finally {pending=undefined;busy.value=false;refreshingAdvertised.value=false;if(v1)drainRefresh();}
}
onMounted(()=>{
  void refreshOffers();
  if(!v1)return;
  window.addEventListener('focus',refreshVisible);
  window.addEventListener('online',refreshVisible);
  document.addEventListener('visibilitychange',refreshVisible);
  refreshTimer=setInterval(refreshVisible,25_000);
});
onBeforeUnmount(()=>{
  alive=false;pending?.abort();clearTimeout(expiryTimer);clearInterval(refreshTimer);
  window.removeEventListener('focus',refreshVisible);
  window.removeEventListener('online',refreshVisible);
  document.removeEventListener('visibilitychange',refreshVisible);
});
</script>
<template>
  <section id="home-voucher-break" class="deals-voucher" :class="{'deals-voucher--compact': compact,'home-reward':v1}" :data-voucher-status="status" aria-labelledby="deals-voucher-heading" :aria-busy="busy || undefined">
    <HomeRewardsStage v-if="v1" :offer="offer" :status="status" :status-heading="statusHeading" :busy="busy" @retry="refreshOffers"/>
    <div v-else class="container deals-voucher-inner">
      <div class="deals-voucher-ticket">
        <template v-if="offer">
          <strong>−{{ offer.value }}%</strong>
          <span>{{ offer.code }}</span>
        </template>
        <TicketPercent v-else :size="compact ? 24 : 40" aria-hidden="true" />
      </div>
      <div class="deals-voucher-copy">
        <h2 id="deals-voucher-heading" aria-live="polite">{{ offer ? 'Ưu đãi món nguyên giá' : statusHeading }}</h2>
        <p v-if="!compact">
          {{ offer
            ? `Giảm ${offer.value}% cho món lẻ nguyên giá từ ${formatMoney(offer.minimum)}. Mỗi đơn 1 mã, không giảm trên combo hoặc món đã giảm.`
            : refreshingAdvertised ? 'Đang xác minh mã ưu đãi tại DOP Mart.' : 'Xem các mã giảm giá đang có tại DOP Mart.' }}
        </p>
        <DopAsyncButton
          v-if="v1 && status === 'error'"
          variant="outline"
          icon="refresh"
          lock-width
          live
          class="btn-secondary home-banner-button"
          :phase="busy ? 'checking' : 'retry'"
          :phase-labels="{ checking: 'Đang tải lại…', retry: 'Thử lại' }"
          :label="busy ? 'Đang tải lại…' : 'Thử lại'"
          :disabled="busy"
          @click="refreshOffers"
        />
      </div>
      <RouterLink class="btn-primary home-banner-button home-banner-button--primary deals-voucher-action" to="/deals#deals-vouchers">
        {{ compact ? 'Kho mã ưu đãi' : 'Xem mã giảm giá' }} <ArrowRight :size="16" aria-hidden="true" />
      </RouterLink>
    </div>
  </section>
</template>
