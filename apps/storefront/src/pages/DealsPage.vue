<script setup lang="ts">
import { actions } from '../runtime/storefront';
import { dealsState, hotItems, products, loadProducts, loading } from '../stores/deals';
import { vouchers as demoVouchers, catDealCards } from '../data/dealsData';
import { cartCount } from '../stores/commerce';
import ProductGrid from '../components/ProductGrid.vue';
import VoucherCard from '../components/deals/VoucherCard.vue';
import DealsFilter from '../components/deals/DealsFilter.vue';
import DealsArtwork from '../components/deals/DealsArtwork.vue';
import SectionHeader from '../components/common/SectionHeader.vue';
import { formatMoney } from '../utils/formatMoney';
import { makeProductSvgDataUrl } from '../utils/productArtwork';
import { computed, ref, onMounted } from 'vue';
import * as customer from '../services/customer';

const vouchers = ref(customer.remote ? [] : demoVouchers);
const voucherError = ref(false);
const comboDeals = computed(() => products.filter(p => p.category === 'combo'));
void loadProducts();

onMounted(async () => {
  if (customer.remote)
    try {
      const rows = await customer.request<{ code: string; kind: string; value: number; minimum: number }[]>('/promotions');
      vouchers.value = rows.map(p => ({
        code: p.code,
        title: p.code,
        desc: `${p.kind === 'percent' ? p.value + '%' : formatMoney(p.value)} · Đơn từ ${formatMoney(p.minimum)}`,
        amount: p.kind === 'percent' ? 0 : p.value,
        tone: 'peach',
        icon: 'ticket',
        iconBg: 'var(--primary-tint)',
      }));
    } catch (e) {
      voucherError.value = true;
    }
});

function pick(id: string) {
  dealsState.category = id;
  actions.scrollToSection('deals-hot-shelf');
}
</script>

<template>
  <section aria-label="Ưu đãi và khuyến mãi DOP Mart" class="deals-view active" id="deals-view" lang="vi">
  <!-- Skip link for keyboard users -->
  <a href="#deals-view" class="skip-link">Bỏ qua nội dung chính</a>

  <!-- 1. Hero Banner -->
  <section class="deals-hero" id="deals-hero" aria-labelledby="deals-hero-heading">
    <div class="container">
      <div class="deals-hero-grid">
        <div class="deals-hero-copy">
          <div class="deals-kicker">Ưu đãi đặc biệt</div>
          <h1 class="deals-hero-brand" id="deals-hero-heading">
            DOP&nbsp;Mart
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" stroke-width="2.6" stroke-linecap="round" aria-hidden="true" focusable="false">
              <line x1="4" y1="6" x2="14" y2="9"></line>
              <line x1="6" y1="13" x2="17" y2="13"></line>
              <line x1="4" y1="20" x2="14" y2="17"></line>
            </svg>
          </h1>
          <span class="deals-slogan">Shop Happy. Live Colorful.</span>
          <p class="deals-hero-desc">
            Khám phá combo và các sản phẩm đang có giá ưu đãi tại DOP Mart.
          </p>
          <div class="deals-hero-actions">
            <button class="btn-pill-primary" @click="actions.scrollToSection('deals-combos-sec')">
              Săn ưu đãi ngay →
            </button>
          </div>
        </div>

        <div class="deals-hero-visual">
          <DealsArtwork />
        </div>
      </div>

      <!-- 2. Today's Promo Vouchers Strip -->
      <div class="coupon-strip-card" id="deals-vouchers" aria-labelledby="deals-vouchers-heading">
        <div class="coupon-strip-head">
          <svg class="coupon-strip-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
            <rect x="3" y="4" width="18" height="16" rx="2" ry="2"></rect>
            <line x1="7" y1="8" x2="7" y2="8.01"></line>
            <line x1="7" y1="12" x2="7" y2="12.01"></line>
            <line x1="7" y1="16" x2="7" y2="16.01"></line>
            <line x1="11" y1="8" x2="11" y2="8.01"></line>
            <line x1="11" y1="12" x2="11" y2="12.01"></line>
            <line x1="11" y1="16" x2="11" y2="16.01"></line>
          </svg>
          <div>
            <h2 class="coupon-strip-title" id="deals-vouchers-heading">Mã ưu đãi hôm nay</h2>
            <p class="coupon-strip-desc">
              Sưu tầm mã ngay, tiết kiệm hơn khi mua sắm!
            </p>
          </div>
        </div>

        <div v-if="vouchers.length" class="voucher-strip">
          <VoucherCard v-for="v in vouchers" :key="v.code" :v="v" :is-saved="dealsState.saved.includes(v.code)" @save="actions.saveAndApplyVoucher"/>
        </div>
        <p v-else class="coupon-strip-empty">{{ voucherError ? "Chưa tải được mã ưu đãi. Vui lòng thử lại sau." : "Hiện chưa có mã ưu đãi nào." }}</p>
      </div>
    </div>
  </section>

  <!-- 3. 'Combo ưu đãi — Tiết kiệm hơn mỗi ngày' -->
  <section id="deals-combos-sec" class="section-block" aria-labelledby="deals-combos-heading">
    <div class="container">
      <SectionHeader
        title="Combo ưu đãi"
        headingId="deals-combos-heading"
        actionLabel="Xem tất cả combo →"
        @action="actions.openCollection('Tất cả Combo tiết kiệm', 'combo')"
      >
        <template #eyebrow>Tiết kiệm hơn mỗi ngày</template>
      </SectionHeader>

      <div class="combo-deals-grid" id="deals-combos-grid">
        <article
          v-for="c in comboDeals"
          :key="c.id"
          class="combo-card"
          @click="actions.openDetail(c.id)"
        >
          <div class="combo-card-body">
            <div class="combo-card-badge">{{ c.badge }}</div>
            <div class="combo-card-name">{{ c.name }}</div>
            <div class="combo-card-media">
              <img
                :src="makeProductSvgDataUrl(c.artType)"
                :alt="c.name"
                class="combo-card-img"
                width="160"
                height="150"
              />
            </div>
            <div class="combo-card-price-row">
              <div v-if="c.oldPrice && c.oldPrice > c.price" class="combo-card-price-was">{{ formatMoney(c.oldPrice) }}</div>
              <div class="combo-card-price-now">{{ formatMoney(c.price) }}</div>
            </div>
            <button class="combo-card-cta" @click.stop="actions.addToCart(c.id, 1)" aria-label="Thêm vào giỏ">
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <circle cx="9" cy="21" r="1.1"></circle>
                <circle cx="20" cy="21" r="1.1"></circle>
                <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
              </svg>
            </button>
            <div class="combo-card-corner"></div>
          </div>
        </article>
      </div>
    </div>
  </section>

  <!-- 4. 'Ưu đãi theo danh mục' Category Cards -->
  <section id="deals-category-sec" class="section-block" aria-labelledby="deals-category-heading">
    <div class="container">
      <SectionHeader
        title="Ưu đãi theo danh mục"
        actionLabel="Xem tất cả ưu đãi →"
        @action="actions.scrollToSection('deals-hot-shelf')"
      />

      <div class="cat-deals-grid" id="deals-category-grid">
        <div v-for="card in catDealCards" :key="card.id" class="cat-deal-card" :class="card.tone" role="button" tabindex="0" @click="pick(card.id)" @keydown.enter="pick(card.id)" @keydown.space="pick(card.id)">
          <div class="cat-deal-content">
            <div class="cat-deal-badge">{{ customer.remote ? "Khám phá" : card.prefix + " " + card.discount }}</div>
            <div class="cat-deal-title">{{ card.title }}</div>
          </div>
          <div class="cat-deal-art">
            <img :src="makeProductSvgDataUrl(card.art)" :alt="card.title" class="cat-img" width="84" height="72" />
          </div>
          <span class="cat-deal-arrow">→</span>
        </div>
      </div>
    </div>
  </section>

  <!-- 5. 'Săn deal hot trong tuần' with Filter Chips -->
  <section id="deals-hot-shelf" class="section-block" aria-labelledby="deals-hot-heading">
    <div class="container">
      <SectionHeader
        title="Săn deal hot trong tuần"
        :action-label="`Đến giỏ hàng (${cartCount}) →`"
        @action="actions.switchView('cart')"
      >
        <template #eyebrow>Khám phá các sản phẩm đang được giảm giá</template>
      </SectionHeader>

      <DealsFilter v-model="dealsState.category"/>

      <div id="deals-hot-grid">
        <div v-if="loading" class="hot-shelf-loading">
          <div class="loading-skeleton"></div>
          <div class="loading-skeleton"></div>
          <div class="loading-skeleton"></div>
          <div class="loading-skeleton"></div>
        </div>
        <div v-else-if="hotItems.length === 0" class="hot-shelf-empty">
          <p class="empty-message">Hiện chưa có deal nào trong tuần.</p>
        </div>
        <div v-else class="product-grid">
          <ProductGrid :items="hotItems" @open="actions.openDetail" @wish="actions.toggleWish" @add="actions.addToCart"/>
        </div>
      </div>
    </div>
  </section>
</section>
</template>
