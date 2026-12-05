<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { HERO_SLIDES } from '../../data/homeData';
import { actions } from '../../runtime/storefront';
import { catalog, resetCatalog } from '../../stores/catalog';
import snackArtwork from '../../assets/banner/premium-snack.webp';
import noodlesArtwork from '../../assets/banner/premium-noodles.webp';
import drinksArtwork from '../../assets/banner/premium-drinks.webp';
import chipBurst from '../../assets/banner/hero-chip-burst.webp';
import noodleBurst from '../../assets/banner/premium-noodle-burst.webp';
import iceBurst from '../../assets/banner/hero-ice-burst.webp';

defineProps<{ loading?: boolean }>();

const index = ref(0);
const paused = ref(false);
const hovering = ref(false);
const focused = ref(false);
const slide = computed(() => HERO_SLIDES[index.value]!);
const visuals = {
  brand: { artwork: snackArtwork, burst: chipBurst },
  value: { artwork: noodlesArtwork, burst: noodleBurst },
  break: { artwork: drinksArtwork, burst: iceBurst },
};
const visual = computed(() => visuals[slide.value.id]);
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
  resetCatalog();
  if (slide.value.id === 'value') catalog.category = 'noodles';
  if (slide.value.id === 'break') catalog.category = 'drinks';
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
    :data-theme="slide.id"
    :data-motion-paused="paused"
    aria-label="Khám phá DOP Mart"
    aria-roledescription="carousel"
    @mouseenter="setHover(true)"
    @mouseleave="setHover(false)"
    @focusin="setFocus(true)"
    @focusout="onFocusOut"
  >
    <div class="campaign-shell">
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
            <div class="campaign-glow"></div>
            <img class="campaign-burst" :src="visual.burst" alt="" decoding="async" />
            <div class="campaign-floor"></div>
            <img class="campaign-pack" :src="visual.artwork" alt="" decoding="async" width="1448" height="1086" :fetchpriority="index === 0 ? 'high' : 'auto'" />
          </div>
          <div class="campaign-navigation" role="group" aria-label="Điều khiển banner">
            <button type="button" class="campaign-pause" :aria-label="paused ? 'Phát tự động' : 'Tạm dừng tự động'" @click="togglePause">
              <svg v-if="paused" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m9 5 11 7-11 7Z"/></svg>
              <svg v-else width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h3v14H7zm7 0h3v14h-3z"/></svg>
            </button>
            <div class="campaign-pagination">
              <button type="button" class="campaign-arrow" aria-label="Slide trước" @click="select(index - 1)"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m14 6-6 6 6 6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
              <button v-for="(item, i) in HERO_SLIDES" :key="item.id" type="button" class="campaign-dot campaign-tab" :class="{ 'is-active': i === index }" :aria-label="'Slide ' + (i + 1) + ': ' + item.label" :aria-pressed="i === index" @click="select(i)"><span></span></button>
              <button type="button" class="campaign-arrow" aria-label="Slide sau" @click="select(index + 1)"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m10 6 6 6-6 6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
            </div>
          </div>
        </div>
      </template>
    </div>
  </section>
</template>

<style scoped>
#hero-section.campaign-hero {
  --campaign-deep: #78090e;
  --campaign-mid: #c51019;
  --campaign-light: #ff922e;
  --campaign-accent: #ffdc49;
  --campaign-copy: #fff;
  --campaign-muted: #fff5e8;
  background: none;
  min-height: 0;
  padding: 0;
  border: 0;
  position: relative;
}
#hero-section.campaign-hero[data-theme="value"] {
  --campaign-deep: #821c17;
  --campaign-mid: #c93613;
  --campaign-light: #ff9e32;
  --campaign-accent: #ffe393;
  --campaign-muted: #fff0da;
}
#hero-section.campaign-hero[data-theme="break"] {
  --campaign-deep: #053d51;
  --campaign-mid: #047c9c;
  --campaign-light: #76ceea;
  --campaign-accent: #ddfbff;
  --campaign-muted: #e6fbff;
}
#hero-section.campaign-hero::after { content: none; }
.campaign-shell { width: 100%; }
.campaign-banner {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 46%) minmax(0, 54%);
  min-height: clamp(490px, 39vw, 630px);
  width: 100%;
  overflow: hidden;
  isolation: isolate;
  color: var(--campaign-copy);
  background:
    radial-gradient(ellipse at 77% 49%, var(--campaign-light) 0%, transparent 43%),
    linear-gradient(112deg, var(--campaign-deep) 8%, var(--campaign-mid) 65%, var(--campaign-deep) 125%);
}
.campaign-banner::before {
  content: "";
  position: absolute;
  inset: 0;
  background: repeating-conic-gradient(from 13deg at 77% 51%, #ffffff0f 0deg 1deg, transparent 2deg 13deg);
  mask-image: linear-gradient(90deg, transparent 29%, #000 72%, #000);
  opacity: .5;
  pointer-events: none;
}
.campaign-copy {
  min-width: 0;
  padding: clamp(28px, 5vw, 72px) 12px clamp(26px, 3.6vw, 52px)
    clamp(22px, 5vw, 96px);
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 20px;
  position: relative;
  z-index: 4;
}
.campaign-header { display: flex; align-items: center; gap: 14px; }
.campaign-mark {
  font-family: 'Be Vietnam Pro', 'Inter', sans-serif;
  color: #fff;
  font-size: 31px;
  font-weight: 900;
  letter-spacing: -.085em;
  line-height: .95;
  white-space: nowrap;
}
.campaign-mark span { font-size: .72em; color: var(--campaign-accent); letter-spacing: -.08em; }
.campaign-header-divider { height: 28px; width: 1px; background: #ffffff55; }
.campaign-series { font-size: 10px; font-weight: 700; line-height: 1.16; letter-spacing: .09em; text-transform: uppercase; color: var(--campaign-muted); }
.campaign-eyebrow { font-size: 10px; font-weight: 800; letter-spacing: .15em; margin-bottom: 16px; color: var(--campaign-accent); }
.campaign-title {
  font-family: 'Be Vietnam Pro', 'Inter', sans-serif;
  font-size: clamp(30px, 3.8vw, 66px);
  font-size: clamp(20px, 11cqi, 76px);
  line-height: .99;
  font-weight: 900;
  font-style: italic;
  letter-spacing: -.055em;
  color: #fff;
  margin: 0;
  text-shadow: 0 3px 28px #0002;
}
.campaign-title span { display: block; white-space: nowrap; }
.campaign-accent { color: var(--campaign-accent); margin-top: 7px; }
.campaign-description {
  font-size: clamp(14px, 1.15vw, 17px);
  line-height: 1.65;
  max-width: 35ch;
  min-height: 4.95em;
  margin: 20px 0 24px;
  color: var(--campaign-muted);
  font-weight: 500;
  text-wrap: pretty;
}
.campaign-cta {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 15px;
  min-height: 52px;
  padding: 11px 18px 11px 22px;
  border: 1px solid #ffffffaa;
  border-radius: 999px;
  background: #d71920;
  color: #fff;
  font-size: 14px;
  font-weight: 750;
  box-shadow: 0 8px 20px #22112129;
  cursor: pointer;
  transition: background .2s, transform .2s;
}
.campaign-cta:hover { background: #981920; transform: translateY(-2px); }
.campaign-cta:active { transform: translateY(1px); }
.campaign-note { color: var(--campaign-muted); font-weight: 600; font-size: 11px; display: flex; gap: 8px; align-items: center; }
.campaign-note span { color: var(--campaign-accent); font-size: 16px; font-family: sans-serif; }
.campaign-art {
  position: relative;
  min-width: 0;
  min-height: 100%;
  isolation: isolate;
  pointer-events: none;
  overflow: hidden;
}
.campaign-glow {
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse at 50% 50%, #fff6 0, transparent 54%);
  opacity: .7;
}
/* Artwork, independent effects and text/control layers remain separate. */
.campaign-burst {
  position: absolute;
  inset: 4% 0 10%;
  width: 100%;
  height: 86%;
  object-fit: contain;
  pointer-events: none;
  z-index: 1;
  opacity: .34;
  animation: campaign-burst-drift 7s ease-in-out infinite alternate;
}
.campaign-floor {
  position: absolute;
  left: 12%; right: 9%; bottom: 13%; height: 15%;
  background: radial-gradient(ellipse at center, #0005, transparent 68%);
  filter: blur(12px);
  animation: campaign-shadow 6s ease-in-out infinite;
}
.campaign-pack {
  position: absolute;
  inset: 2% 3% 12% 1%;
  width: 96%;
  height: 86%;
  z-index: 3;
  object-fit: contain;
  filter: drop-shadow(0 9px 14px #0003);
  animation: campaign-float 6s ease-in-out infinite;
  will-change: transform;
}
.campaign-navigation {
  position: absolute; right: clamp(16px, 4vw, 72px); bottom: 16px; z-index: 6;
  display: flex; align-items: center; gap: 6px; color: #fff;
}
.campaign-pagination {
  display: flex; align-items: center; gap: 0; padding: 2px 4px;
  border-radius: 40px; background: #00193255; border: 1px solid #fff4;
  -webkit-backdrop-filter: blur(7px); backdrop-filter: blur(7px);
}
.campaign-navigation button {
  display: grid; place-items: center; background: transparent; border: 0;
  color: #fff; cursor: pointer; border-radius: 50%; transition: background .2s, opacity .2s;
}
.campaign-arrow, .campaign-pause { width: 44px; height: 44px; }
.campaign-pause { background: #00193255 !important; border: 1px solid #fff4 !important; opacity: .85; }
.campaign-dot { width: 36px; height: 44px; }
.campaign-dot span { display: block; width: 9px; height: 9px; background: transparent; border: 1.5px solid #fffc; border-radius: 50%; transition: background .2s, scale .2s; }
.campaign-dot.is-active span { background: #fff; border-color: #fff; scale: 1.2; }
.campaign-navigation button:hover { background: #ffffff2b; }
.campaign-hero button:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
@keyframes campaign-float {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-1.6%); }
}
@keyframes campaign-shadow {
  0%, 100% { opacity: .95; transform: scale(1,.75); }
  50% { opacity: .65; transform: scale(1.12,.7); }
}
@keyframes campaign-burst-drift {
  0% { transform: translate3d(-.7%,1%,0) rotate(-1.7deg) scale(1.02); }
  100% { transform: translate3d(1.1%,-1%,0) rotate(1.7deg) scale(1.045); }
}
[data-motion-paused="true"] .campaign-pack,
[data-motion-paused="true"] .campaign-burst,
[data-motion-paused="true"] .campaign-floor { animation-play-state: paused; }
@media (min-width: 768px) and (max-width: 1050px) {
  .campaign-banner { min-height: 420px; grid-template-columns: 45% 55%; }
  .campaign-copy { padding: 28px 12px 28px 34px; gap: 17px; }
  .campaign-description { font-size: 13px; }
  .campaign-navigation { right: 16px; bottom: 12px; }
}
@media (max-width: 767px) {
  #hero-section.campaign-hero { padding: 0; }
  .campaign-banner {
    grid-template-columns: 1fr; border-radius: 0; min-height: 0;
    background: radial-gradient(ellipse at 54% 78%, var(--campaign-light), transparent 42%),
      linear-gradient(165deg, var(--campaign-deep) 7%, var(--campaign-mid) 72%, var(--campaign-deep) 125%);
  }
  .campaign-banner::before {
    mask-image: linear-gradient(180deg, transparent 27%, #000 70%);
    background: repeating-conic-gradient(from 13deg at 50% 78%, #ffffff10 0deg 1deg, transparent 2deg 13deg);
  }
  .campaign-copy { padding: 19px 20px 2px; gap: 15px; }
  .campaign-mark { font-size: 25px; }
  .campaign-series { font-size: 9px; }
  .campaign-header-divider { height: 23px; }
  .campaign-eyebrow { font-size: 9px; margin-bottom: 8px; }
  .campaign-title { font-size: clamp(30px, 10vw, 52px); font-size: clamp(20px, 11cqi, 52px); }
  .campaign-description { font-size: 13px; line-height: 1.5; margin: 10px 0 12px; min-height: 3em; max-width: 48ch; }
  .campaign-note { display: none; }
  .campaign-cta { min-height: 44px; font-size: 12px; padding: 10px 14px; }
  .campaign-art { min-height: 0; height: auto; aspect-ratio: 1.24; }
  .campaign-pack { inset: 0 3% 15%; width: 94%; height: 85%; }
  .campaign-floor { bottom: 16%; }
  .campaign-burst { height: 80%; top: 0; }
  .campaign-navigation { right: 12px; bottom: 9px; gap: 4px; }
  .campaign-pagination { padding: 0 2px; }
  .campaign-dot { width: 27px; }
  .campaign-arrow, .campaign-pause { width: 42px; height: 42px; }
}
@media (max-width: 359px) {
  .campaign-copy { padding-inline: 18px; }
  .campaign-description { min-height: 4.5em; }
}
@media (prefers-reduced-motion: reduce) {
  .campaign-pack, .campaign-burst, .campaign-floor { animation: none; }
  .campaign-hero button { transition: none; }
}
</style>
