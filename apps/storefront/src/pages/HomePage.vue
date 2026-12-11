<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Clock3, Info, Truck, UsersRound } from '@lucide/vue';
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
const companion = computed(() => {
  if (!current.value) return;
  const otherCategory = current.value.category === 'snacks' ? 'drinks' : 'snacks';
  return readyProducts.value.find(p => p.category === otherCategory && p.id !== current.value?.id);
});
const detailLink = computed(() => current.value
  ? { name: 'pdp', query: { id: current.value.id } }
  : { name: 'catalog', query: { inStock: '1' } });
const stockLink = { name: 'catalog', query: { inStock: '1' } };
const groupLink = { name: 'cart', hash: '#cart-group-order' };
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
        <p class="dop-landing-kicker">Pantry nội bộ văn phòng</p>
        <h1 id="dop-landing-title">Giờ nghỉ<br /> có DOP.</h1>
        <p class="dop-landing-lede">
          <span class="studio-wide-copy">Snack và đồ uống, giao tận bàn.</span>
          <span class="studio-narrow-copy">Snack, nước uống và combo có sẵn từ kho văn phòng. DOP giao tận bàn.</span>
        </p>
        <div class="dop-landing-actions">
          <RouterLink class="dop-landing-cta" :to="stockLink">Chọn món có sẵn <ArrowRight :size="17" aria-hidden="true" /></RouterLink>
          <RouterLink class="dop-landing-group-link" :to="groupLink"><UsersRound :size="17" aria-hidden="true" /> Đặt nhóm</RouterLink>
        </div>
      </div>

      <figure v-if="current" class="dop-landing-figure">
        <span v-if="companion" class="dop-landing-companion" aria-hidden="true">
          <ProductPackshot :key="companion.id" :product="companion" alt="" eager />
        </span>
        <RouterLink :key="current.id" class="dop-landing-product" :to="{ name: 'pdp', query: { id: current.id } }" :aria-label="current.name">
          <ProductPackshot :product="current" alt="" priority />
        </RouterLink>
        <figcaption class="dop-landing-feature" aria-live="polite">
          <span>Có sẵn tại kho</span><strong>{{ spotlightName }}</strong>
        </figcaption>
      </figure>
      <div v-if="spotlight.length > 1" class="dop-landing-carousel" aria-label="Chuyển món nổi bật">
        <button type="button" aria-label="Món nổi bật trước" @click="browse(-1)"><ChevronLeft :size="17" aria-hidden="true" /></button>
        <span>{{ String(currentIndex + 1).padStart(2, '0') }} / {{ String(spotlight.length).padStart(2, '0') }}</span>
        <button type="button" aria-label="Món nổi bật sau" @click="browse(1)"><ChevronRight :size="17" aria-hidden="true" /></button>
      </div>
    </section>

    <dl class="dop-landing-service" aria-label="Thông tin phục vụ tại văn phòng">
      <div><Truck :size="21" aria-hidden="true" /><div><dt>Giao tận bàn</dt><dd>Mục tiêu 2 phút sau xác nhận, với món có sẵn.</dd></div></div>
      <div><Clock3 :size="21" aria-hidden="true" /><div><dt>Giờ phục vụ</dt><dd>08:30–17:30 · Thứ Hai–Thứ Sáu</dd></div></div>
    </dl>

    <nav class="dop-landing-panels" aria-label="Khám phá DOP Mart">
      <RouterLink class="dop-landing-panel dop-landing-panel--pantry" :to="stockLink">
        <div>
          <span class="dop-landing-panel-kicker">01 / Kho DOP Mart</span>
          <strong>Đói nhẹ, chọn nhanh.</strong>
          <p>Chỉ xem những món đang có sẵn tại kho.</p>
          <span class="dop-landing-panel-link">Vào kho <ArrowUpRight :size="15" aria-hidden="true" /></span>
        </div>
        <ProductPackshot v-if="snack" class="dop-landing-panel-art" :product="snack" alt="" eager />
      </RouterLink>
      <RouterLink class="dop-landing-panel dop-landing-panel--team" :to="groupLink">
        <div>
          <span class="dop-landing-panel-kicker">02 / Đặt cùng đồng nghiệp</span>
          <strong>Cả team, một đơn.</strong>
          <p>Mỗi người tự chọn món. Chủ nhóm chốt và thanh toán gộp.</p>
          <span class="dop-landing-panel-link">Vào đặt nhóm <UsersRound :size="16" aria-hidden="true" /></span>
        </div>
      </RouterLink>
      <RouterLink class="dop-landing-panel dop-landing-panel--combo" :to="detailLink">
        <div>
          <span class="dop-landing-panel-kicker">03 / Chọn có thông tin</span>
          <strong>Biết rõ món mình chọn.</strong>
          <p>Xem giá, quy cách và thông tin dinh dưỡng đã công bố trên từng món.</p>
          <span class="dop-landing-panel-link">Xem chi tiết <Info :size="16" aria-hidden="true" /></span>
        </div>
      </RouterLink>
    </nav>

    <footer id="about-dop" class="dop-shop-about">DOP Mart · Mua sắm và giao hàng nội bộ văn phòng.</footer>
  </main>
</template>

<style scoped src="./home-landing.css"></style>
