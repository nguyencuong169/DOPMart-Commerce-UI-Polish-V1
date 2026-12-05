<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { HERO_SLIDES } from '../../data/homeData';
import { actions } from '../../runtime/storefront';
import { catalog, resetCatalog } from '../../stores/catalog';
import { createHeroAutoplay } from '../../utils/heroAutoplay';
import snackArtwork from '../../assets/banner/premium-snack.webp';
import noodlesArtwork from '../../assets/banner/premium-noodles-v2.webp';
import drinksArtwork from '../../assets/banner/premium-drinks-v2.webp';
import ingredientAtlas from '../../assets/banner/premium-ingredient-atlas.webp';
import noodleRibbon from '../../assets/banner/premium-noodle-ribbon.webp';
import noodleForeground from '../../assets/banner/premium-noodle-foreground.webp';
import iceArc from '../../assets/banner/premium-ice-arc.webp';
import crystalIce from '../../assets/banner/premium-crystal-ice.webp';

defineProps<{ loading?: boolean }>();

const index = ref(0);
const paused = ref(false);
const slide = computed(() => HERO_SLIDES[index.value]!);
// Positions are relative to the art stage, never to the viewport.
const snackPieces = [
  { sprite: 0, x: 3, y: 20, size: 13, tilt: -22, duration: 4.1, delay: -1.0 },
  { sprite: 1, x: 23, y: 1, size: 12, tilt: 19, duration: 4.8, delay: -2.8 },
  { sprite: 2, x: 83, y: 8, size: 13, tilt: -24, duration: 4.3, delay: -1.9 },
  { sprite: 0, x: 89, y: 57, size: 11, tilt: 22, duration: 5.2, delay: -3.6 },
  { sprite: 3, x: 5, y: 64, size: 10, tilt: -16, duration: 4.6, delay: -2.4 },
  { sprite: 1, x: 63, y: 81, size: 9, tilt: -30, duration: 5.0, delay: -1.5 },
];
const noodlePieces = [
  { sprite: 4, x: 2, y: 15, size: 14, tilt: -15, duration: 5.0, delay: -1.1 },
  { sprite: 5, x: 28, y: 1, size: 11, tilt: -26, duration: 4.5, delay: -2.3 },
  { sprite: 6, x: 82, y: 6, size: 12, tilt: 20, duration: 4.2, delay: -1.7 },
  { sprite: 7, x: 91, y: 48, size: 9, tilt: 15, duration: 4.9, delay: -3.2 },
  { sprite: 5, x: 4, y: 65, size: 11, tilt: 24, duration: 5.3, delay: -3.9 },
  { sprite: 6, x: 78, y: 78, size: 10, tilt: -22, duration: 4.7, delay: -1.0 },
];
const icePieces = [
  { sprite: 0, x: 2, y: 18, size: 12, tilt: -17, duration: 5.0, delay: -1.2 },
  { sprite: 1, x: 80, y: 0, size: 12, tilt: 16, duration: 5.8, delay: -3.0 },
  { sprite: 2, x: 90, y: 44, size: 10, tilt: -12, duration: 4.8, delay: -2.0 },
  { sprite: 3, x: 2, y: 72, size: 12, tilt: 19, duration: 5.4, delay: -3.5 },
  { sprite: 1, x: 88, y: 78, size: 10, tilt: -25, duration: 4.9, delay: -1.8 },
];
// Positions follow the three cans inside the 4:3 image, not the viewport.
const condensationDrops = [
  { x: 19, y: 23, size: .85, fall: 570, duration: 4.4, delay: -2.7 },
  { x: 36.5, y: 35, size: .65, fall: 610, duration: 5.1, delay: -1.6 },
  { x: 39.4, y: 39, size: .8, fall: 560, duration: 4.8, delay: -3.4 },
  { x: 62.8, y: 44, size: .65, fall: 650, duration: 5.2, delay: -.9 },
  { x: 68.6, y: 24, size: .75, fall: 600, duration: 4.5, delay: -2.2 },
  { x: 85.2, y: 35, size: .8, fall: 640, duration: 5.4, delay: -4.2 },
];
const visuals = {
  brand: { artwork: snackArtwork, pieces: snackPieces, burst: null },
  value: { artwork: noodlesArtwork, pieces: noodlePieces, burst: noodleRibbon },
  break: { artwork: drinksArtwork, pieces: icePieces, burst: iceArc },
};
const visual = computed(() => visuals[slide.value.id]);
const { start: startTimer, stop: stopTimer } = createHeroAutoplay(
  () => !paused.value && !document.hidden,
  () => { index.value = (index.value + 1) % HERO_SLIDES.length; },
);
let reduceMotion: MediaQueryList | undefined;

function select(i: number) {
  index.value = (i + HERO_SLIDES.length) % HERO_SLIDES.length;
  startTimer();
}
// Pointer hover/click must not indefinitely suspend the carousel.
function onKeyboardFocus(event: FocusEvent) {
  const target = event.target as HTMLElement | null;
  if (target?.matches(':focus-visible') && !target.closest('.campaign-navigation')) {
    paused.value = true;
    stopTimer();
  }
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
  document.addEventListener('visibilitychange', startTimer);
  startTimer();
});
onUnmounted(() => {
  stopTimer();
  reduceMotion?.removeEventListener('change', motionPreferenceChanged);
  document.removeEventListener('visibilitychange', startTimer);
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
    @focusin="onKeyboardFocus"
  >
    <div class="campaign-shell">
      <div v-if="loading" class="skeleton-row skeleton-hero" aria-hidden="true"></div>
      <template v-else>
        <div class="campaign-banner" :data-theme="slide.id" role="group" aria-roledescription="slide" :aria-label="(index + 1) + ' / ' + HERO_SLIDES.length">
          <div class="campaign-copy" :key="slide.id" :aria-live="paused ? 'polite' : 'off'">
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
            <div class="campaign-signature">
              <p class="campaign-philosophy">
                <span>Ở nhà có vợ</span><span class="campaign-philosophy-separator" aria-hidden="true">–</span><strong>Ở công ty có DOP</strong>
              </p>
              <p class="campaign-note">{{ slide.note }}</p>
            </div>
          </div>
          <div class="campaign-art" :key="slide.id + '-art'" aria-hidden="true">
            <div class="campaign-glow"></div>
            <img v-if="visual.burst" class="campaign-burst campaign-burst--back" :class="'campaign-burst--' + slide.id" :src="visual.burst" alt="" decoding="async" />
            <div class="campaign-floor"></div>
            <img class="campaign-pack" :src="visual.artwork" alt="" decoding="async" width="1448" height="1086" :fetchpriority="index === 0 ? 'high' : 'auto'" />
            <!-- A distinct thin foreground ribbon overlaps only the cup rims at
                 their base, instead of duplicating the full rear noodle ring. -->
            <img v-if="slide.id === 'value'" class="campaign-burst campaign-burst--front" :src="noodleForeground" alt="" decoding="async" />
            <span v-for="(piece, i) in visual.pieces" :key="i" class="campaign-ingredient" :class="{ 'campaign-ingredient--ice': slide.id === 'break' }"
              :style="{
                '--piece-x': piece.x + '%', '--piece-y': piece.y + '%',
                '--piece-size': piece.size + '%', '--piece-tilt': piece.tilt + 'deg',
                '--piece-duration': piece.duration + 's', '--piece-delay': piece.delay + 's',
                '--piece-bg-x': (slide.id === 'break' ? (piece.sprite % 2) * 100 : (piece.sprite % 4) * 100 / 3) + '%',
                '--piece-bg-y': Math.floor(piece.sprite / (slide.id === 'break' ? 2 : 4)) * 100 + '%',
                '--piece-image': 'url(' + (slide.id === 'break' ? crystalIce : ingredientAtlas) + ')'
              }"></span>
            <div v-if="slide.id === 'break'" class="campaign-condensation">
              <span v-for="(drop, i) in condensationDrops" :key="i" class="campaign-droplet"
                :style="{
                  '--drop-x': drop.x + '%', '--drop-y': drop.y + '%', '--drop-size': drop.size + '%',
                  '--drop-travel': drop.fall + '%', '--drop-duration': drop.duration + 's',
                  '--drop-delay': drop.delay + 's'
                }"></span>
            </div>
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
  /* Golden-orange stage with a pale lemon spotlight. The deeper orange
     behind the copy preserves white text contrast while the cans stay bright. */
  --campaign-deep: #a73b08;
  --campaign-mid: #f39b13;
  --campaign-light: #fff0ad;
  --campaign-accent: #fff0a3;
  --campaign-muted: #fff8e7;
}
#hero-section.campaign-hero::after { content: none; }
.campaign-shell { width: 100%; }
.campaign-banner {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 40%) minmax(0, 60%);
  align-items: center;
  min-height: clamp(460px, 38vw, 640px);
  padding: 18px max(clamp(22px, 3.8vw, 64px), calc((100% - 1500px) / 2)) 58px;
  box-sizing: border-box;
  width: 100%;
  overflow: hidden;
  isolation: isolate;
  color: var(--campaign-copy);
  background: linear-gradient(112deg, var(--campaign-deep) 8%, var(--campaign-mid) 65%, var(--campaign-deep) 125%);
}
.campaign-banner[data-theme="break"] {
  background: linear-gradient(112deg, var(--campaign-deep) 0%, #c34c0a 35%, var(--campaign-mid) 69%, #ffb62a 100%);
}
.campaign-copy {
  min-width: 0;
  padding: 12px 0 8px;
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: clamp(18px, 2.2vw, 34px);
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
  font-size: clamp(20px, 12.4cqi, 76px);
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
  max-width: 39ch;
  margin: 16px 0 20px;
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
.campaign-signature { display: grid; gap: 5px; }
.campaign-note { margin: 0; color: var(--campaign-muted); font-size: 11px; line-height: 1.4; }
.campaign-philosophy {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 3px 6px;
  margin: 0;
  color: var(--campaign-muted);
  font-size: clamp(11px, 1.1vw, 15px);
  font-weight: 650;
  line-height: 1.35;
}
.campaign-philosophy strong { color: var(--campaign-accent); font-weight: 850; }
.campaign-philosophy-separator { color: var(--campaign-accent); }
.campaign-art {
  position: relative;
  min-width: 0;
  width: 100%;
  aspect-ratio: 1.39;
  isolation: isolate;
  pointer-events: none;
  overflow: visible;
  margin-left: -2%;
}
.campaign-glow {
  /* Overscan the art so the radial stage light fades away on every side
     before reaching the layer perimeter, even on tall mobile viewports. */
  position: absolute;
  inset: -65% -56%;
  z-index: 0;
  pointer-events: none;
  background: radial-gradient(ellipse closest-side at 49% 49%,
    var(--campaign-light) 0%, transparent 94%);
  background: radial-gradient(ellipse closest-side at 49% 49%,
    var(--campaign-light) 0%,
    color-mix(in srgb, var(--campaign-light) 58%, transparent) 28%,
    color-mix(in srgb, var(--campaign-light) 19%, transparent) 62%,
    transparent 94%);
}
.campaign-glow::after {
  content: "";
  position: absolute;
  inset: 0;
  background: repeating-conic-gradient(from 13deg at 49% 49%,
    #ffffff29 0deg, #ffffff10 1.15deg, transparent 3.6deg 15deg);
  mask-image: radial-gradient(ellipse closest-side at 49% 49%, #000 0%, #000 20%, #0009 54%, transparent 94%);
  -webkit-mask-image: radial-gradient(ellipse closest-side at 49% 49%, #000 0%, #000 20%, #0009 54%, transparent 94%);
  opacity: .88;
}
/* Both effect assets have transparent perimeter padding. Neither is clipped
    against a hard image edge or stretched to fill an arbitrary box. */
.campaign-burst {
  position: absolute;
  inset: -5% -5%;
  width: 110%;
  height: 110%;
  object-fit: contain;
  pointer-events: none;
  z-index: 1;
  opacity: 1;
  animation: campaign-burst-drift 7s ease-in-out infinite alternate;
}
.campaign-burst--value {
  inset: -3% -7% -5%;
  width: 114%;
  height: 108%;
  animation-duration: 8s;
}
/* The rear ring ends above the feet, preventing a dense stack of noodles
   between the cups. Its upper and lateral strands remain unchanged. */
.campaign-burst--back.campaign-burst--value {
  mask-image: linear-gradient(to bottom, #000 0%, #000 64%, transparent 79%);
  -webkit-mask-image: linear-gradient(to bottom, #000 0%, #000 64%, transparent 79%);
}
/* Independent narrow garnish, above the cups, aligned with their base.
   Specificity keeps it independent of the general mobile burst sizing. */
.campaign-art .campaign-burst--front {
  inset: auto 9% .2%;
  width: 82%;
  height: 12%;
  z-index: 4;
  object-fit: contain;
  filter: drop-shadow(0 2px 2px #6d29054d);
  animation: campaign-noodle-sway 6s ease-in-out infinite alternate;
}
@keyframes campaign-noodle-sway {
  from { transform: translate(-.8%, 0) rotate(-.4deg); }
  to { transform: translate(.8%, -3%) rotate(.4deg); }
}
.campaign-burst--break {
  inset: -5% -5% -3%;
  width: 110%;
  height: 108%;
  animation-duration: 6s;
  /* The product artwork already includes a clear splash. Keep this moving
     arc secondary so it frames, rather than competes with, the three cans. */
  opacity: .72;
}
.campaign-banner[data-theme="break"] .campaign-glow::after {
  opacity: .48;
}
.campaign-floor {
  position: absolute;
  left: 8%; right: 9%; bottom: 4%; height: 15%;
  background: radial-gradient(ellipse at center, #0005, transparent 68%);
  filter: blur(12px);
  animation: campaign-shadow 6s ease-in-out infinite;
}
.campaign-pack {
  position: absolute;
  inset: 1% 0 1%;
  width: 100%;
  height: 98%;
  z-index: 3;
  object-fit: contain;
  filter: drop-shadow(0 9px 14px #0003);
  animation: campaign-float 6s ease-in-out infinite;
  will-change: transform;
}
.campaign-ingredient {
  position: absolute;
  z-index: 4;
  left: var(--piece-x);
  top: var(--piece-y);
  width: var(--piece-size);
  aspect-ratio: 1;
  background-image: var(--piece-image);
  background-size: 400% 200%;
  background-position: var(--piece-bg-x) var(--piece-bg-y);
  background-repeat: no-repeat;
  clip-path: inset(3%);
  filter: drop-shadow(2px 5px 3px #0003);
  animation: campaign-ingredient-drift var(--piece-duration) var(--piece-delay) ease-in-out infinite;
  will-change: transform;
}
.campaign-ingredient--ice {
  background-size: 200% 200%;
  clip-path: none;
  filter: drop-shadow(2px 6px 4px #072c2755);
}
.campaign-condensation {
  position: absolute;
  z-index: 5;
  left: 50%;
  top: 1%;
  height: 98%;
  aspect-ratio: 4 / 3;
  translate: -50% 0;
  pointer-events: none;
  animation: campaign-float 6s ease-in-out infinite;
}
.campaign-droplet {
  position: absolute;
  left: var(--drop-x);
  top: var(--drop-y);
  width: clamp(3px, var(--drop-size), 8px);
  aspect-ratio: .62;
  border-radius: 51% 51% 58% 58%;
  background:
    radial-gradient(ellipse at 32% 18%, #fff 0%, #ffffffda 10%, transparent 37%),
    radial-gradient(ellipse at 55% 74%, #dffffa9e, #ffffff32 47%, #162d363b 85%);
  box-shadow: inset 0 -1px 1px #fff8, 0 1px 2px #05272c8c;
  animation: campaign-condensation-fall var(--drop-duration) var(--drop-delay) linear infinite;
  will-change: transform, opacity;
}
.campaign-droplet::before {
  content: "";
  position: absolute;
  width: 32%;
  height: 170%;
  left: 34%;
  bottom: 72%;
  border-radius: 100%;
  background: linear-gradient(transparent, #ffffff52 74%, #ffffffa0);
}
@keyframes campaign-condensation-fall {
  0%, 10% { transform: translateY(0) scale(.65); opacity: 0; }
  20% { opacity: .9; }
  72% { opacity: .95; }
  88%, 100% { transform: translateY(var(--drop-travel)) scale(.88, 1.18); opacity: 0; }
}
@keyframes campaign-ingredient-drift {
  0%, 100% { transform: translate(-8%, 3%) rotate(var(--piece-tilt)); }
  50% { transform: translate(10%, -28%) rotate(calc(var(--piece-tilt) + 24deg)); }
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
[data-motion-paused="true"] .campaign-floor,
[data-motion-paused="true"] .campaign-ingredient,
[data-motion-paused="true"] .campaign-condensation,
[data-motion-paused="true"] .campaign-droplet { animation-play-state: paused; }
@media (min-width: 768px) and (max-width: 1050px) {
  .campaign-banner { min-height: 420px; padding: 20px 26px 56px; grid-template-columns: 42% 58%; }
  .campaign-copy { padding: 12px 0; gap: 16px; }
  .campaign-description { font-size: 13px; }
  .campaign-navigation { right: 16px; bottom: 12px; }
}
@media (max-width: 767px) {
  #hero-section.campaign-hero { padding: 0; }
  .campaign-banner {
    grid-template-columns: 1fr; border-radius: 0; min-height: 0;
    padding: 18px 16px 54px; gap: 4px;
    background: linear-gradient(165deg, var(--campaign-deep) 7%, var(--campaign-mid) 72%, var(--campaign-deep) 125%);
  }
  .campaign-banner[data-theme="break"] {
    background: linear-gradient(165deg, var(--campaign-deep) 0%, #bb480a 34%, var(--campaign-mid) 73%, #ffb62a 100%);
  }
  .campaign-copy { padding: 0 4px; gap: 12px; }
  .campaign-mark { font-size: 25px; }
  .campaign-series { font-size: 9px; }
  .campaign-header-divider { height: 23px; }
  .campaign-eyebrow { font-size: 9px; margin-bottom: 8px; }
  .campaign-title { font-size: clamp(30px, 10vw, 52px); font-size: clamp(20px, 12.2cqi, 52px); }
  .campaign-description { font-size: 13px; line-height: 1.5; margin: 10px 0 12px; min-height: 3em; max-width: 48ch; }
  .campaign-philosophy { font-size: 12px; }
  .campaign-note { display: none; }
  .campaign-cta { min-height: 44px; font-size: 12px; padding: 10px 14px; }
  .campaign-art { margin-left: 0; width: 100%; aspect-ratio: 1.33; }
  .campaign-pack { inset: 0; width: 100%; height: 100%; }
  .campaign-floor { bottom: 3%; }
  .campaign-glow { inset: -48% -35%; }
  .campaign-condensation { top: 0; height: 100%; }
  .campaign-burst { inset: -2% -3%; width: 106%; height: 104%; }
  .campaign-burst--value { inset: -2% -4%; width: 108%; height: 104%; }
  .campaign-navigation { right: 12px; bottom: 9px; gap: 4px; }
  .campaign-pagination { padding: 0 2px; }
  .campaign-dot { width: 27px; }
  .campaign-arrow, .campaign-pause { width: 42px; height: 42px; }
}
@media (max-width: 359px) {
  .campaign-copy { padding-inline: 0; }
  .campaign-description { min-height: 4.5em; }
}
@media (prefers-reduced-motion: reduce) {
  .campaign-pack, .campaign-burst, .campaign-art .campaign-burst--front, .campaign-floor, .campaign-ingredient, .campaign-condensation, .campaign-droplet { animation: none; }
  .campaign-droplet { opacity: .75; }
  .campaign-hero button { transition: none; }
}
</style>
