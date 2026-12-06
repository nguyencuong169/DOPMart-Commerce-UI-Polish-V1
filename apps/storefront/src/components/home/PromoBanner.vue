<script setup lang="ts">
import { ArrowRight, Tag } from '@lucide/vue';
import { actions } from '../../runtime/storefront';
import { makeProductThumbnailUrl } from '../../utils/productArtwork';
defineProps<{ loading?: boolean }>();
</script>
<template>
  <section class="section-block" id="promo-banners" aria-label="Gợi ý mua sắm">
    <div class="container">
      <div v-if="loading" class="promo-skeleton" aria-busy="true">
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
          <img :src="makeProductThumbnailUrl('combo_office')" alt="" loading="lazy" decoding="async"/>
        </article>
        <article class="commerce-promo sale-promo">
          <div class="commerce-promo-copy">
            <p class="commerce-promo-kicker">MUA SẮM TIẾT KIỆM</p>
            <h3>Món ngon, giá tốt.</h3>
            <p>Tìm những sản phẩm đang được giảm giá.</p>
            <button type="button" @click="actions.openCollection('Ưu đãi','sale')">Xem ưu đãi <ArrowRight :size="17" aria-hidden="true"/></button>
          </div>
          <div class="commerce-promo-tag" aria-hidden="true"><Tag :size="104" :stroke-width="1.3"/><span>%</span></div>
        </article>
      </div>
    </div>
  </section>
</template>
