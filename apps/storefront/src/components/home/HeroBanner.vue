<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { HERO_SLIDES } from '../../data/homeData';
import { actions } from '../../runtime/storefront';
import { catalog, resetCatalog } from '../../stores/catalog';
import bluePack from '../../assets/banner/DOP_Blue.webp';
import redPack from '../../assets/banner/Banner_Red.webp';
import orangePack from '../../assets/banner/DOP_Orange.webp';
import cola from '../../assets/products/cola.webp';
import haohao from '../../assets/products/noodle.webp';
import modern from '../../assets/products/modern.webp';
import redbull from '../../assets/products/redbull.webp';
import sprite from '../../assets/banner/hero-sprite.svg';
import noodles from '../../assets/banner/hero-noodles.svg';
import chipBurst from '../../assets/banner/hero-chip-burst.webp';
import iceBurst from '../../assets/banner/hero-ice-burst.webp';

defineProps<{ loading?: boolean }>();

const index = ref(0);
const paused = ref(false);
const hovering = ref(false);
const focused = ref(false);
const slide = computed(() => HERO_SLIDES[index.value]!);
const visuals = {
  brand: [redPack, bluePack, orangePack],
  value: [haohao, modern],
  break: [redbull, cola, sprite],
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
            
            <img v-if="slide.id === 'brand'" class="campaign-burst campaign-burst--chips" :src="chipBurst" alt="" decoding="async" />
            <img v-if="slide.id === 'value'" class="campaign-burst campaign-burst--noodles" :src="noodles" alt="" />
            <img v-if="slide.id === 'break'" class="campaign-burst campaign-burst--ice" :src="iceBurst" alt="" decoding="async" />
            <div class="campaign-pack-stage">
              <img v-for="(image, i) in visuals[slide.id]" :key="image" :src="image" :class="['campaign-pack', 'campaign-pack--' + i]" alt="" decoding="async" :fetchpriority="index === 0 ? 'high' : 'auto'" />
            </div>
            
          </div>
        </div>
        <div class="campaign-navigation">
          <div class="campaign-tabs" role="group" aria-label="Chọn thông điệp">
            <button v-for="(item, i) in HERO_SLIDES" :key="item.id" type="button" class="campaign-tab" :class="{ 'is-active': i === index }" :aria-label="'Slide ' + (i + 1) + ': ' + item.label" :aria-pressed="i === index" @click="select(i)">
              <span class="campaign-dot" aria-hidden="true"></span>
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
  --campaign-deep: #06266b;
  --campaign-mid: #114bbf;
  --campaign-light: #459dff;
  --campaign-accent: #ffdf6a;
  --campaign-copy: #fff;
  --campaign-muted: #e6efff;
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
  grid-template-columns: minmax(0, 42%) minmax(0, 58%);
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
    max(28px, calc((100vw - 1160px) / 2));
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
  font-size: clamp(35px, 4.65vw, 77px);
  line-height: .99;
  font-weight: 900;
  letter-spacing: -.065em;
  color: #fff;
  margin: 0;
  text-shadow: 0 3px 28px #0002;
}
.campaign-title span { display: block; }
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
  border-radius: 10px;
  background: #bd242c;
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
}
.campaign-glow {
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse at 50% 50%, #fff6 0, transparent 54%);
  opacity: .7;
}
.campaign-art-text {
  position: absolute;
  inset: 7% 3% auto;
  z-index: 0;
  font-family: 'Be Vietnam Pro', 'Inter', sans-serif;
  font-size: clamp(50px, 8.3vw, 145px);
  white-space: nowrap;
  text-align: center;
  color: transparent;
  -webkit-text-stroke: 1.5px #ffffff46;
  font-weight: 900;
  letter-spacing: -.08em;
  transform: rotate(-9deg);
}
.campaign-burst {
  position: absolute;
  width: 103%;
  height: 100%;
  inset: 0 -1% 0 -2%;
  object-fit: contain;
  pointer-events: none;
  animation: campaign-burst-in .8s ease-out both;
  filter: drop-shadow(0 12px 10px #001c3840);
}
.campaign-burst--chips { z-index: 1; }
.campaign-burst--ice {
  z-index: 2; width: 78%; left: 26%; height: auto; top: 10%; aspect-ratio: 1.5;
  object-fit: fill;
  mask-image: linear-gradient(to bottom, #000 0%, #000 75%, transparent 100%);
}
[data-theme="value"] .campaign-burst--chips { transform: scale(1.13) rotate(-11deg); }
[data-theme="break"] .campaign-burst--chips { width: 65%; left: 0; top: 0; transform: rotate(-15deg); }
.campaign-pack-stage { position: absolute; inset: 11% 7% 9% 3%; z-index: 3; }
.campaign-pack {
  position: absolute;
  height: 87%;
  width: 39%;
  object-fit: contain;
  filter: drop-shadow(8px 22px 20px #00162a55);
  animation: campaign-arrive .65s cubic-bezier(.2,.7,.25,1) both;
}
.campaign-pack--0 { left: 3%; top: 11%; transform: rotate(-22deg); }
.campaign-pack--1 { left: 32%; top: 0%; height: 101%; width: 42%; z-index: 2; transform: rotate(4deg); animation-delay: .08s; }
.campaign-pack--2 { right: 0; top: 13%; transform: rotate(19deg); animation-delay: .14s; }
[data-theme="value"] .campaign-pack--0 { left: 10%; top: 2%; height: 98%; width: 48%; transform: rotate(-18deg); }
[data-theme="value"] .campaign-pack--1 { left: 48%; top: 12%; height: 83%; width: 43%; transform: rotate(15deg); }
[data-theme="break"] .campaign-pack--0 { left: 1%; width: 36%; height: 79%; top: 18%; }
[data-theme="break"] .campaign-pack--1 { left: 24%; width: 34%; height: 87%; top: 11%; transform: rotate(-5deg); }
[data-theme="break"] .campaign-pack--2 { right: 5%; top: -4%; height: 111%; width: 43%; z-index: 4; transform: rotate(14deg); }
.campaign-art-footer { display: flex; justify-content: space-between; gap: 10px; position: absolute; bottom: 4%; left: 4%; right: 6%; color: #ffffffcc; font-size: 9px; font-weight: 800; letter-spacing: .12em; z-index: 5; }
.campaign-navigation {
  display: flex; align-items: center; justify-content: space-between; gap: 14px;
  max-width: 1232px; margin: auto; padding: 12px 28px;
}
.campaign-tabs { display: flex; align-items: stretch; gap: 8px; flex: 1; min-width: 0; }
.campaign-tab { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 8px 14px; border: 1px solid transparent; border-radius: 9px; font-size: 12px; font-weight: 700; color: #655b52; cursor: pointer; background: transparent; white-space: nowrap; transition: background .2s, color .2s; }
.campaign-tab-index { font-size: 10px; font-variant-numeric: tabular-nums; }
.campaign-tab.is-active { background: #fff; color: #a9272d; border-color: #e4d9d0; }
.campaign-tab:not(.is-active):hover { background: #eee9e0; }
.campaign-controls { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
.campaign-controls button { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 50%; border: 1px solid #ddd3c7; color: #28211c; background: transparent; cursor: pointer; transition: background .2s; }
.campaign-controls button:hover { background: #fff; }
.campaign-hero button:focus-visible { outline: 2px solid #174fb6; outline-offset: 3px; }
.campaign-hero .campaign-cta:focus-visible { outline-color: #fff; }
@keyframes campaign-arrive { from { opacity: .4; translate: 0 20px; } to { opacity: 1; translate: 0 0; } }
@keyframes campaign-burst-in { from { opacity: .2; scale: .88; } to { opacity: 1; scale: 1; } }
@media (min-width: 768px) and (max-width: 1050px) {
  .campaign-banner { min-height: 420px; grid-template-columns: 44% 56%; }
  .campaign-title { font-size: clamp(35px, 5vw, 53px); }
  .campaign-copy { padding: 28px 10px 28px 34px; gap: 17px; }
  .campaign-description { font-size: 13px; }
  .campaign-tab { padding-inline: 10px; font-size: 11px; }
}
@media (max-width: 767px) {
  #hero-section.campaign-hero { padding: 0; }
  .campaign-banner {
    grid-template-columns: 1fr;
    border-radius: 0; min-height: 0;
    background:
      radial-gradient(ellipse at 54% 78%, var(--campaign-light), transparent 42%),
      linear-gradient(165deg, var(--campaign-deep) 7%, var(--campaign-mid) 72%, var(--campaign-deep) 125%);
  }
  .campaign-banner::before { mask-image: linear-gradient(180deg, transparent 27%, #000 70%); background: repeating-conic-gradient(from 13deg at 50% 78%, #ffffff10 0deg 1deg, transparent 2deg 13deg); }
  .campaign-copy { padding: 21px 22px 10px; gap: 19px; }
  .campaign-mark { font-size: 25px; }
  .campaign-series { font-size: 9px; }
  .campaign-header-divider { height: 23px; }
  .campaign-eyebrow { font-size: 9px; margin-bottom: 8px; }
  .campaign-title { font-size: clamp(37px, 10vw, 54px); }
  .campaign-description { font-size: 13px; line-height: 1.5; margin: 10px 0 15px; min-height: 3em; max-width: 48ch; }
  .campaign-note { display: none; }
  .campaign-cta { min-height: 44px; font-size: 12px; padding: 10px 14px; }
  .campaign-art { min-height: 0; height: auto; aspect-ratio: 1.38; }
  .campaign-art-text { font-size: clamp(40px, 13vw, 70px); inset: 7% 3% auto; }
  .campaign-pack-stage { inset: 13% 9% 7% 6%; }
  .campaign-art-footer { font-size: 8px; bottom: 4%; }
  .campaign-burst--chips { height: 108%; width: 103%; top: -4%; }
  .campaign-navigation { gap: 6px; padding: 8px 14px; }
  .campaign-tabs { gap: 4px; }
  .campaign-tab { justify-content: center; flex: 1; gap: 0; padding: 6px; min-width: 36px; min-height: 44px; }
  .campaign-tab-index { font-size: 12px; }
  .campaign-tab-label { display: none; }
  .campaign-controls { gap: 3px; }
  .campaign-controls button { width: 44px; height: 44px; }
}
@media (max-width: 359px) { .campaign-description { min-height: 4.5em; } }
@media (prefers-reduced-motion: reduce) {
  .campaign-pack, .campaign-burst { animation: none; }
  .campaign-hero button { transition: none; }
}

.campaign-shell { position: relative; }
.campaign-banner { grid-template-columns: minmax(0,46%) minmax(0,54%); }
.campaign-copy { padding-left: clamp(22px,5vw,96px); container-type: inline-size; }
.campaign-title { font-size: clamp(24px, 12cqi, 76px); }
.campaign-title span { white-space: nowrap; }
.campaign-navigation { position:absolute; bottom:12px; right:clamp(12px,3vw,48px); z-index:8; margin:0; padding:0; gap:8px; }
.campaign-tabs { flex:none; gap:0; }
.campaign-tab, .campaign-tab.is-active { background:transparent; border:0; min-width:30px; padding:0; justify-content:center; }
.campaign-dot { width:9px; height:9px; border-radius:50%; background:#ffffff66; }
.is-active .campaign-dot { background:white; }
.campaign-controls button { color:white; background:#0002; border-color:#ffffff55; }
.campaign-controls button:hover { background:#0005; }
.campaign-pack-stage::before { content:""; position:absolute; left:10%; right:8%; bottom:0; height:12%; background:radial-gradient(ellipse,#00112699,transparent 70%); filter:blur(8px); animation:shadow-pulse 4s ease-in-out infinite; }
.campaign-pack { animation:float-pack 4s ease-in-out infinite; }
.campaign-burst { animation:float-burst 7s ease-in-out infinite; }
@keyframes float-pack { 0%,100% { translate:0 0; } 50% { translate:0 -12px; } }
@keyframes float-burst { 0%,100% { scale:1; rotate:-2deg; } 50% { scale:1.04; rotate:2deg; } }
@keyframes shadow-pulse { 0%,100% { scale:1; opacity:.85; } 50% { scale:.9; opacity:.55; } }
@media(max-width:767px) { .campaign-banner { grid-template-columns:1fr; padding-bottom:48px; } .campaign-copy { padding:22px 20px 8px; } .campaign-title { font-size:clamp(24px,11cqi,54px); } .campaign-navigation { bottom:5px; right:12px; } }
@media(prefers-reduced-motion:reduce) { .campaign-pack,.campaign-burst,.campaign-pack-stage::before { animation:none; } }

[data-theme="break"] .campaign-burst--ice { width:100%; height:100%; inset:0; object-fit:contain; mask-image:none; }
[data-theme="break"] .campaign-pack--0 { left:5%; top:10%; width:33%; height:84%; transform:rotate(-13deg); }
[data-theme="break"] .campaign-pack--1 { left:32%; top:0; width:36%; height:96%; transform:rotate(3deg); }
[data-theme="break"] .campaign-pack--2 { right:0; top:10%; width:35%; height:84%; transform:rotate(13deg); z-index:1; }
.campaign-burst--noodles { z-index:1; }
.campaign-navigation { flex-direction:row; }
.campaign-controls { display:contents; }
.campaign-controls button:first-child { order:0; }
.campaign-controls button:nth-child(2) { order:1; }
.campaign-tabs { order:2; }
.campaign-controls button:nth-child(3) { order:3; }
.campaign-tab:not(.is-active):hover { background:#ffffff22; }
.campaign-pack-stage { bottom:15%; }
.campaign-title { font-size:clamp(20px,11cqi,76px); }
@media(max-width:767px){ .campaign-title { font-size:clamp(20px,11cqi,54px); } }

/* Campaign art direction: studio lighting, warm stage and dimensional typography. */
#hero-section.campaign-hero[data-theme="brand"] { --campaign-deep:#78090e; --campaign-mid:#c51019; --campaign-light:#ff922e; --campaign-accent:#ffdc49; --campaign-muted:#fff5e8; }
.campaign-banner { background:radial-gradient(ellipse at 74% 85%,var(--campaign-light),transparent 37%),linear-gradient(115deg,var(--campaign-deep) 12%,var(--campaign-mid) 75%,var(--campaign-deep)); }
.campaign-banner::before { background:linear-gradient(165deg,transparent 65%,#ffffff18 76%,transparent 90%); mask-image:none; opacity:1; }
.campaign-title { font-style:italic; letter-spacing:-.055em; text-shadow:0 3px 0 #0004,0 8px 22px #0005; }
.campaign-accent { text-shadow:0 3px 0 #8c3700,0 8px 20px #0004; }
.campaign-cta { border:2px solid #fff; border-radius:999px; background:#e51020; box-shadow:0 6px 0 #760b17,0 14px 24px #0004; }
.campaign-art::after { content:""; position:absolute; inset:75% 0 0; background:linear-gradient(180deg,transparent,#ffffff15 50%,transparent); transform:skewY(-5deg); z-index:0; }
.campaign-glow { background:radial-gradient(ellipse at 52% 72%,#fff8 0,transparent 55%); }
.campaign-pack { filter:drop-shadow(4px 12px 7px #0005) drop-shadow(12px 24px 16px #0004); }
.campaign-pack-stage::before { height:17%; bottom:-3%; background:radial-gradient(ellipse,#23050bcc 0%,#23050b55 38%,transparent 72%); }
.campaign-pack--0 { animation-duration:4.7s; }
.campaign-pack--1 { animation-duration:5.3s; animation-delay:-1.4s; }
.campaign-pack--2 { animation-duration:4.2s; animation-delay:-2.2s; }
.campaign-burst { filter:drop-shadow(0 9px 8px #0004); }
.campaign-navigation { gap:4px; }
.campaign-controls button { background:#0003; border:1px solid #fff9; }
.campaign-tab { min-width:24px; }
@media(max-width:767px){ .campaign-banner { background:radial-gradient(ellipse at 50% 78%,var(--campaign-light),transparent 42%),linear-gradient(160deg,var(--campaign-deep),var(--campaign-mid)); } .campaign-title { font-style:italic; } }
</style>
