<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { ArrowRight, House, Link2Off, Search, ShoppingBag } from '@lucide/vue';
import BreadcrumbTrail from '../components/common/BreadcrumbTrail.vue';

const route = useRoute();
const router = useRouter();
const query = shallowRef('');
const pathExpanded = shallowRef(false);
const longPath = computed(() => route.path.length > 80);
const displayPath = computed(() => longPath.value && !pathExpanded.value
  ? `${route.path.slice(0, 55)}…${route.path.slice(-24)}`
  : route.path);
watch(() => route.path, () => { pathExpanded.value = false; });

function submitSearch() {
  const term = query.value.trim();
  void router.push({ name: 'catalog', query: term ? { q: term } : {} });
}
</script>

<template>
  <main id="not-found-view" class="purchase-page" tabindex="-1" aria-labelledby="v1-not-found-title">
    <div class="container v1-not-found-shell">
      <BreadcrumbTrail current="Không tìm thấy trang" />
      <section class="v1-not-found-card">
        <div class="v1-not-found-art">
          <img src="../assets/images/dop-404.webp" width="1942" height="809" alt="Lỗi 404" />
        </div>
        <h1 id="v1-not-found-title">Không tìm thấy trang này</h1>
        <p class="v1-not-found-desc">Mình đã tìm khắp các kệ rồi. <span>Bạn đang tìm món gì?</span></p>

        <form class="v1-not-found-search" role="search" aria-label="Tìm món tại DOP Mart" @submit.prevent="submitSearch">
          <label class="commerce27-sr-only" for="v1-not-found-input">Tìm nhanh sản phẩm</label>
          <Search :size="20" aria-hidden="true" />
          <input
            id="v1-not-found-input"
            v-model="query"
            type="search"
            maxlength="120"
            class="v1-not-found-input"
            placeholder="Tên món, thương hiệu"
          />
          <button type="submit" aria-label="Tìm món" class="v1-not-found-submit">
            <ArrowRight :size="20" aria-hidden="true" />
          </button>
        </form>

        <div class="v1-not-found-actions">
          <RouterLink to="/" class="purchase-btn purchase-btn-primary">
            <House :size="17" aria-hidden="true" />
            <span>Về trang chủ</span>
          </RouterLink>
          <RouterLink to="/products" class="purchase-btn purchase-btn-outline">
            <ShoppingBag :size="17" aria-hidden="true" />
            <span>Tất cả sản phẩm</span>
          </RouterLink>
        </div>
        <div class="v1-not-found-location">
          <code id="v1-not-found-path" class="v1-not-found-path"><Link2Off :size="14" aria-hidden="true" />{{ displayPath }}</code>
          <button
            v-if="longPath"
            type="button"
            class="purchase-text-link v1-not-found-path-toggle"
            :aria-expanded="pathExpanded"
            aria-controls="v1-not-found-path"
            @click="pathExpanded = !pathExpanded"
          >{{ pathExpanded ? 'Thu gọn đường dẫn' : 'Xem đường dẫn đầy đủ' }}</button>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
#not-found-view {
  --glow: var(--v1-gift-sapphire-light);
  display: flex;
  overflow: clip;
  background: linear-gradient(var(--commerce-paper) 78%, var(--commerce-canvas));
  padding-block: 14px 32px;
}

.v1-not-found-shell {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.v1-not-found-card {
  position: relative;
  isolation: isolate;
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 24px 16px;
}

.v1-not-found-art {
  position: relative;
  width: min(92%, 590px, 65svh);
  margin-bottom: clamp(32px, 5svh, 48px);
}

.v1-not-found-art::before,
.v1-not-found-art::after {
  content: "";
  position: absolute;
  z-index: -1;
  pointer-events: none;
}

.v1-not-found-art::before {
  inset: -48% -53% -32%;
  background:
    radial-gradient(color-mix(in srgb, var(--glow) 19%, transparent) 1px, transparent 1.3px) center / 21px 21px,
    radial-gradient(ellipse, color-mix(in srgb, var(--glow) 15%, transparent), transparent 70%);
  mask-image: radial-gradient(ellipse, currentColor 22%, transparent 70%);
}

.v1-not-found-art::after {
  inset: 101% 10% -12%;
  background: radial-gradient(ellipse, color-mix(in srgb, var(--glow) 32%, transparent), transparent 70%);
  filter: blur(5px);
}

.v1-not-found-art img {
  display: block;
  width: 100%;
  height: auto;
}

@media (prefers-reduced-motion: no-preference) {
  .v1-not-found-art img {
    animation: dop-hover 2.4s ease-in-out 2;
  }
  @keyframes dop-hover {
    50% { transform: translateY(-8px); }
  }
}

#v1-not-found-title {
  margin: 0;
  color: var(--v1-ink);
  font: 800 clamp(22px, 6.1vw, 42px)/1.24 var(--font-heading);
  letter-spacing: -.045em;
  text-wrap: balance;
}

.v1-not-found-desc {
  margin: 10px 0 24px;
  font: 400 16px/1.55 var(--font-body);
  text-wrap: balance;
  color: var(--v1-muted);
}

.v1-not-found-search,
.v1-not-found-location {
  width: min(100%, 450px);
  color: var(--v1-muted);
}

.v1-not-found-search {
  position: relative;
  display: flex;
  align-items: center;
  background: var(--commerce-paper);
  border: 1px solid color-mix(in srgb, var(--v1-ink) 21%, transparent);
  border-radius: 100px;
  box-shadow: 0 5px 20px color-mix(in srgb, var(--v1-ink) 6%, transparent);
}

.v1-not-found-search > svg {
  position: absolute;
  left: 17px;
  pointer-events: none;
}

.v1-not-found-search:has(input:focus),
.v1-not-found-submit:focus-visible {
  outline: 2px solid var(--commerce-focus);
  outline-offset: 2px;
}

.v1-not-found-input {
  min-width: 0;
  flex: 1;
  padding: 0 60px 0 48px;
  min-height: 54px;
  background: transparent;
  border: 0;
  border-radius: inherit;
  color: var(--v1-ink);
  font: 400 16px/1.4 var(--font-body);
}

#v1-not-found-input:focus { outline: none; box-shadow: none; }
.v1-not-found-input::placeholder { color: var(--v1-muted); }

.v1-not-found-submit {
  position: absolute;
  right: 5px;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 50%;
  background: var(--commerce-neutral);
  color: var(--v1-ink);
}

#not-found-view .v1-not-found-submit:is(:hover,:active,:focus-visible),
#not-found-view .v1-not-found-input:not(:placeholder-shown) + button {
  background: var(--commerce-action);
  color: var(--commerce-paper);
}

.v1-not-found-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
  margin-top: 20px;
}

#not-found-view .v1-not-found-actions .purchase-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 48px;
  border-radius: 100px;
  padding-inline: 22px;
}

.v1-not-found-location {
  margin-top: 24px;
  padding-inline: 1px;
  text-align: left;
}

.v1-not-found-path {
  display: block;
  text-align: center;
  font-size: 12px;
  line-height: 1.6;
  overflow-wrap: anywhere;
  unicode-bidi: isolate;
}

.v1-not-found-path svg { display: inline; margin-right: 7px; vertical-align: -2px; }
.v1-not-found-card .v1-not-found-path-toggle { width: 100%; justify-content: center; padding-inline: 0; margin: 0; min-height: 44px; }

@media (max-width: 767px) {
  #not-found-view { padding-block: 0; background: var(--commerce-paper); }
  .v1-not-found-desc span { display: block; }
  .v1-not-found-art { width: min(100%, 450px, 56svh); }
  #v1-not-found-title { font-size: clamp(22px, 6.8vw, 34px); }
  .v1-not-found-desc { font-size: 15px; }
  .v1-not-found-actions { gap: 8px; }
  #not-found-view .v1-not-found-actions .purchase-btn { padding-inline: 15px; gap: 6px; }
}

@media (max-width: 365px) {
  #not-found-view .v1-not-found-actions .purchase-btn { padding-inline: 8px; font-size: 13px; }
  .v1-not-found-input { padding-inline: 40px 52px; }
  .v1-not-found-search > svg { left: 12px; }
}

@media (max-height: 640px) {
  .v1-not-found-card { padding-block: 16px; }
  .v1-not-found-art { margin-bottom: 24px; width: min(100%, 48svh); }
  .v1-not-found-desc { margin-block: 6px 14px; }
  .v1-not-found-actions, .v1-not-found-location { margin-top: 12px; }
}
</style>
