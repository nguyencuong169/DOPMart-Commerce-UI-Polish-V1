<script setup lang="ts">
import { ArrowRight, ChevronRight, Gift, MessageCircle, Search, Store, Tag } from '@lucide/vue';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import {
  hasPartnerStoresSnapshot, loadPartnerStores, partnerStores,
  partnerStoresError, partnerStoresLoading,
} from '../../stores/catalog';
import { connected, sessionReady } from '../../services/customer';
import { CLASSIFIED_TYPES } from '../../utils/classifiedRules';
import { formatMoney } from '../../utils/formatMoney';
import { selectHomeCommunityOffers, type HomeCommunityOffer } from '../../utils/homeCommunity';

const section = ref<HTMLElement | null>(null);
const hasRequested = ref(false);
const marketOffers = computed(() => partnerStoresLoading.value || partnerStoresError.value ||
  !hasRequested.value || !hasPartnerStoresSnapshot.value ? [] : selectHomeCommunityOffers(partnerStores));
const guestBoard = computed(() => sessionReady.value && !connected.value);
const boardRoute = computed(() => guestBoard.value
  ? {name: 'login', query: {redirect: '/rao-vat'}}
  : {name: 'classifieds'});
// Categories only: the board has no bounded public preview endpoint. Do not
// request the full authenticated feed (including the viewer's own posts) here.
const boardTopics = [
  {name: 'Cần bán', icon: Tag},
  {name: 'Tặng đồ', icon: Gift},
  {name: 'Tìm đồ thất lạc', icon: Search},
] as const;
const topics = boardTopics.filter(topic => CLASSIFIED_TYPES.includes(topic.name));
const offerRoute = (offer: HomeCommunityOffer) => ({
  name: 'pdp', query: {id: offer.productId, homeUnit: offer.unitId},
});

let observer: IntersectionObserver | undefined;
let refreshTimer: number | undefined;
let nearViewport = false;
function refreshMarket() {
  if (nearViewport && !document.hidden) {
    hasRequested.value = true;
    void loadPartnerStores();
  }
}
function retryMarket() {
  hasRequested.value = true;
  void loadPartnerStores(true);
}
onMounted(() => {
  if (!('IntersectionObserver' in window) || !section.value) {
    nearViewport = true;
    refreshMarket();
  } else {
    observer = new IntersectionObserver(entries => {
      nearViewport = entries.some(entry => entry.isIntersecting);
      if (nearViewport) refreshMarket();
    }, {rootMargin: '160px 0px'});
    observer.observe(section.value);
  }
  document.addEventListener('visibilitychange', refreshMarket);
  window.addEventListener('online', refreshMarket);
  refreshTimer = window.setInterval(refreshMarket, 25_000);
});
onBeforeUnmount(() => {
  observer?.disconnect();
  if (refreshTimer !== undefined) window.clearInterval(refreshTimer);
  document.removeEventListener('visibilitychange', refreshMarket);
  window.removeEventListener('online', refreshMarket);
});
</script>

<template>
  <section ref="section" id="home-community" class="section-block home-community" aria-labelledby="community-heading">
    <div class="container">
      <header class="community-heading">
        <p>DOP COMMUNITY</p>
        <h2 id="community-heading">Gần hơn mỗi ngày.</h2>
      </header>
      <div class="community-grid">
        <article class="community-panel community-panel--market" aria-labelledby="community-market-heading">
          <header class="community-banner">
            <span class="community-icon"><Store :size="26" :stroke-width="1.6" aria-hidden="true" /></span>
            <div class="community-copy">
              <p class="community-eyebrow">Mua sắm cùng đồng nghiệp</p>
              <h3 id="community-market-heading">Gian hàng liên kết</h3>
              <p class="community-description">Chọn món từ các quầy do đồng nghiệp tự vận hành.</p>
              <RouterLink :to="{name: 'partner-market'}" class="community-cta">
                Khám phá <ArrowRight :size="16" aria-hidden="true" />
              </RouterLink>
            </div>
          </header>
          <div class="community-content">
            <div class="community-content-heading">
              <strong>Món tiêu biểu từ gian hàng</strong>
            </div>
            <ul v-if="marketOffers.length" class="community-offers">
              <li v-for="offer in marketOffers" :key="offer.productId">
                <RouterLink :to="offerRoute(offer)" class="community-offer">
                  <span class="community-offer-copy">
                    <b>{{ offer.productName }}</b>
                    <small><Store :size="13" aria-hidden="true" />{{ offer.storeName }}</small>
                  </span>
                  <span class="community-offer-value">
                    <strong>{{ formatMoney(offer.price) }}</strong>
                    <small>{{ offer.unitName }}</small>
                  </span>
                  <ChevronRight :size="15" aria-hidden="true" class="community-chevron" />
                </RouterLink>
              </li>
            </ul>
            <div v-else class="community-status" role="status">
              <p v-if="!hasRequested || partnerStoresLoading" :aria-busy="partnerStoresLoading || undefined">
                {{ hasRequested ? 'Đang cập nhật món từ gian hàng…' : 'Khám phá các quầy hàng của đồng nghiệp.' }}
              </p>
              <template v-else-if="partnerStoresError || !hasPartnerStoresSnapshot">
                <p>Chưa cập nhật được món từ gian hàng.</p>
                <button type="button" class="community-retry" @click="retryMarket">Thử lại</button>
              </template>
              <p v-else>Chưa có món sẵn hàng để giới thiệu. Xem các quầy để biết thêm.</p>
            </div>
          </div>
        </article>
        <article class="community-panel community-panel--board" aria-labelledby="community-board-heading">
          <header class="community-banner">
            <span class="community-icon"><MessageCircle :size="26" :stroke-width="1.6" aria-hidden="true" /></span>
            <div class="community-copy">
              <p class="community-eyebrow">Kết nối văn phòng</p>
              <h3 id="community-board-heading">Rao vặt nội bộ</h3>
              <p class="community-description">Trao đổi, mua bán, cho tặng và chia sẻ cùng nhau.</p>
              <RouterLink :to="boardRoute" class="community-cta">
                {{ guestBoard ? 'Đăng nhập xem tin' : 'Xem bảng tin' }} <ArrowRight :size="16" aria-hidden="true" />
              </RouterLink>
            </div>
          </header>
          <div class="community-content">
            <div class="community-content-heading"><strong>Khám phá bảng tin</strong></div>
            <ul class="community-topics" aria-label="Chuyên mục rao vặt">
              <li v-for="topic in topics" :key="topic.name">
                <component :is="topic.icon" :size="14" aria-hidden="true" />{{ topic.name }}
              </li>
            </ul>
            <p class="community-note">{{ guestBoard ? 'Đăng nhập để xem bài đăng của đồng nghiệp.' : 'Bảng tin dành riêng cho đồng nghiệp.' }}</p>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>

<style scoped>
.home-community {
  /* V1 only: use the original lower-page canvas; retain the banner tones. */
  box-sizing: border-box;
  margin: 0;
  inline-size: 100%;
  max-inline-size: none;
  padding: var(--commerce-section-gap) calc(max(0px, (100% - var(--container-max-width)) / 2) + var(--commerce-page-gutter));
  background: var(--home-community-ground, var(--commerce-canvas));
}
.home-community > .container {
  inline-size: 100%;
  max-inline-size: none;
  margin: 0;
  padding: 0;
}
.community-heading { display: grid; gap: 3px; margin-block-end: var(--space-3); color: var(--commerce-action-hover); }
.community-heading p {
  color: var(--commerce-action-hover);
  margin: 0;
  font: 750 var(--commerce-caption-size)/1.35 var(--font-body);
  letter-spacing: .08em;
}
.community-heading h2 {
  color: var(--commerce-action-hover);
  margin: 0;
  font: italic 850 clamp(23px,2.2vw,30px)/1.15 var(--font-heading);
  letter-spacing: -.035em;
}
.community-grid {
  display: grid;
  grid-template-columns: repeat(2,minmax(0,1fr));
  gap: var(--space-3);
  align-items: stretch;
}
.community-panel {
  --community-ink: color-mix(in srgb,var(--commerce-status-info) 66%,var(--commerce-ink));
  --community-tint: var(--commerce-promo-gold);
  display: flex;
  flex-direction: column;
  min-inline-size: 0;
  border-radius: var(--commerce-panel-radius);
  overflow: hidden;
  border: 1px solid var(--v1-border);
  background: var(--commerce-paper);
}
.community-panel--board {
  --community-ink: color-mix(in srgb,var(--commerce-action-hover) 72%,var(--commerce-ink));
}
.community-banner {
  display: grid;
  grid-template-columns: auto minmax(0,1fr);
  align-items: start;
  gap: var(--space-3);
  padding: var(--space-5);
  color: var(--commerce-paper);
  background: var(--community-ink);
  flex: 1 0 auto;
}
.community-icon {
  display: grid;
  place-items: center;
  inline-size: 48px;
  block-size: 48px;
  border-radius: var(--commerce-control-radius);
  border: 1px solid color-mix(in srgb,var(--commerce-paper) 25%,transparent);
  background: color-mix(in srgb,var(--commerce-paper) 10%,transparent);
  color: var(--community-tint);
}
.community-copy {
  display: grid;
  grid-template-columns: minmax(0,1fr) auto;
  gap: var(--space-1) var(--space-2);
  align-items: center;
  min-inline-size: 0;
}
.community-eyebrow {
  grid-column: 1/-1;
  color: var(--community-tint);
  margin: 0;
  text-transform: uppercase;
  font: 750 var(--commerce-caption-size)/1.35 var(--font-body);
  letter-spacing: .055em;
}
.community-copy h3 {
  color: var(--commerce-paper);
  grid-column: 1/-1;
  margin: 0;
  font: italic 850 clamp(21px,2vw,29px)/1.15 var(--font-heading);
  letter-spacing: -.025em;
}
.community-description {
  margin: 0;
  color: color-mix(in srgb,var(--commerce-paper) 93%,var(--community-tint));
  font: 450 var(--commerce-body-size)/var(--commerce-body-leading) var(--font-body);
  overflow-wrap: anywhere;
}
.community-cta {
  display: inline-flex;
  justify-content: center;
  align-items: center;
  gap: var(--space-2);
  min-block-size: var(--commerce-touch);
  padding: 0 var(--space-3);
  background: var(--community-tint);
  color: var(--community-ink);
  font: 750 var(--commerce-caption-size)/1.35 var(--font-body);
  text-decoration: none;
  border-radius: 999px;
  white-space: nowrap;
  justify-self: end;
}
.community-cta:hover {
  background: color-mix(in srgb,var(--community-tint) 80%,var(--commerce-paper));
}
.community-cta:focus-visible {
  outline: 2px solid var(--commerce-paper);
  outline-offset: 3px;
}
.community-content {
  min-block-size: 112px;
  display: grid;
  gap: var(--space-2);
  align-content: start;
  padding: var(--space-3) var(--space-4);
  color: var(--commerce-ink);
}
.community-content-heading {
  color: var(--community-ink);
  font: 700 var(--commerce-caption-size)/1.4 var(--font-body);
}
.community-offers {
  display: grid;
  grid-template-columns: repeat(2,minmax(0,1fr));
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}
.community-offer {
  box-sizing: border-box;
  display: grid;
  grid-template-columns: minmax(0,1fr) auto auto;
  gap: var(--space-1);
  align-items: center;
  min-block-size: 54px;
  padding: var(--space-2);
  background: var(--v1-surface-warm);
  border: 1px solid var(--v1-border);
  border-radius: var(--commerce-control-radius);
  color: var(--commerce-ink);
  text-decoration: none;
}
.community-offer:hover { border-color: var(--community-ink); }
.community-offer-copy, .community-offer-value { display: grid; gap: 2px; min-inline-size: 0; }
.community-offer-copy b {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
  font: 700 var(--commerce-caption-size)/1.3 var(--font-body);
}
.community-offer small {
  color: var(--commerce-muted);
  font: 500 var(--commerce-caption-size)/1.35 var(--font-body);
  overflow-wrap: anywhere;
}
.community-offer-copy small {
  display: flex;
  gap: 3px;
  align-items: center;
}
.community-offer-copy svg { flex: none; }
.community-offer-value { text-align: end; max-inline-size: 8em; }
.community-offer strong {
  color: var(--commerce-action-hover);
  font: 750 var(--commerce-caption-size)/1.35 var(--font-body);
  white-space: nowrap;
}
.community-chevron { color: var(--community-ink); }
.community-topics {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  padding: 0;
  margin: 0;
  list-style: none;
}
.community-topics li {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  padding: 5px var(--space-2);
  border-radius: 999px;
  background: var(--v1-surface-warm);
  border: 1px solid var(--v1-border);
  font: 650 var(--commerce-caption-size)/1.35 var(--font-body);
  color: var(--community-ink);
}
.community-note, .community-status p {
  margin: 0;
  color: var(--commerce-muted);
  font: 450 var(--commerce-caption-size)/1.5 var(--font-body);
}
.community-status {
  min-block-size: 44px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}
.community-retry {
  flex: none;
  min-block-size: var(--commerce-touch);
  padding-inline: var(--space-2);
  color: var(--commerce-action-hover);
  font: 700 var(--commerce-caption-size)/1.35 var(--font-body);
}
.community-offer:focus-visible, .community-retry:focus-visible {
  outline: 2px solid var(--commerce-focus);
  outline-offset: 2px;
}
@media (max-width: 1070px) {
  .community-copy { grid-template-columns: minmax(0,1fr); }
  .community-cta { justify-self: start; }
  .community-offers { grid-template-columns: minmax(0,1fr); }
}
@media (max-width: 767px) {
  .home-community { padding-block: var(--space-3); }
  .community-grid { grid-template-columns: minmax(0,1fr); gap: var(--space-2); }
  .community-banner { gap: var(--space-2); padding: var(--space-3); }
  .community-icon { inline-size: 40px; block-size: 40px; }
  .community-content { min-block-size: 0; padding: var(--space-3); }
}
</style>
