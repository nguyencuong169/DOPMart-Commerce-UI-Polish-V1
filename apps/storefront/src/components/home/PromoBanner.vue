<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { ArrowRight, Tag } from '@lucide/vue';
import { actions } from '../../runtime/storefront';
import { categories, products, loadProducts, loadCombos } from '../../stores/catalog';
import { resolveCategoryImageUrl } from '../../utils/productArtwork';
import CatalogProductArtwork from '../common/CatalogProductArtwork.vue';
const props = defineProps<{ loading?: boolean }>();
const featuredCombo = computed(() => products.find(product => product.category === 'combo') ?? null);
const comboCategoryImage = computed(() => {
  const icon = categories.find(category => category.id === 'combo')?.icon || 'uploads/categories/combo.webp';
  return resolveCategoryImageUrl(icon);
});
const saleCategoryImage = computed(() => {
  const icon = categories.find(category => category.id === 'sale')?.icon || 'uploads/categories/sale.webp';
  return resolveCategoryImageUrl(icon);
});
const comboArtFailed = ref(false);
const saleArtFailed = ref(false);
onMounted(() => {
  void loadProducts();
  void loadCombos();
});
</script>
<template>
  <section class="section-block" id="promo-banners" aria-label="Gợi ý mua sắm">
    <div class="container">
      <div v-if="props.loading" class="promo-skeleton" aria-busy="true">
        <div class="skeleton-row skeleton-promo"></div><div class="skeleton-row skeleton-promo"></div>
      </div>
      <div v-else class="commerce-promo-grid">
        <article class="commerce-promo combo-promo">
          <div class="commerce-promo-copy">
            <p class="commerce-promo-kicker">GIỜ NGHỈ CÙNG DOP</p>
            <h3>Ăn ngon cùng team.</h3>
            <p>Chọn combo cho những phút nghỉ vui hơn.</p>
            <button type="button" @click="actions.openCollection('Combo Tiết Kiệm','combo')">Khám phá combo <ArrowRight :size="17" aria-hidden="true"/></button>
          </div>
          <div class="commerce-promo-art" :class="{ 'commerce-promo-art--photo': !featuredCombo && !!comboCategoryImage && !comboArtFailed }">
            <CatalogProductArtwork v-if="featuredCombo" :product="featuredCombo" eager />
            <img v-else-if="comboCategoryImage && !comboArtFailed" :src="comboCategoryImage" alt="" width="960" height="720" loading="eager" decoding="async" @error="comboArtFailed = true" />
          </div>
        </article>
        <article class="commerce-promo sale-promo">
          <div class="commerce-promo-copy">
            <p class="commerce-promo-kicker">MUA SẮM TIẾT KIỆM</p>
            <h3>Món ngon, giá tốt.</h3>
            <p>Tìm những sản phẩm đang được giảm giá.</p>
            <button type="button" @click="actions.openCollection('Ưu đãi','sale')">Xem ưu đãi <ArrowRight :size="17" aria-hidden="true"/></button>
          </div>
          <div v-if="saleCategoryImage && !saleArtFailed" class="commerce-promo-art commerce-promo-art--photo" aria-hidden="true">
            <img :src="saleCategoryImage" alt="" width="960" height="720" loading="eager" decoding="async" @error="saleArtFailed = true" />
          </div>
          <div v-else class="commerce-promo-tag" aria-hidden="true"><Tag :size="104" :stroke-width="1.3"/><span>%</span></div>
        </article>
      </div>
    </div>
  </section>
</template>
<style scoped>
.commerce-promo-art {
  width: 100%;
  max-width: 268px;
  min-width: 0;
  min-height: 0;
  aspect-ratio: 4 / 3;
  padding: 8px;
  border-radius: 14px;
  background: color-mix(in srgb, var(--commerce-paper) 78%, transparent);
  box-shadow: 0 4px 16px color-mix(in srgb, var(--commerce-ink) 6%, transparent);
  display: grid;
  place-items: center;
  align-self: center;
  justify-self: end;
  overflow: hidden;
  box-sizing: border-box;
}
.commerce-promo-art--photo {
  padding: 0;
}
@media (max-width: 767px) {
  .commerce-promo-art {
    max-width: none;
    justify-self: stretch;
  }
}
.commerce-promo-art :deep(.commerce223-combo-art),
.commerce-promo-art :deep(img) {
  width: 100%;
  height: 100%;
  max-height: 204px;
  object-fit: contain;
  transition: transform 280ms var(--ease-out);
}
.commerce-promo-art--photo :deep(img) {
  display: block;
  max-height: none;
  object-fit: cover;
  object-position: center;
  mix-blend-mode: normal;
}
@media (hover: hover) {
  .commerce-promo:hover .commerce-promo-art :deep(img) {
    transform: scale(1.035);
  }
}
@media (prefers-reduced-motion: reduce) {
  .commerce-promo-art--photo :deep(img),
  .commerce-promo:hover .commerce-promo-art--photo :deep(img) {
    transition: none;
    transform: none;
  }
}
</style>
