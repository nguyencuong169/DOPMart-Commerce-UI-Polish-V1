<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowRight, Tag } from '@lucide/vue';
import { actions } from '../../runtime/storefront';
import { categories, products, comboComponents } from '../../stores/catalog';
import { resolveCategoryImageUrl } from '../../utils/productArtwork';
import CatalogProductArtwork from '../common/CatalogProductArtwork.vue';
const props = defineProps<{ loading?: boolean }>();
const router = useRouter();
const hasCombo = computed(() => products.some((product) => product.category === 'combo'));
const hasSale = computed(() => products.some((product) => (product.oldPrice ?? 0) > product.price));

function openTeamOffer() {
  if (hasCombo.value) return actions.openCollection('Combo tiết kiệm', 'combo');
  const group = document.getElementById('group-order-banner');
  group?.scrollIntoView({ block: 'center' });
  group?.querySelector<HTMLButtonElement>('.dop-select-trigger')?.focus({ preventScroll: true });
}

const featuredCombo = computed(
  () =>
    products.find((product) => product.category === 'combo' && comboComponents.value.has(product.id)) ??
    null,
);
const comboCategoryImage = computed(() => {
  const icon =
    categories.find((category) => category.id === 'combo')?.icon || 'uploads/categories/combo.webp';
  return resolveCategoryImageUrl(icon);
});
const saleCategoryImage = computed(() => {
  const icon =
    categories.find((category) => category.id === 'sale')?.icon || 'uploads/categories/sale.webp';
  return resolveCategoryImageUrl(icon);
});
const comboArtFailed = ref(false);
const saleArtFailed = ref(false);
watch(comboCategoryImage, () => {
  comboArtFailed.value = false;
});
watch(saleCategoryImage, () => {
  saleArtFailed.value = false;
});
</script>
<template>
  <section class="section-block" id="promo-banners" aria-label="Gợi ý mua sắm">
    <div class="container">
      <div v-if="props.loading" class="commerce-promo-grid" aria-busy="true">
        <div class="skeleton-row skeleton-promo"></div>
        <div class="skeleton-row skeleton-promo"></div>
      </div>
      <div v-else class="commerce-promo-grid">
        <article class="commerce-promo combo-promo">
          <div class="commerce-promo-copy">
            <p class="commerce-promo-kicker">GIỜ NGHỈ CÙNG DOP</p>
            <h3>Ăn ngon cùng team.</h3>
            <p>
              {{ hasCombo ? 'Chọn sẵn một hộp cho giờ nghỉ.' : 'Cùng chọn món, giao chung một đơn.' }}
            </p>
            <button type="button" @click="openTeamOffer">
              {{ hasCombo ? 'Xem combo' : 'Đặt nhóm' }} <ArrowRight :size="17" aria-hidden="true" />
            </button>
          </div>
          <div
            v-if="featuredCombo || (comboCategoryImage && !comboArtFailed)"
            class="commerce-promo-art"
            aria-hidden="true"
            :class="{
              'commerce-promo-art--photo': !featuredCombo && !!comboCategoryImage && !comboArtFailed,
            }"
          >
            <CatalogProductArtwork v-if="featuredCombo" :product="featuredCombo" />
            <img
              v-else-if="comboCategoryImage && !comboArtFailed"
              :src="comboCategoryImage"
              alt=""
              width="960"
              height="720"
              loading="lazy"
              decoding="async"
              @error="comboArtFailed = true"
            />
          </div>
        </article>
        <article class="commerce-promo sale-promo">
          <div class="commerce-promo-copy">
            <p class="commerce-promo-kicker">MUA SẮM TIẾT KIỆM</p>
            <h3>Món ngon, giá tốt.</h3>
            <p>
              {{ hasSale ? 'Khám phá các món đang giảm giá.' : 'Xem mã giảm giá và ưu đãi của DOP.' }}
            </p>
            <button
              type="button"
              @click="
                hasSale ? actions.openCollection('Ưu đãi', 'sale') : router.push({ name: 'deals' })
              "
            >
              Xem ưu đãi <ArrowRight :size="17" aria-hidden="true" />
            </button>
          </div>
          <div
            v-if="saleCategoryImage && !saleArtFailed"
            class="commerce-promo-art commerce-promo-art--photo"
            aria-hidden="true"
          >
            <img
              :src="saleCategoryImage"
              alt=""
              width="960"
              height="720"
              loading="lazy"
              decoding="async"
              @error="saleArtFailed = true"
            />
          </div>
          <div v-else class="commerce-promo-tag" aria-hidden="true">
            <Tag :size="104" :stroke-width="1.3" /><span>%</span>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>
<style scoped>
.commerce-promo-art {
  width: 100%;
  min-width: 0;
  aspect-ratio: 4 / 3;
  max-width: calc((var(--home-offer-height) - 28px) * 4 / 3);
  justify-self: end;
  display: grid;
  place-items: center;
  filter: drop-shadow(0 9px 8px color-mix(in srgb, var(--commerce-ink) 16%, transparent));
}
.commerce-promo-art :deep(.commerce223-combo-art),
.commerce-promo-art--photo > img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
/* Clip only the two shipped 4:3 campaign images. Managed replacements keep their own proportions. */
.commerce-promo-art--photo > img {
  border-radius: var(--commerce-media-radius);
}
.commerce-promo-art--photo > img[src$='/categories/combo.webp'] {
  clip-path: polygon(
    34% 0,
    92% 0,
    95% 21%,
    93% 19%,
    87% 54%,
    83% 60%,
    84% 61%,
    83% 81%,
    74% 100%,
    33% 100%,
    13% 93%,
    11% 72%,
    14% 70%,
    9% 57%,
    22% 49%,
    22% 37%,
    26% 36%,
    30% 44%,
    26% 30%,
    29% 30%,
    34% 7%
  );
}
.commerce-promo-art--photo > img[src$='/categories/sale.webp'] {
  clip-path: polygon(
    9% 63%,
    13% 59%,
    19% 60%,
    18% 38%,
    24% 36%,
    22% 31%,
    24% 28%,
    28% 27%,
    33% 34%,
    35% 34%,
    38% 27%,
    42% 26%,
    45% 30%,
    45% 36%,
    51% 38%,
    51% 46%,
    55% 36%,
    60% 36%,
    70% 23%,
    59% 29%,
    55% 18%,
    67% 12%,
    72% 15%,
    72% 23%,
    81% 37%,
    80% 39%,
    82% 38%,
    86% 57%,
    94% 59%,
    93% 64%,
    83% 71%,
    75% 66%,
    75% 64%,
    63% 68%,
    61% 72%,
    57% 74%,
    52% 72%,
    50% 62%,
    45% 75%,
    41% 75%,
    40% 70%,
    34% 72%,
    28% 69%,
    21% 76%,
    9% 67%
  );
}
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .commerce-promo-art {
    transition: transform 220ms var(--ease-out);
  }
  .commerce-promo:hover .commerce-promo-art {
    transform: translateY(-3px) rotate(-2deg);
  }
}
</style>
