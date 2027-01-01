<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { ArrowRight, House, Link2Off, Search, ShoppingBag } from '@lucide/vue';
import BreadcrumbTrail from '../components/common/BreadcrumbTrail.vue';
import { defaultNotFoundDesign, isNotFoundDesign, notFoundDesigns, type NotFoundDesign } from '../../../storefront-404-designs';
import { apiUrl } from '../services/customer';
import { useVisibleRefresh } from '../composables/useVisibleRefresh';

const route = useRoute();
const router = useRouter();
const query = shallowRef('');
const cacheKey = 'dopmart:v1:404-design';
function cachedDesign(): NotFoundDesign {
  try {
    const value = localStorage.getItem(cacheKey);
    if (isNotFoundDesign(value)) return value;
  } catch { /* Storage may be unavailable. */ }
  return defaultNotFoundDesign;
}
const theme = shallowRef<NotFoundDesign>(cachedDesign());
const design = computed(() => notFoundDesigns.find(item => item.id === theme.value)!);
const original = computed(() => theme.value === 'ai-snack-finder');
let controller: AbortController | undefined;
let resumeTimer: ReturnType<typeof setTimeout> | undefined;
let alive = true;
const canRead = () => alive && navigator.onLine !== false && document.visibilityState !== 'hidden';

async function refreshDesign() {
  if (!canRead() || controller) return;
  clearTimeout(resumeTimer);
  resumeTimer = undefined;
  const current = new AbortController();
  controller = current;
  const timeout = setTimeout(() => current.abort(), 3000);
  try {
    const response = await fetch(apiUrl('/storefront/settings'), { signal: current.signal, cache: 'no-store' });
    if (!response.ok) return;
    const data = await response.json();
    if (!alive || current.signal.aborted || controller !== current || !isNotFoundDesign(data?.notFoundDesign)) return;
    theme.value = data.notFoundDesign;
    try { localStorage.setItem(cacheKey, theme.value); } catch { /* Only a recovery cache. */ }
  } catch { /* The 404 must remain usable without API/network access. */ }
  finally {
    clearTimeout(timeout);
    if (controller === current) controller = undefined;
  }
}

function cancelDesignRead() {
  clearTimeout(resumeTimer);
  resumeTimer = undefined;
  controller?.abort();
  controller = undefined;
}

// A tab return can emit focus and visibilitychange alongside online. Coalesce
// that burst, reuse the current read, and never poll or replay a write.
function resumeDesign() {
  if (document.visibilityState === 'hidden') {
    cancelDesignRead();
    return;
  }
  if (!canRead() || controller || resumeTimer !== undefined) return;
  resumeTimer = setTimeout(() => {
    resumeTimer = undefined;
    void refreshDesign();
  }, 100);
}

useVisibleRefresh(resumeDesign);
onMounted(() => {
  window.addEventListener('offline', cancelDesignRead);
  window.addEventListener('blur', cancelDesignRead);
});
onBeforeUnmount(() => {
  alive = false;
  cancelDesignRead();
  window.removeEventListener('offline', cancelDesignRead);
  window.removeEventListener('blur', cancelDesignRead);
});
const pathExpanded = shallowRef(false);
const longPath = computed(() => route.path.length > 80);
const displayPath = computed(() => longPath.value && !pathExpanded.value
  ? `${route.path.slice(0, 55)}…${route.path.slice(-24)}`
  : route.path);
watch(() => route.path, () => {
  pathExpanded.value = false;
  void refreshDesign();
}, { immediate: true });

function submitSearch() {
  const term = query.value.trim();
  void router.push({ name: 'catalog', query: term ? { q: term } : {} });
}
</script>

<template>
  <main id="not-found-view" class="purchase-page" tabindex="-1" aria-labelledby="v1-not-found-title">
    <div class="container v1-not-found-shell">
      <BreadcrumbTrail current="Không tìm thấy trang" />
      <section class="v1-not-found-card" :class="'design-' + theme" :data-404-design="theme">
        <div class="v1-not-found-art">
          <img :src="design.artwork" :width="design.width" :height="design.height" alt="Lỗi 404" />
        </div>
        <div class="v1-not-found-copy">
        <p v-if="theme === 'lac-quay' || theme === 'smart-recovery'" class="v1-not-found-kicker">{{ theme === 'lac-quay' ? '404 / LẠC QUẦY' : '404' }}</p>
        <h1 id="v1-not-found-title"><span>Không tìm thấy</span> <span>trang này</span></h1>
        <p class="v1-not-found-desc" v-if="original">Mình đã tìm khắp các kệ rồi. <span>Bạn đang tìm món gì?</span></p>
        <p class="v1-not-found-desc" v-else>{{ theme === 'lac-quay' ? 'Cùng tìm lại món yêu thích nhé.' : theme === 'smart-recovery' ? 'Thử tìm món khác tại DOP Mart.' : 'Món bạn tìm có thể đã chuyển chỗ.' }}</p>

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
            <ArrowRight v-if="original" :size="20" aria-hidden="true" /><span v-else>Tìm món</span>
          </button>
        </form>

        <div class="v1-not-found-actions">
          <RouterLink to="/" class="purchase-btn" :class="original ? 'purchase-btn-primary' : 'purchase-btn-outline'">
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

.v1-not-found-copy {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 0;
  width: 100%;
}
.v1-not-found-kicker {
  font: 700 var(--text-sm, 14px)/1.4 var(--font-heading);
  color: var(--commerce-action);
  letter-spacing: .07em;
  margin: 0 0 12px;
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

#v1-not-found-input:focus { outline: 2px solid transparent; box-shadow: none; }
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

/* Swap foreground and background atomically during a state or theme change. */
#not-found-view .v1-not-found-submit { transition-property: transform, box-shadow; }

#not-found-view .v1-not-found-submit:is(:hover,:active,:focus-visible),
#not-found-view .v1-not-found-input:not(:placeholder-shown) + button {
  background: var(--cta-primary-bg);
  color: var(--cta-primary-text);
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

/* The original illustration retains its centered hero. Other variants share
   identical controls, semantics and recovery behavior, with art-led layout. */
.design-smart-recovery, .design-lac-quay, .design-missing-snack {
  background: radial-gradient(ellipse at center, var(--bg-subtle, var(--commerce-neutral)), transparent 80%);
}
.v1-not-found-card:not(.design-ai-snack-finder) .v1-not-found-art::before,
.v1-not-found-card:not(.design-ai-snack-finder) .v1-not-found-art::after { display: none; }
.v1-not-found-card:not(.design-ai-snack-finder) .v1-not-found-art img { animation: none; }
.v1-not-found-card:not(.design-ai-snack-finder) .v1-not-found-submit {
  width: auto; min-width: 94px; padding-inline: 16px; border-radius: 100px;
  background: var(--cta-primary-bg); color: var(--cta-primary-text);
  font: var(--font-bold) var(--text-sm)/var(--leading-snug) var(--font-body);
}
.v1-not-found-card:not(.design-ai-snack-finder) .v1-not-found-submit:hover {
  background: var(--cta-primary-hover);
}
.v1-not-found-card:not(.design-ai-snack-finder) .v1-not-found-input { padding-right: 117px; }
.v1-not-found-card:not(.design-ai-snack-finder) .v1-not-found-search {
  border-color: var(--border-strong-field, var(--commerce-field-line));
}
#not-found-view .v1-not-found-card:not(.design-ai-snack-finder) .v1-not-found-actions .purchase-btn {
  color: var(--v1-ink); border-color: transparent; background: transparent;
}
#not-found-view .v1-not-found-card:not(.design-ai-snack-finder) .v1-not-found-actions .purchase-btn:hover {
  color: var(--commerce-action); background: var(--commerce-neutral);
}
.design-missing-snack .v1-not-found-art {
  width: min(95%, 780px, 90svh);
  margin-bottom: 12px;
}
@media (min-width: 900px) {
  .design-smart-recovery, .design-lac-quay {
    display: grid;
    grid-template-columns: minmax(0, 1.18fr) minmax(0, .82fr);
    gap: clamp(24px, 4vw, 72px);
    padding: 24px clamp(16px, 3vw, 48px);
    text-align: left;
  }
  .design-smart-recovery { grid-template-columns: minmax(0, .82fr) minmax(0, 1.18fr); }
  .design-smart-recovery .v1-not-found-art { grid-column: 2; grid-row: 1; }
  .design-smart-recovery .v1-not-found-copy { grid-column: 1; grid-row: 1; }
  .design-smart-recovery .v1-not-found-art, .design-lac-quay .v1-not-found-art {
    width: min(100%, 760px, calc(68svh * 1.333));
    margin: 0 auto;
  }
  .design-smart-recovery .v1-not-found-copy, .design-lac-quay .v1-not-found-copy { align-items: flex-start; }
  .design-smart-recovery #v1-not-found-title, .design-lac-quay #v1-not-found-title { font-size: clamp(30px, 3.1vw, 42px); text-wrap: initial; }
  .design-smart-recovery #v1-not-found-title span, .design-lac-quay #v1-not-found-title span { display: block; }
  .design-smart-recovery .v1-not-found-desc, .design-lac-quay .v1-not-found-desc { text-wrap: initial; }
  .design-smart-recovery .v1-not-found-path, .design-lac-quay .v1-not-found-path { text-align: left; }
  .design-smart-recovery .v1-not-found-actions, .design-lac-quay .v1-not-found-actions { justify-content: flex-start; }
  #not-found-view .design-smart-recovery .v1-not-found-actions .purchase-btn,
  #not-found-view .design-lac-quay .v1-not-found-actions .purchase-btn { padding-inline: 12px; }
}
@media (max-width: 899px) {
  .design-smart-recovery .v1-not-found-art, .design-lac-quay .v1-not-found-art {
    width: min(100%, 430px, calc(44svh * 1.333)); margin-bottom: 12px;
  }
  .v1-not-found-card:not(.design-ai-snack-finder) { justify-content: center; padding-block: 16px; }
  .v1-not-found-card:not(.design-ai-snack-finder) .v1-not-found-desc { margin-bottom: 16px; }
  .v1-not-found-card:not(.design-ai-snack-finder) .v1-not-found-actions { margin-top: 8px; }
  .v1-not-found-card:not(.design-ai-snack-finder) .v1-not-found-location { margin-top: 8px; }
}
@media (max-width: 365px) {
  .v1-not-found-card:not(.design-ai-snack-finder) .v1-not-found-input { padding-right: 100px; }
  .v1-not-found-card:not(.design-ai-snack-finder) .v1-not-found-submit { min-width: 82px; padding-inline: 10px; }
}
</style>
