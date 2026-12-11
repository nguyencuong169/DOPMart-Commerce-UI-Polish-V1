<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, UsersRound } from '@lucide/vue';
import ProductPackshot from '../components/common/ProductPackshot.vue';
import { loadCategories, loadProducts, productDisplayNames, products } from '../stores/catalog';
import { stockLimit } from '../utils/guestCart';
import { resolveProductImageUrl } from '../utils/productArtwork';

const selected = ref('');
const readyProducts = computed(() => products.filter(p =>
  p.category !== 'combo' && stockLimit(p) > 0 && resolveProductImageUrl(p.imagePath),
));
const featureScore = (product: (typeof readyProducts.value)[number]) =>
  Number(product.isFeatured) * 4 + Number(product.category === 'drinks') * 2
  + Number(/^(?:lon|chai)\s/i.test(product.unit ?? ''));
const spotlight = computed(() => [...readyProducts.value].sort((a,b) => featureScore(b) - featureScore(a)).slice(0,3));
const currentIndex = computed(() => Math.max(0,spotlight.value.findIndex(p => p.id === selected.value)));
const current = computed(() => spotlight.value[currentIndex.value]);
const snack = computed(() => readyProducts.value.find(p => p.category === 'snacks'));
const spotlightName = computed(() => current.value ? productDisplayNames.value.get(current.value.id) ?? current.value.name : '');
function browse(direction: number) {
  const values = spotlight.value;
  if (values.length > 1) selected.value = values[(currentIndex.value + direction + values.length) % values.length].id;
}
onMounted(() => { void loadProducts(); void loadCategories(); });
</script>

<template>
  <main class="dop-landing" aria-labelledby="dop-landing-title">
    <section class="dop-landing-hero" aria-label="Giới thiệu DOP Mart">
      <div class="dop-landing-copy">
        <p class="dop-landing-kicker">Quầy ăn vặt văn phòng</p>
        <h1 id="dop-landing-title">Giờ nghỉ,<br /> vui hơn.</h1>
        <p class="dop-landing-lede">Món ngon cho giờ giải lao. Chọn món mình thích hoặc rủ cả team đặt chung.</p>
        <RouterLink class="dop-landing-cta" :to="{ name: 'catalog' }">Xem sản phẩm <ArrowRight :size="17" aria-hidden="true" /></RouterLink>
      </div>

      <figure v-if="current" class="dop-landing-figure">
        <RouterLink :key="current.id" class="dop-landing-product" :to="{ name: 'pdp', query: { id: current.id } }" :aria-label="current.name">
          <ProductPackshot :product="current" alt="" priority />
        </RouterLink>
        <figcaption class="dop-landing-feature" aria-live="polite">
          <span>Món nổi bật</span><strong>{{ spotlightName }}</strong>
        </figcaption>
      </figure>
      <div v-if="spotlight.length > 1" class="dop-landing-carousel" aria-label="Chuyển món nổi bật">
        <button type="button" aria-label="Món nổi bật trước" @click="browse(-1)"><ChevronLeft :size="17" aria-hidden="true" /></button>
        <span>{{ String(currentIndex + 1).padStart(2, '0') }} / {{ String(spotlight.length).padStart(2, '0') }}</span>
        <button type="button" aria-label="Món nổi bật sau" @click="browse(1)"><ChevronRight :size="17" aria-hidden="true" /></button>
      </div>
    </section>

    <nav class="dop-landing-panels" aria-label="Khám phá DOP Mart">
      <RouterLink class="dop-landing-panel dop-landing-panel--pantry" :to="{ name: 'catalog', query: { category: 'snacks' } }">
        <div>
          <span class="dop-landing-panel-kicker">01 / Khám phá</span>
          <strong>Món nhỏ, vui nhiều.</strong>
          <p>Khám phá snack cho giờ nghỉ văn phòng.</p>
          <span class="dop-landing-panel-link">Xem snack <ArrowUpRight :size="15" aria-hidden="true" /></span>
        </div>
        <ProductPackshot v-if="snack" class="dop-landing-panel-art" :product="snack" alt="" eager />
      </RouterLink>
      <RouterLink class="dop-landing-panel dop-landing-panel--combo" :to="{ name: 'catalog', query: { category: 'combo' } }">
        <div>
          <span class="dop-landing-panel-kicker">02 / Mua cùng</span>
          <strong>Combo văn phòng.</strong>
          <p>Đồ uống và đồ ăn vặt, chọn sẵn thành một bộ.</p>
          <span class="dop-landing-panel-link">Xem combo <ArrowUpRight :size="15" aria-hidden="true" /></span>
        </div>
      </RouterLink>
      <RouterLink class="dop-landing-panel dop-landing-panel--team" :to="{ name: 'cart', hash: '#cart-group-order' }">
        <div>
          <span class="dop-landing-panel-kicker">03 / Đặt chung</span>
          <strong>Rủ team chọn món.</strong>
          <p>Mỗi người chọn một món. Cả nhóm nhận chung một đơn.</p>
          <span class="dop-landing-panel-link">Đặt nhóm <UsersRound :size="16" aria-hidden="true" /></span>
        </div>
      </RouterLink>
    </nav>

    <footer id="about-dop" class="dop-shop-about">DOP Mart · Mua sắm và giao hàng nội bộ văn phòng.</footer>
  </main>
</template>

<style scoped src="./home-landing.css"></style>
