<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { ArrowRight } from '@lucide/vue';
import { actions } from '../../runtime/storefront';
import { categories, products, loadProducts, loadCombos } from '../../stores/catalog';
import { resolveCategoryImageUrl } from '../../utils/productArtwork';
import snackArtwork from '../../assets/banner/premium-snack.webp';
import noodlesArtwork from '../../assets/banner/premium-noodles-modern-corrected.webp';
import drinksArtwork from '../../assets/banner/premium-drinks-v2.webp';

const props = defineProps<{ loading?: boolean }>();

const comboCategoryImage = computed(() => {
  const icon = categories.find((c) => c.id === 'combo')?.icon || 'uploads/categories/combo.webp';
  return resolveCategoryImageUrl(icon);
});
const comboArtFailed = ref(false);

onMounted(() => {
  void loadProducts();
  void loadCombos();
});
</script>

<template>
  <section class="section-block home-deals-strip" id="promo-banners" aria-labelledby="promo-strip-heading">
    <div class="container">
      <div class="home-strip-head">
        <h2 id="promo-strip-heading" class="home-strip-title">Đừng bỏ lỡ ưu đãi hôm nay</h2>
        <button
          type="button"
          class="home-strip-link"
          @click="actions.openCollection('Ưu đãi', 'sale')"
        >
          Xem tất cả <ArrowRight :size="15" aria-hidden="true" />
        </button>
      </div>

      <div v-if="props.loading && !products.length" class="promo-skeleton promo-skeleton--three" aria-busy="true">
        <div class="skeleton-row skeleton-promo"></div>
        <div class="skeleton-row skeleton-promo"></div>
        <div class="skeleton-row skeleton-promo"></div>
      </div>

      <div v-else class="home-deals-grid">
        <article class="deal-card deal-card--crimson">
          <div class="deal-card-copy">
            <span class="deal-card-eyebrow">Ưu đãi nổi bật</span>
            <h3 class="deal-card-title">Món ngon giá tốt</h3>
            <p class="deal-card-sub">Tiết kiệm hơn mỗi giờ nghỉ</p>
            <button
              type="button"
              class="deal-card-btn"
              @click="actions.openCollection('Ưu đãi', 'sale')"
            >
              Săn ngay <ArrowRight :size="15" aria-hidden="true" />
            </button>
          </div>
          <div class="deal-card-art" aria-hidden="true">
            <img :src="snackArtwork" alt="" width="480" height="360" loading="lazy" decoding="async" />
          </div>
        </article>

        <article class="deal-card deal-card--emerald">
          <div class="deal-card-copy">
            <span class="deal-card-eyebrow">Combo văn phòng</span>
            <h3 class="deal-card-title">Ăn ngon cùng team</h3>
            <p class="deal-card-sub">Chọn set nhanh, chia sẻ dễ</p>
            <button
              type="button"
              class="deal-card-btn"
              @click="actions.openCollection('Combo Tiết Kiệm', 'combo')"
            >
              Mua ngay <ArrowRight :size="15" aria-hidden="true" />
            </button>
          </div>
          <div class="deal-card-art" :class="{ 'deal-card-art--framed': comboCategoryImage && !comboArtFailed }" aria-hidden="true">
            <img
              v-if="comboCategoryImage && !comboArtFailed"
              :src="comboCategoryImage"
              alt=""
              width="480"
              height="360"
              loading="lazy"
              decoding="async"
              @error="comboArtFailed = true"
            />
            <img v-else :src="noodlesArtwork" alt="" width="480" height="360" loading="lazy" decoding="async" />
          </div>
        </article>

        <article class="deal-card deal-card--gold">
          <div class="deal-card-copy">
            <span class="deal-card-eyebrow">Giao tận văn phòng</span>
            <h3 class="deal-card-title">Giải khát tức thì</h3>
            <p class="deal-card-sub">Phục vụ 8:30 – 17:30 mỗi ngày</p>
            <button
              type="button"
              class="deal-card-btn deal-card-btn--accent"
              @click="actions.openCatalogCategory('drinks')"
            >
              Khám phá <ArrowRight :size="15" aria-hidden="true" />
            </button>
          </div>
          <div class="deal-card-art" aria-hidden="true">
            <img :src="drinksArtwork" alt="" width="480" height="360" loading="lazy" decoding="async" />
          </div>
        </article>
      </div>
    </div>
  </section>
</template>

<style scoped>
.home-strip-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 18px;
}

.home-strip-title {
  margin: 0;
  font-family: var(--font-heading);
  font-size: clamp(20px, 1.9vw, 26px);
  font-weight: 800;
  line-height: 1.25;
  letter-spacing: -0.025em;
  color: var(--commerce-ink);
}

.home-strip-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 10px;
  margin-right: -10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--commerce-ink);
  font: 700 13.5px/1 var(--font-body);
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 160ms var(--ease-out), color 160ms var(--ease-out);
}

.home-strip-link:hover {
  background: var(--commerce-action-soft);
  color: var(--commerce-action);
}

.promo-skeleton--three {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
}

.home-deals-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: clamp(14px, 1.6vw, 22px);
}

.deal-card {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1.12fr) minmax(0, 0.88fr);
  align-items: center;
  gap: 10px;
  min-height: 192px;
  padding: 20px 18px 20px 22px;
  border-radius: 22px;
  overflow: hidden;
  isolation: isolate;
  box-shadow: 0 10px 28px color-mix(in srgb, var(--commerce-ink) 7%, transparent);
  transition: transform 220ms var(--ease-out), box-shadow 220ms var(--ease-out);
}

.deal-card--crimson {
  background: linear-gradient(
    125deg,
    var(--commerce-action-hover) 0%,
    var(--commerce-action) 46%,
    var(--accent) 128%
  );
  color: var(--commerce-paper);
}

.deal-card--emerald {
  background: linear-gradient(
    128deg,
    color-mix(in srgb, var(--pantry-green) 76%, var(--gray-700)) 0%,
    var(--pantry-green) 58%,
    var(--accent) 142%
  );
  color: var(--commerce-paper);
}

.deal-card--gold {
  background: linear-gradient(
    128deg,
    var(--commerce-paper) 0%,
    var(--commerce-promo-warm) 56%,
    var(--commerce-promo-gold) 100%
  );
  color: var(--commerce-ink);
  border: 1px solid color-mix(in srgb, var(--commerce-line) 85%, transparent);
}

.deal-card-copy {
  position: relative;
  z-index: 2;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}

.deal-card-eyebrow {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  opacity: 0.92;
}

.deal-card--gold .deal-card-eyebrow {
  color: var(--commerce-action);
}

.deal-card-title {
  margin: 0;
  font-family: var(--font-heading);
  font-size: clamp(19px, 1.75vw, 24px);
  font-weight: 850;
  line-height: 1.15;
  letter-spacing: -0.03em;
  color: var(--commerce-paper);
  text-wrap: balance;
}

.deal-card--gold .deal-card-title {
  color: var(--commerce-ink);
}

.deal-card-sub {
  margin: 0 0 8px;
  font-size: 12.5px;
  line-height: 1.42;
  color: color-mix(in srgb, var(--commerce-paper) 92%, var(--commerce-promo-warm));
}

.deal-card--gold .deal-card-sub {
  color: var(--commerce-muted);
}

.deal-card-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 36px;
  padding: 0 15px;
  border: 0;
  border-radius: 9999px;
  background: var(--commerce-paper);
  color: var(--commerce-action-hover);
  font: 750 12.5px/1 var(--font-body);
  white-space: nowrap;
  cursor: pointer;
  box-shadow: 0 4px 12px color-mix(in srgb, var(--commerce-ink) 12%, transparent);
  transition: background-color 160ms var(--ease-out), color 160ms var(--ease-out), transform 160ms var(--ease-out);
}

.deal-card-btn svg {
  flex: none;
}

.deal-card-btn:hover {
  background: var(--commerce-promo-gold);
  color: var(--gray-700);
  transform: translateY(-1px);
}

.deal-card-btn--accent {
  background: var(--commerce-action);
  color: var(--commerce-paper);
}

.deal-card-btn--accent:hover {
  background: var(--commerce-action-hover);
  color: var(--commerce-paper);
}

.deal-card-art {
  position: relative;
  z-index: 1;
  width: 100%;
  aspect-ratio: 4 / 3;
  display: grid;
  place-items: center;
}

.deal-card-art img {
  display: block;
  width: 112%;
  height: 112%;
  max-height: 158px;
  object-fit: contain;
  filter: drop-shadow(0 12px 18px color-mix(in srgb, var(--commerce-ink) 18%, transparent));
  transition: transform 260ms var(--ease-out);
}

.deal-card-art--framed {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 52%;
  aspect-ratio: auto;
  border-radius: 0;
  overflow: hidden;
  border: 0;
  box-shadow: none;
  -webkit-mask-image: linear-gradient(90deg, transparent 0%, var(--commerce-ink) 34%);
  mask-image: linear-gradient(90deg, transparent 0%, var(--commerce-ink) 34%);
}

.deal-card-art--framed img {
  width: 100%;
  height: 100%;
  max-height: none;
  object-fit: cover;
  object-position: center 45%;
  filter: none;
}

@media (hover: hover) {
  .deal-card:hover {
    transform: translateY(-3px);
    box-shadow: 0 14px 32px color-mix(in srgb, var(--commerce-ink) 11%, transparent);
  }
  .deal-card:hover .deal-card-art img {
    transform: scale(1.045);
  }
}

@media (max-width: 1023px) {
  .home-deals-grid,
  .promo-skeleton--three {
    grid-template-columns: 1fr;
    gap: 12px;
  }
  .deal-card {
    min-height: 162px;
    padding: 18px 16px 18px 18px;
    border-radius: 20px;
  }
  .deal-card-btn {
    min-height: 40px;
    padding: 0 16px;
  }
}

@media (max-width: 767px) {
  .home-strip-head {
    margin-bottom: 12px;
  }
  .home-strip-title {
    font-size: 18px;
  }
  .home-strip-link {
    font-size: 12.5px;
    color: var(--commerce-muted);
  }
}
</style>
