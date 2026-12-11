<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { ArrowDown, ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, UsersRound } from '@lucide/vue';
import ProductPackshot from '../common/ProductPackshot.vue';
import { products, productDisplayNames } from '../../stores/catalog';
import { actions } from '../../runtime/storefront';
import { resolveProductImageUrl } from '../../utils/productArtwork';
import { stockLimit } from '../../utils/guestCart';

const selection = ref('');
const featured = computed(() => {
  const available = products.filter((product) => product.category !== 'combo' && stockLimit(product) > 0 && resolveProductImageUrl(product.imagePath));
  const score = (product: (typeof available)[number]) =>
    Number(product.isFeatured) * 4 + Number(product.category === 'drinks') * 2
    + Number(/^(?:lon|chai)\s/i.test(product.unit ?? ''));
  return available.sort((a, b) => score(b) - score(a)).slice(0, 4);
});
const index = computed(() => Math.max(0, featured.value.findIndex((product) => product.id === selection.value)));
const active = computed(() => featured.value[index.value]);
const displayName = computed(() => active.value ? productDisplayNames.value.get(active.value.id) ?? active.value.name : '');
function step(direction: number) {
  const items = featured.value;
  if (items.length < 2) return;
  selection.value = items[(index.value + direction + items.length) % items.length].id;
}
</script>

<template>
  <section class="home-showcase bg-blue-950" aria-labelledby="home-showcase-title">
    <div class="home-showcase-light bg-radial-[ellipse_at_68%_37%] from-blue-800 via-blue-950 to-slate-950" aria-hidden="true"></div>
    <div class="container home-showcase-inner">
      <div class="home-showcase-stage">
        <div class="home-showcase-copy">
          <p class="home-showcase-eyebrow">Pantry văn phòng</p>
          <h1 id="home-showcase-title">Giờ nghỉ,<br /> vui hơn.</h1>
          <p class="home-showcase-subtitle">Snack, đồ uống và những món nhỏ cho một ngày làm việc vui hơn.</p>
          <RouterLink class="home-showcase-main-link" :to="{ name: 'catalog' }">
            Xem sản phẩm <ArrowRight :size="17" aria-hidden="true" />
          </RouterLink>
        </div>

        <div v-if="active" class="home-showcase-display">
          <RouterLink class="home-showcase-art" :to="{ name: 'pdp', query: { id: active.id } }" :aria-label="active.name">
            <ProductPackshot :key="active.id" :product="active" priority alt="" />
          </RouterLink>
          <div class="home-showcase-feature">
            <button v-if="featured.length > 1" type="button" aria-label="Món nổi bật trước" @click="step(-1)"><ChevronLeft :size="18" aria-hidden="true" /></button>
            <span class="home-showcase-feature-title" aria-live="polite">
              <small>Món nổi bật</small>
              <strong>{{ displayName }}</strong>
            </span>
            <button v-if="featured.length > 1" type="button" aria-label="Món nổi bật sau" @click="step(1)"><ChevronRight :size="18" aria-hidden="true" /></button>
          </div>
        </div>
      </div>

      <nav class="home-showcase-links" aria-label="Khám phá DOP Mart">
        <a href="/#home-gallery" @click.exact.prevent="actions.openStorefrontSection('home-gallery')">
          <span><strong>Tuyển tập hôm nay</strong><small>Xem các món đang lên kệ</small></span>
          <ArrowDown :size="17" aria-hidden="true" />
        </a>
        <RouterLink :to="{ name: 'catalog', query: { category: 'combo' } }">
          <span><strong>Combo văn phòng</strong><small>Món ngon đi cùng nhau</small></span>
          <ArrowUpRight :size="17" aria-hidden="true" />
        </RouterLink>
        <a href="/#group-order-banner" @click.exact.prevent="actions.openStorefrontSection('group-order-banner')">
          <span><strong>Đặt nhóm</strong><small>Rủ đồng nghiệp chọn món</small></span>
          <UsersRound :size="18" aria-hidden="true" />
        </a>
      </nav>
    </div>
  </section>
</template>

<style scoped>
.home-showcase {
  --studio-ink: var(--text-inverse);
  --studio-muted: color-mix(in srgb, var(--studio-ink) 82%, transparent);
  --studio-line: color-mix(in srgb, var(--studio-ink) 30%, transparent);
  --studio-wash: color-mix(in srgb, var(--studio-ink) 9%, transparent);
  position: relative; isolation: isolate; overflow: hidden;
  color: var(--studio-ink); background-color: var(--color-blue-950, var(--commerce-ink));
}
.home-showcase-light { position: absolute; z-index: -1; inset: 0; pointer-events: none; }
.home-showcase-inner {
  min-height: max(0px, calc(100svh - var(--commerce-sticky-height) - max(0px, var(--commerce-nav-space) - 8px)));
  display: grid; grid-template-rows: minmax(0,1fr) auto;
  padding-block: clamp(18px, 3.2svh, 36px) 12px;
}
.home-showcase-stage { display: grid; grid-template-columns: minmax(0,.88fr) minmax(0,1.12fr); align-items: center; gap: 12px; min-width: 0; }
.home-showcase-copy { padding-inline-start: clamp(0px, 3vw, 50px); position: relative; z-index: 1; }
.home-showcase-eyebrow { margin: 0 0 12px; color: var(--studio-muted); font-size: .75rem; font-weight: 750; letter-spacing: .15em; text-transform: uppercase; }
.home-showcase-copy h1 {
  color: var(--studio-ink); margin: 0; font: 850 clamp(2.5rem, 6.2vw, 6.8rem)/.99 var(--font-heading); letter-spacing: -.065em;
}
.home-showcase-subtitle { margin: clamp(12px,2.5svh,25px) 0; max-width: 31ch; line-height: 1.55; color: var(--studio-muted); font-size: clamp(.89rem,1.55vw,1.15rem); }
.home-showcase-main-link {
  min-height: 44px; padding-inline: 16px; display: inline-flex; align-items: center; gap: 10px;
  border: 1px solid var(--studio-line); border-radius: var(--radius-pill);
  color: var(--studio-ink); font-size: .87rem; font-weight: 700;
}
.home-showcase-main-link:hover, .home-showcase-feature button:hover { background: var(--studio-wash); }
.home-showcase :is(a,button):focus-visible { outline: 2px solid var(--studio-ink); outline-offset: 2px; }
.home-showcase-display { display: grid; justify-items: center; align-content: center; min-width: 0; padding-block-end: 12px; }
.home-showcase-art {
  position: relative; isolation: isolate; display: grid; place-items: center;
  inline-size: min(100%,56svh,570px); aspect-ratio: 1;
}
.home-showcase-art::after {
  content: ""; pointer-events: none; position: absolute; z-index: -1;
  inset: auto 14% 4%; height: 15%; border-radius: 50%;
  background: radial-gradient(ellipse at center,color-mix(in srgb,var(--commerce-ink) 82%,transparent),transparent 72%);
}
.home-showcase-art :deep(.product-packshot) {
  width: 100%; filter: drop-shadow(0 15px 22px color-mix(in srgb, var(--commerce-ink) 28%, transparent));
  transition: transform var(--motion-normal) var(--ease-out);
}
@media (hover:hover) { .home-showcase-art:hover :deep(.product-packshot) { transform: translateY(-4px); } }
.home-showcase-feature { display: flex; justify-content: center; align-items: center; gap: 8px; max-width: 100%; }
.home-showcase-feature button {
  width: 44px; height: 44px; display: grid; place-items: center; flex: none;
  color: var(--studio-ink); border: 1px solid var(--studio-line); border-radius: var(--radius-pill);
}
.home-showcase-feature-title { display: grid; gap: 2px; min-width: 0; padding-inline: 10px; text-align: center; min-inline-size: min(25vw, 156px); }
.home-showcase-feature-title small { color: var(--studio-muted); font-size: .7rem; }
.home-showcase-feature-title strong { overflow-wrap: anywhere; font-size: .92rem; }
.home-showcase-links {
  display: grid; grid-template-columns: repeat(3,minmax(0,1fr));
  border-block-start: 1px solid var(--studio-line); gap: 8px 18px;
}
.home-showcase-links a { min-height: 58px; min-width: 0; display: flex; align-items: center; justify-content: space-between; gap: 5px; padding: 7px 8px; color: var(--studio-ink); }
.home-showcase-links a:hover { background: var(--studio-wash); }
.home-showcase-links a > span { display: grid; gap: 2px; }
.home-showcase-links strong { font-size: .85rem; line-height: 1.15; }
.home-showcase-links small { color: var(--studio-muted); font-size: .72rem; }
.home-showcase-links svg { flex: none; }
@media (max-width: 767px) {
  .home-showcase-inner { padding-block: clamp(12px,3svh,20px) 4px; }
  .home-showcase-stage { grid-template-columns: minmax(0,1fr); gap: 4px; align-content: center; text-align: center; }
  .home-showcase-copy { padding: 0; }
  .home-showcase-eyebrow { margin-bottom: 7px; font-size: .65rem; }
  .home-showcase-copy h1 { font-size: clamp(2rem, 8.6vw, 3.1rem); }
  .home-showcase-copy h1 br { display: none; }
  .home-showcase-subtitle { margin: 8px auto; font-size: .79rem; }
  .home-showcase-art { inline-size: min(100%, 37svh, 300px); }
  .home-showcase-feature-title { min-inline-size: 115px; }
  .home-showcase-display { padding-block-end: 7px; }
  .home-showcase-links { gap: 3px; }
  .home-showcase-links a { min-height: 49px; justify-content: center; text-align: center; padding-inline: 3px; }
  .home-showcase-links strong { font-size: .72rem; }
  .home-showcase-links small, .home-showcase-links svg { display: none; }
}
@media (max-width: 767px) and (max-height: 640px) {
  .home-showcase-art { inline-size: min(100%,31svh,220px); }
}
@media (prefers-reduced-motion: reduce) { .home-showcase-art :deep(.product-packshot) { transition: none; } }
</style>
