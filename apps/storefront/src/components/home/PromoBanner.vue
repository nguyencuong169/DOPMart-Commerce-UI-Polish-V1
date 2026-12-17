<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { ArrowRight, Package, TicketPercent } from '@lucide/vue';
import { RouterLink } from 'vue-router';
import { request } from '../../services/customer';
import { formatMoney } from '../../utils/formatMoney';
import { actions } from '../../runtime/storefront';
import { categories, products } from '../../stores/catalog';
import { resolveCategoryImageUrl } from '../../utils/productArtwork';
import { comboDealsOf, maxComboSaving, pickHeadlineOffer, pickSpotlightCombo, type Promotion } from '../../utils/promoSpotlight';
import CatalogProductArtwork from '../common/CatalogProductArtwork.vue';
const props = defineProps<{ loading?: boolean }>();
const comboDeals = computed(() => comboDealsOf(products));
const featuredCombo = computed(() => pickSpotlightCombo(comboDeals.value));
const comboMaxSaving = computed(() => maxComboSaving(comboDeals.value));
const comboDescription = computed(() => comboMaxSaving.value > 0
  ? `Tiết kiệm đến ${comboMaxSaving.value}%.`
  : 'Mua trọn bộ, tiết kiệm hơn mua lẻ.');
const comboCategoryImage = computed(() => {
  const icon = categories.find(category => category.id === 'combo')?.icon || 'uploads/categories/combo.webp';
  return resolveCategoryImageUrl(icon);
});
const comboArtFailed = ref(false);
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
  <section class="section-block" id="promo-banners" aria-label="Gợi ý mua sắm">
    <div class="container" data-reveal>
      <div v-if="props.loading" class="promo-skeleton promo-grid" aria-busy="true">
        <div class="skeleton-row skeleton-promo"></div>
        <div class="skeleton-row skeleton-promo"></div>
      </div>
      <div v-else class="promo-grid">
        <article class="home-banner promo-card promo-card--combo">
          <div class="promo-copy">
            <h2 class="home-banner-title">Combo ăn vặt,<span>rẻ hơn mua lẻ</span></h2>
            <p class="home-banner-description">{{ comboDescription }}</p>
            <div class="promo-actions">
              <button type="button" class="home-banner-button home-banner-button--primary" @click="actions.openCollection('Combo Tiết Kiệm', 'combo')">
                Xem combo <ArrowRight :size="16" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div class="promo-art" :class="{ 'promo-art--photo': !featuredCombo && comboCategoryImage && !comboArtFailed }" aria-hidden="true">
            <CatalogProductArtwork v-if="featuredCombo" :product="featuredCombo" />
            <img v-else-if="comboCategoryImage && !comboArtFailed" :src="comboCategoryImage" alt="" width="960" height="720" loading="lazy" decoding="async" @error="comboArtFailed = true" />
            <Package v-else class="promo-art-icon" :size="44" />
          </div>
        </article>

        <article class="home-banner promo-card promo-card--offers">
          <div class="promo-copy">
            <h2 class="home-banner-title">
              <template v-if="offer">Giảm thêm<span>cho cả đơn</span></template>
              <template v-else>Mã giảm giá<span>tại DOP Mart</span></template>
            </h2>
            <p class="home-banner-description">
              {{ offer
                ? `Giảm ${offer.value}% cho đơn từ ${formatMoney(offer.minimum)}. Dùng cùng hàng giảm giá và combo, mỗi đơn 1 mã.`
                : 'Xem các mã giảm giá đang có tại DOP Mart.' }}
            </p>
            <div class="promo-actions">
              <RouterLink class="home-banner-button" to="/deals">
                Xem mã giảm giá <ArrowRight :size="16" aria-hidden="true" />
              </RouterLink>
            </div>
          </div>
          <div class="promo-ticket">
            <template v-if="offer">
              <strong>−{{ offer.value }}%</strong>
              <span>{{ offer.code }}</span>
            </template>
            <TicketPercent v-else :size="76" aria-hidden="true" />
          </div>
        </article>
      </div>
    </div>
  </section>
</template>

<style scoped>
.promo-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
  overflow: hidden;
  border-radius: var(--commerce-panel-radius);
  background: radial-gradient(ellipse at 90% 60%, var(--commerce-action), transparent 48%),
    var(--commerce-action-hover);
}

.promo-card {
  display: flex;
  align-items: center;
  overflow: hidden;
  padding: clamp(20px, 2.5vw, 38px);
  container-type: inline-size;
  border-radius: 0;
}

.promo-card--combo {
  border-radius: 0 9% 9% 0 / 0 50% 50% 0;
  background: linear-gradient(110deg, var(--commerce-promo-gold) 38%, var(--commerce-promo-warm));
  color: var(--commerce-ink);
}

.promo-card--combo .home-banner-title span {
  color: var(--commerce-action-hover);
}

.promo-copy {
  display: grid;
  justify-items: start;
  gap: 12px;
  width: 58%;
}

.promo-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 12px;
}

.promo-art {
  position: absolute;
  z-index: -1;
  inset: 0 0 0 auto;
  width: 54%;
  display: grid;
  place-items: center;
  color: var(--commerce-action-hover);
}

.promo-art--photo {
  mask-image: linear-gradient(to right, transparent, var(--commerce-ink) 30%);
}

.promo-art > img {
  position: absolute;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.promo-ticket {
  position: absolute;
  right: 7%;
  width: 35%;
  min-height: 46%;
  display: grid;
  align-content: center;
  justify-items: center;
  padding: 12px;
  border-radius: 14px;
  background: linear-gradient(120deg, var(--commerce-promo-warm), var(--commerce-promo-gold));
  transform: rotate(-10deg);
  color: var(--commerce-action-hover);
  box-shadow: 6px 9px 0 var(--commerce-action-hover);
  mask: radial-gradient(circle at 0 64%, transparent 5%, var(--commerce-ink) 5.5%) intersect,
    radial-gradient(circle at 100% 64%, transparent 5%, var(--commerce-ink) 5.5%);
}

.promo-ticket strong {
  font: 900 10cqi/1 var(--font-heading);
  letter-spacing: -.065em;
}

.promo-ticket span {
  margin-top: 8px;
  border-top: 2px dashed color-mix(in srgb, currentColor 40%, transparent);
  padding-top: 6px;
  width: 90%;
  text-align: center;
  overflow-wrap: anywhere;
  font: 800 clamp(12px, 3cqi, 20px)/1.15 var(--font-body);
  letter-spacing: .08em;
}

@container (max-width: 480px) {
  .promo-copy {
    width: 62%;
    gap: 9px;
  }
  .home-banner-title {
    font-size: clamp(21px, 8cqi, 34px);
  }
  .home-banner-description {
    font-size: 13px;
  }
  .promo-art {
    width: 49%;
  }
  .promo-art > img {
    object-position: 45% center;
  }
  .promo-ticket {
    right: 5%;
    width: 34%;
    padding: 7px;
  }
  .home-banner-button {
    padding-inline: 11px;
  }
}

@media (max-width: 900px) {
  .promo-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .promo-card--combo {
    padding-bottom: 30px;
    border-radius: 0 0 50% 50% / 0 0 10% 10%;
  }
}
</style>
