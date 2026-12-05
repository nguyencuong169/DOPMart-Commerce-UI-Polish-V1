<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { HERO_SLIDES } from '../../data/homeData';
import { actions } from '../../runtime/storefront';
import { catalog, resetCatalog } from '../../stores/catalog';
import bluePack from '../../assets/banner/DOP_Blue.webp';
import redPack from '../../assets/banner/Banner_Red.webp';
import orangePack from '../../assets/banner/DOP_Orange.webp';
import cola from '../../assets/products/cola.webp';

defineProps<{ loading?: boolean }>();

const index = ref(0);
const paused = ref(false);
const hovering = ref(false);
const focused = ref(false);
const slide = computed(() => HERO_SLIDES[index.value]!);
const visuals = {
  brand: [redPack, bluePack, orangePack],
  value: [redPack, orangePack],
  break: [redPack, orangePack, cola],
};
let timer: ReturnType<typeof setInterval> | undefined;
let reduceMotion: MediaQueryList | undefined;

function stopTimer() {
  if (timer !== undefined) clearInterval(timer);
  timer = undefined;
}
function startTimer() {
  stopTimer();
  if (paused.value || hovering.value || focused.value) return;
  timer = setInterval(() => {
    if (!document.hidden) index.value = (index.value + 1) % HERO_SLIDES.length;
  }, 8500);
}
function select(i: number) {
  index.value = (i + HERO_SLIDES.length) % HERO_SLIDES.length;
  startTimer();
}
function setHover(value: boolean) {
  hovering.value = value;
  startTimer();
}
function setFocus(value: boolean) {
  focused.value = value;
  startTimer();
}
function onFocusOut(event: FocusEvent) {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) setFocus(false);
}
function togglePause() {
  paused.value = !paused.value;
  startTimer();
}
function motionPreferenceChanged(event: MediaQueryListEvent) {
  if (event.matches) paused.value = true;
  startTimer();
}
function primary() {
  if (slide.value.destination === 'deals') {
    actions.switchView('deals');
    return;
  }
  resetCatalog();
  if (slide.value.destination === 'combo') catalog.category = 'combo';
  actions.switchView('catalog');
}

onMounted(() => {
  reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  paused.value = reduceMotion.matches;
  reduceMotion.addEventListener('change', motionPreferenceChanged);
  startTimer();
});
onUnmounted(() => {
  stopTimer();
  reduceMotion?.removeEventListener('change', motionPreferenceChanged);
});
</script>

<template>
  <section
    id="hero-section"
    class="campaign-hero"
    aria-label="Khám phá DOP Mart"
    aria-roledescription="carousel"
    @mouseenter="setHover(true)"
    @mouseleave="setHover(false)"
    @focusin="setFocus(true)"
    @focusout="onFocusOut"
  >
    <div class="container">
      <div v-if="loading" class="skeleton-row skeleton-hero" aria-hidden="true"></div>
      <template v-else>
        <div class="campaign-banner" :data-theme="slide.id" role="group" aria-roledescription="slide" :aria-label="(index + 1) + ' / ' + HERO_SLIDES.length">
          <div class="campaign-copy" :key="slide.id" :aria-live="paused || focused || hovering ? 'polite' : 'off'">
            <header class="campaign-header">
              <span class="campaign-mark">DOP<span>Mart</span></span>
              <span class="campaign-header-divider" aria-hidden="true"></span>
              <span class="campaign-series">For office<br />For you.</span>
            </header>
            <div class="campaign-message">
              <p class="campaign-eyebrow">{{ slide.eyebrow }}</p>
              <h1 class="campaign-title" :aria-label="slide.id === 'brand' ? 'Small Money – Big Happy' : undefined">
                <span>{{ slide.title }}</span>
                <span class="campaign-accent">{{ slide.accent }}</span>
              </h1>
              <p class="campaign-description">{{ slide.description }}</p>
              <button class="campaign-cta" type="button" @click="primary">
                {{ slide.cta }}
                <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12h13m-6-6 6 6-6 6" stroke-linecap="round" stroke-linejoin="round"/></svg>
              </button>
            </div>
            <p class="campaign-note"><span aria-hidden="true">✳</span> {{ slide.note }}</p>
          </div>
          <div class="campaign-art" :key="slide.id + '-art'" aria-hidden="true">
            <div class="campaign-sun"></div>
            <div class="campaign-orbit campaign-orbit--outer"></div>
            <div class="campaign-orbit campaign-orbit--inner"></div>
            <div class="campaign-art-text">{{ slide.artwork }}</div>
            <span class="campaign-spark campaign-spark--top">✦</span>
            <span class="campaign-spark campaign-spark--bottom">✳</span>
            <div class="campaign-pack-stage">
              <img v-for="(image, i) in visuals[slide.id]" :key="image" :src="image" :class="['campaign-pack', 'campaign-pack--' + i]" alt="" decoding="async" :fetchpriority="index === 0 ? 'high' : 'auto'" />
            </div>
            <div class="campaign-art-footer">
              <span>THE DOP MART CLUB</span><span>SNACK EDITION / 0{{ index + 1 }}</span>
            </div>
          </div>
        </div>
        <div class="campaign-navigation">
          <div class="campaign-tabs" role="group" aria-label="Chọn thông điệp">
            <button v-for="(item, i) in HERO_SLIDES" :key="item.id" type="button" class="campaign-tab" :class="{ 'is-active': i === index }" :aria-label="'Slide ' + (i + 1) + ': ' + item.label" :aria-pressed="i === index" @click="select(i)">
              <span class="campaign-tab-index">0{{ i + 1 }}</span><span class="campaign-tab-label">{{ item.label }}</span>
            </button>
          </div>
          <div class="campaign-controls" role="group" aria-label="Điều khiển banner">
            <button type="button" :aria-label="paused ? 'Phát tự động' : 'Tạm dừng tự động'" @click="togglePause">
              <svg v-if="paused" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m9 5 11 7-11 7Z"/></svg>
              <svg v-else width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h3v14H7zm7 0h3v14h-3z"/></svg>
            </button>
            <button type="button" aria-label="Slide trước" @click="select(index - 1)"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m14 6-6 6 6 6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
            <button type="button" aria-label="Slide sau" @click="select(index + 1)"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m10 6 6 6-6 6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
          </div>
        </div>
      </template>
    </div>
  </section>
</template>

<style scoped>
#hero-section.campaign-hero {
  background: none;
  min-height: 0;
  padding: 24px 0 12px;
  border: 0;
}
#hero-section.campaign-hero::after { content: none; }
.campaign-banner {
  --campaign-paper: #fff4d8;
  --campaign-ink: #174fb6;
  --campaign-color: #184fca;
  --campaign-pop: #ffd352;
  --campaign-art-ink: #fff0af;
  position: relative;
  display: grid;
  grid-template-columns: 46% 54%;
  min-height: 425px;
  border-radius: 23px;
  overflow: hidden;
  isolation: isolate;
  background: var(--campaign-paper);
  color: #211d18;
}
.campaign-banner[data-theme="value"] {
  --campaign-paper: #fff0dd;
  --campaign-ink: #bb351b;
  --campaign-color: #df4b25;
  --campaign-pop: #ffb438;
  --campaign-art-ink: #fff0b0;
}
.campaign-banner[data-theme="break"] {
  --campaign-paper: #fff0ec;
  --campaign-ink: #ac263c;
  --campaign-color: #c72742;
  --campaign-pop: #fcb640;
  --campaign-art-ink: #ffdf9c;
}
.campaign-copy {
  min-width: 0;
  padding: clamp(24px, 3vw, 43px) clamp(24px, 3.2vw, 46px) 30px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 20px;
  position: relative;
  z-index: 1;
}
.campaign-header { display: flex; align-items: center; gap: 12px; }
.campaign-mark {
  font-family: 'Be Vietnam Pro', 'Inter', sans-serif;
  color: #ba2528;
  font-size: 28px;
  font-weight: 900;
  letter-spacing: -.09em;
  line-height: .95;
  white-space: nowrap;
}
.campaign-mark span { font-size: .72em; color: #211d18; letter-spacing: -.08em; }
.campaign-header-divider { height: 27px; width: 1px; background: #211d1833; }
.campaign-series { font-size: 10px; font-weight: 700; line-height: 1.15; letter-spacing: .06em; text-transform: uppercase; }
.campaign-eyebrow { font-size: 10px; font-weight: 800; letter-spacing: .1em; margin-bottom: 12px; color: var(--campaign-ink); }
.campaign-title {
  font-family: 'Be Vietnam Pro', 'Inter', sans-serif;
  font-size: clamp(36px, 4.45vw, 69px);
  line-height: .99;
  font-weight: 900;
  letter-spacing: -.064em;
  color: #211d18;
  margin: 0;
}
.campaign-title span { display: block; }
.campaign-accent { color: var(--campaign-ink); margin-top: 6px; }
.campaign-description {
  font-size: clamp(13px, 1.1vw, 16px);
  line-height: 1.6;
  max-width: 35ch;
  min-height: 4.8em;
  margin: 16px 0 23px;
  color: #504236;
  font-weight: 500;
  text-wrap: pretty;
}
.campaign-cta {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  min-height: 48px;
  padding: 11px 17px 11px 20px;
  border: 0;
  border-radius: 9px;
  background: #b9282d;
  color: #fff;
  font-size: 14px;
  font-weight: 750;
  cursor: pointer;
  transition: background .2s, transform .2s;
}
.campaign-cta:hover { background: #922026; transform: translateY(-2px); }
.campaign-cta:active { transform: translateY(1px); }
.campaign-note { color: #504236; font-weight: 600; font-size: 11px; display: flex; gap: 7px; align-items: center; }
.campaign-note span { color: var(--campaign-ink); font-size: 17px; }
.campaign-art {
  position: relative;
  min-width: 0;
  min-height: 100%;
  isolation: isolate;
  overflow: hidden;
  background: var(--campaign-color);
  background-image: radial-gradient(circle, #ffffff20 1px, transparent 1.5px);
  background-size: 12px 12px;
}
.campaign-sun {
  position: absolute;
  width: 83%;
  aspect-ratio: 1;
  top: 50%; left: 52%;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: var(--campaign-pop);
}
.campaign-orbit {
  position: absolute;
  width: 103%;
  height: 49%;
  border: 1.5px solid #fff9d890;
  border-radius: 50%;
  top: 32%; left: -1%;
  transform: rotate(-25deg);
}
.campaign-orbit--inner { transform: rotate(29deg); width: 95%; left: 3%; }
.campaign-art-text {
  position: absolute;
  inset: 5% 4% auto;
  z-index: 1;
  font-family: 'Be Vietnam Pro', 'Inter', sans-serif;
  font-size: clamp(33px, 5.2vw, 78px);
  white-space: nowrap;
  text-align: center;
  color: var(--campaign-art-ink);
  font-weight: 900;
  letter-spacing: -.075em;
  opacity: .94;
  transform: rotate(-6deg);
}
.campaign-pack-stage { position: absolute; inset: 13% 3% 5%; z-index: 2; }
.campaign-pack {
  position: absolute;
  height: 85%;
  width: 39%;
  object-fit: contain;
  filter: drop-shadow(5px 15px 9px #1616163b);
  animation: campaign-arrive .55s cubic-bezier(.2,.7,.25,1) both;
}
.campaign-pack--0 { left: 5%; top: 11%; transform: rotate(-19deg); }
.campaign-pack--1 { left: 32%; top: 0%; height: 101%; width: 39%; z-index: 2; transform: rotate(4deg); animation-delay: .08s; }
.campaign-pack--2 { right: 3%; top: 13%; transform: rotate(17deg); animation-delay: .14s; }
[data-theme="value"] .campaign-pack--0 { left: 13%; top: 2%; height: 94%; width: 46%; transform: rotate(-16deg); }
[data-theme="value"] .campaign-pack--1 { left: 47%; top: 12%; height: 83%; width: 43%; transform: rotate(14deg); }
[data-theme="break"] .campaign-pack--2 { right: 0; top: 1%; height: 100%; width: 36%; }
.campaign-spark { color: #fff6d8; position: absolute; z-index: 3; line-height: 1; }
.campaign-spark--top { font-size: clamp(30px, 4vw, 58px); top: 19%; right: 7%; transform: rotate(12deg); }
.campaign-spark--bottom { font-size: clamp(24px, 3.4vw, 49px); bottom: 12%; left: 7%; transform: rotate(-12deg); }
.campaign-art-footer { display: flex; justify-content: space-between; gap: 10px; position: absolute; bottom: 3%; left: 4%; right: 4%; color: #fff; font-size: 9px; font-weight: 800; letter-spacing: .09em; }
.campaign-navigation { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding-top: 12px; }
.campaign-tabs { display: flex; align-items: stretch; gap: 8px; flex: 1; min-width: 0; }
.campaign-tab { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 8px 14px; border: 1px solid transparent; border-radius: 9px; font-size: 12px; font-weight: 700; color: #655b52; cursor: pointer; background: transparent; white-space: nowrap; transition: background .2s, color .2s; }
.campaign-tab-index { font-size: 10px; font-variant-numeric: tabular-nums; }
.campaign-tab.is-active { background: #fff; color: #a9272d; border-color: #e4d9d0; }
.campaign-tab:not(.is-active):hover { background: #eee9e0; }
.campaign-controls { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
.campaign-controls button { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 50%; border: 1px solid #ddd3c7; color: #28211c; background: transparent; cursor: pointer; transition: background .2s; }
.campaign-controls button:hover { background: #fff; }
.campaign-hero button:focus-visible { outline: 2px solid #174fb6; outline-offset: 3px; }
@keyframes campaign-arrive { from { opacity: .4; translate: 0 14px; } to { opacity: 1; translate: 0 0; } }
@media (min-width: 768px) and (max-width: 1000px) {
  .campaign-banner { min-height: 370px; grid-template-columns: 49% 51%; }
  .campaign-title { font-size: clamp(35px, 4.7vw, 48px); }
  .campaign-copy { padding: 24px; gap: 16px; }
  .campaign-tab { padding-inline: 10px; font-size: 11px; }
}
@media (max-width: 767px) {
  #hero-section.campaign-hero { padding: 12px 0 8px; }
  .campaign-banner { grid-template-columns: 1fr; border-radius: 17px; min-height: 0; }
  .campaign-copy { padding: 18px 20px 17px; gap: 16px; }
  .campaign-mark { font-size: 24px; }
  .campaign-series { font-size: 9px; }
  .campaign-header-divider { height: 23px; }
  .campaign-eyebrow { font-size: 9px; margin-bottom: 8px; }
  .campaign-title { font-size: clamp(34px, 10vw, 52px); }
  .campaign-description { font-size: 12px; line-height: 1.5; margin: 10px 0 14px; min-height: 3em; max-width: 47ch; }
  .campaign-note { display: none; }
  .campaign-cta { min-height: 44px; font-size: 12px; padding: 10px 14px; }
  .campaign-art { min-height: 0; height: auto; aspect-ratio: 1.65; }
  .campaign-art-text { font-size: clamp(30px, 10vw, 58px); }
  .campaign-art-footer { font-size: 7px; }
  .campaign-navigation { gap: 6px; padding-top: 8px; }
  .campaign-tabs { gap: 4px; }
  .campaign-tab { justify-content: center; flex: 1; gap: 0; padding: 6px; min-width: 36px; min-height: 44px; }
  .campaign-tab-index { font-size: 12px; }
  .campaign-tab-label { display: none; }
  .campaign-controls { gap: 3px; }
  .campaign-controls button { width: 44px; height: 44px; }
}
@media (prefers-reduced-motion: reduce) { .campaign-pack { animation: none; } .campaign-hero button { transition: none; } }
</style>
