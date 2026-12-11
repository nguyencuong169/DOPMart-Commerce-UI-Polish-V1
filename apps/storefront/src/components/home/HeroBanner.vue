<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { HERO_SLIDES } from '../../data/homeData';
import { activeHeroTheme } from '../../stores/home';
import { actions } from '../../runtime/storefront';
import { catalog, resetCatalog } from '../../stores/catalog';
import { createHeroAutoplay } from '../../utils/heroAutoplay';
import { heroArtworkSizes as heroSizes, responsiveHeroSrcset, canWarmHero } from '../../utils/heroArtwork';
import snackArtwork from '../../assets/banner/premium-snack.webp';
import noodlesArtwork from '../../assets/banner/premium-noodles-modern-corrected.webp';
import drinksArtwork from '../../assets/banner/premium-drinks-v2.webp';
import ingredientAtlas from '../../assets/banner/premium-ingredient-atlas.webp';
import noodleRibbon from '../../assets/banner/premium-noodle-ribbon.webp';
import iceArc from '../../assets/banner/premium-ice-arc.webp';
import crystalIce from '../../assets/banner/premium-crystal-ice.webp';
import snackCompact from '../../assets/banner/compact/premium-snack-mobile.webp';
import noodleCompact from '../../assets/banner/compact/premium-noodles-modern-corrected-mobile.webp';
import drinksCompact from '../../assets/banner/compact/premium-drinks-v2-mobile.webp';
import ribbonCompact from '../../assets/banner/compact/premium-noodle-ribbon-mobile.webp';
import iceCompact from '../../assets/banner/compact/premium-ice-arc-mobile.webp';

defineProps<{ loading?: boolean }>();

const hero=ref<HTMLElement|null>(null);
const inView=ref(true), pageVisible=ref(true);
const index = ref(0);
const paused = ref(false);
const motionPaused=computed(()=>paused.value||!inView.value||!pageVisible.value);
const slide = computed(() => HERO_SLIDES[index.value]!);
watch(() => slide.value.id, theme => { activeHeroTheme.value = theme; }, { immediate: true, flush: 'sync' });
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
const compactArtwork=new Map([[snackArtwork,snackCompact],[noodlesArtwork,noodleCompact],[drinksArtwork,drinksCompact],[noodleRibbon,ribbonCompact],[iceArc,iceCompact]]);
function heroSrcset(source:string){return responsiveHeroSrcset(source,compactArtwork.get(source));}

const { start: startTimer, stop: stopTimer } = createHeroAutoplay(
  () => !motionPaused.value,
  () => { index.value = (index.value + 1) % HERO_SLIDES.length; },
);
let reduceMotion: MediaQueryList | undefined;
let observer:IntersectionObserver|undefined;
let prefetchTimer:ReturnType<typeof setTimeout>|undefined;
let idleHandle:number|undefined;
const warmed=new Set<string>(),warming=new Set<string>();
const preloadImages=new Set<HTMLImageElement>();
function cancelPrefetch(){clearTimeout(prefetchTimer);if(idleHandle!==undefined)window.cancelIdleCallback?.(idleHandle);idleHandle=undefined;}
function activeArtworkReady(){const image=hero.value?.querySelector<HTMLImageElement>('.campaign-pack');return !!image?.complete&&image.naturalWidth>0;}
function warmNext(){
  cancelPrefetch();
  if(motionPaused.value||!activeArtworkReady())return;
  const connection=(navigator as Navigator&{connection?:{saveData?:boolean;effectiveType?:string}}).connection;
  if(!canWarmHero(connection))return;
  const next=HERO_SLIDES[(index.value+1)%HERO_SLIDES.length];
  if(!next)return;
  const prefetch=()=>{
    idleHandle=undefined;
    if(motionPaused.value||!activeArtworkReady())return;
    const upcoming=visuals[next.id];
    for(const src of [upcoming.artwork,upcoming.burst,next.id==='break'?crystalIce:ingredientAtlas]){
      if(!src||warmed.has(src)||warming.has(src))continue;
      warming.add(src);
      const image=new Image();image.decoding='async';image.fetchPriority='low';preloadImages.add(image);
      image.onload=()=>{warmed.add(src);warming.delete(src);preloadImages.delete(image);};
      image.onerror=()=>{warming.delete(src);preloadImages.delete(image);};
      const srcset=heroSrcset(src);if(srcset){image.sizes=heroSizes;image.srcset=srcset;}
      image.src=src;
    }
  };
  // Give LCP, catalog content and first interaction priority. Idle work is
  // cancellable when the slide changes, the page hides or scrolling leaves hero.
  prefetchTimer=setTimeout(()=>{
    if(typeof window.requestIdleCallback==='function')idleHandle=window.requestIdleCallback(prefetch,{timeout:1000});
    else prefetch();
  },1000);
}
function visibilityChanged(){pageVisible.value=!document.hidden;startTimer();if(motionPaused.value)cancelPrefetch();else warmNext();}


function select(i: number) {
  cancelPrefetch();
  index.value = (i + HERO_SLIDES.length) % HERO_SLIDES.length;
  startTimer();
}
// Pointer hover/click must not indefinitely suspend the carousel.
function onKeyboardFocus(event: FocusEvent) {
  const target = event.target as HTMLElement | null;
  if (target?.matches(':focus-visible') && !target.closest('.campaign-navigation')) {
    paused.value = true;
    stopTimer();
    cancelPrefetch();
  }
}
function togglePause() {
  paused.value = !paused.value;
  startTimer();
  if(paused.value)cancelPrefetch();else warmNext();
}
function motionPreferenceChanged(event: MediaQueryListEvent) {
  if (event.matches) paused.value = true;
  startTimer();
  if(motionPaused.value)cancelPrefetch();else warmNext();
}
function primary() {
  resetCatalog();
  if (slide.value.id === 'value') catalog.category = 'noodles';
  if (slide.value.id === 'break') catalog.category = 'drinks';
  actions.openCatalogCategory(slide.value.id === 'value' ? 'noodles' : slide.value.id === 'break' ? 'drinks' : 'all');
}

onMounted(() => {
  reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  paused.value = reduceMotion.matches;
  reduceMotion.addEventListener('change', motionPreferenceChanged);
  pageVisible.value=!document.hidden;
  document.addEventListener('visibilitychange', visibilityChanged);
  if(hero.value&&typeof IntersectionObserver!=='undefined'){
    observer=new IntersectionObserver(([entry])=>{
      if(!entry)return;
      const visible=entry.isIntersecting;
      if(inView.value===visible)return;
      inView.value=visible;startTimer();
      if(!visible)cancelPrefetch();else warmNext();
    },{threshold:0});
    observer.observe(hero.value);
  }
  startTimer();
  if(hero.value?.querySelector<HTMLImageElement>('.campaign-pack')?.complete)warmNext();
});
onUnmounted(() => {
  stopTimer();
  activeHeroTheme.value = 'brand';
  reduceMotion?.removeEventListener('change', motionPreferenceChanged);
  document.removeEventListener('visibilitychange', visibilityChanged);
  observer?.disconnect();cancelPrefetch();
  for(const img of preloadImages){img.onload=null;img.onerror=null;}
  preloadImages.clear();
});
</script>

<template>
  <section
    id="hero-section" ref="hero"
    class="campaign-hero"
    :data-theme="slide.id"
    :data-motion-paused="motionPaused"
    aria-label="Khám phá DOP Mart"
    aria-roledescription="carousel"
    @focusin="onKeyboardFocus"
  >
    <div class="campaign-shell">
      <div v-if="loading" class="skeleton-row skeleton-hero" aria-hidden="true"></div>
      <template v-else>
        <div class="campaign-banner" :data-theme="slide.id" role="group" aria-roledescription="slide" :aria-label="(index + 1) + ' / ' + HERO_SLIDES.length">
          <div class="campaign-copy" :key="slide.id" :aria-live="paused ? 'polite' : 'off'">
            <p class="campaign-eyebrow">{{ slide.eyebrow }}</p>
            <h1 class="campaign-title" :aria-label="slide.id === 'brand' ? 'Small Money – Big Happy' : undefined">
              <span>{{ slide.title }}</span>
              <span class="campaign-accent">{{ slide.accent }}</span>
            </h1>
            <p class="campaign-description">{{ slide.description }}</p>
          </div>

          <div class="campaign-action-wrap">
            <button class="campaign-cta" type="button" @click="primary">
              <span>{{ slide.cta }}</span>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M5 12h13m-6-6 6 6-6 6" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
          </div>

          <div class="campaign-art" :key="slide.id + '-art'" aria-hidden="true">
            <div class="campaign-glow"></div>
            <img v-if="visual.burst" class="campaign-burst campaign-burst--back" :class="'campaign-burst--' + slide.id" :src="visual.burst" :srcset="heroSrcset(visual.burst)" :sizes="heroSizes" alt="" decoding="async" />
            <div class="campaign-floor"></div>
            <img class="campaign-pack" :src="visual.artwork" :srcset="heroSrcset(visual.artwork)" :sizes="heroSizes" alt="" decoding="async" width="1448" height="1086" :fetchpriority="index === 0 ? 'high' : 'auto'" @load="warmNext" />
            <!-- The lower noodle ribbon passes in front of the cups, while the
                 matching upper portion remains behind. Both move in phase. -->
            <img v-if="slide.id === 'value'" class="campaign-burst campaign-burst--front campaign-burst--value" :src="noodleRibbon" :srcset="heroSrcset(noodleRibbon)" :sizes="heroSizes" alt="" decoding="async" />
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
            <div class="campaign-pagination">
              <button type="button" class="campaign-arrow" aria-label="Slide trước" @click="select(index - 1)">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="m14 6-6 6 6 6" stroke-linecap="round" stroke-linejoin="round"/></svg>
              </button>
              <div class="campaign-dots">
                <button v-for="(item, i) in HERO_SLIDES" :key="item.id" type="button" class="campaign-dot campaign-tab" :class="{ 'is-active': i === index }" :aria-label="'Slide ' + (i + 1) + ': ' + item.label" :aria-pressed="i === index" @click="select(i)">
                  <span></span>
                </button>
              </div>
              <button type="button" class="campaign-arrow" aria-label="Slide sau" @click="select(index + 1)">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="m10 6 6 6-6 6" stroke-linecap="round" stroke-linejoin="round"/></svg>
              </button>
              <span class="campaign-nav-sep" aria-hidden="true"></span>
              <button type="button" class="campaign-pause" :aria-label="paused ? 'Phát tự động' : 'Tạm dừng tự động'" @click="togglePause">
                <svg v-if="paused" width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m8 5 12 7-12 7Z"/></svg>
                <svg v-else width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>
              </button>
            </div>
          </div>
        </div>
      </template>
    </div>
  </section>
</template>

<style scoped>
#hero-section.campaign-hero {
  --campaign-deep: color-mix(in srgb, var(--error) 64%, var(--gray-700));
  --campaign-mid: var(--error);
  --campaign-light: color-mix(in srgb, var(--accent) 78%, var(--error));
  --campaign-accent: var(--accent);
  --campaign-copy: var(--commerce-paper);
  --campaign-muted: color-mix(in srgb, var(--commerce-paper) 94%, var(--accent-soft));
  background: none;
  min-height: 0;
  padding: 0;
  border: 0;
  position: relative;
}
#hero-section.campaign-hero[data-theme="value"] {
  --campaign-deep: color-mix(in srgb, var(--error) 68%, var(--gray-700));
  --campaign-mid: color-mix(in srgb, var(--error) 84%, var(--accent));
  --campaign-light: var(--accent);
  --campaign-accent: var(--accent);
  --campaign-muted: color-mix(in srgb, var(--commerce-paper) 95%, var(--accent-soft));
}
#hero-section.campaign-hero[data-theme="break"] {
  --campaign-deep: color-mix(in srgb, var(--error) 72%, var(--gray-700));
  --campaign-mid: color-mix(in srgb, var(--error) 46%, var(--accent));
  --campaign-light: color-mix(in srgb, var(--accent) 88%, var(--commerce-paper));
  --campaign-accent: var(--accent);
  --campaign-muted: var(--commerce-paper);
}
#hero-section.campaign-hero::after { content: none; }
.campaign-shell { width: 100%; }

.campaign-banner {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 42%) minmax(0, 58%);
  grid-template-rows: 1fr auto 1fr;
  grid-template-areas:
    "copy art"
    "action art"
    ". art";
  align-items: center;
  min-height: clamp(460px, 38vw, 620px);
  padding: 24px max(var(--commerce-page-gutter, clamp(16px, 3vw, 48px)), calc((100% - var(--container-max-width, 1440px)) / 2 + var(--commerce-page-gutter, clamp(16px, 3vw, 48px)))) 54px;
  box-sizing: border-box;
  width: 100%;
  overflow: hidden;
  isolation: isolate;
  color: var(--campaign-copy);
  background-color: var(--campaign-deep);
  background: linear-gradient(122deg, var(--campaign-deep) 0%, var(--campaign-mid) 58%, color-mix(in srgb, var(--campaign-mid) 76%, var(--accent)) 100%) !important;
}
.campaign-banner[data-theme="break"] {
  background: linear-gradient(122deg, var(--campaign-deep) 0%, color-mix(in srgb, var(--error) 64%, var(--accent)) 36%, var(--campaign-mid) 68%, var(--accent) 100%) !important;
}

.campaign-copy {
  grid-area: copy;
  align-self: end;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  position: relative;
  z-index: 4;
}

.campaign-eyebrow {
  margin: 0;
  font-family: var(--font-heading);
  font-size: 11.5px;
  font-weight: 800;
  letter-spacing: 0.14em;
  line-height: 1.3;
  text-transform: uppercase;
  color: var(--campaign-accent);
}

.campaign-title {
  margin: 0;
  font-family: var(--font-heading);
  font-size: clamp(36px, 4.1vw, 60px);
  line-height: 1.05;
  font-weight: 900;
  font-style: normal;
  letter-spacing: -0.03em;
  color: var(--commerce-paper);
  text-shadow: 0 4px 24px color-mix(in srgb, var(--gray-700) 24%, transparent);
}
.campaign-title span { display: block; }
.campaign-accent {
  color: var(--campaign-accent);
  margin-top: 4px;
}

.campaign-description {
  margin: 4px 0 0;
  max-width: 40ch;
  font-family: var(--font-body);
  font-size: clamp(14.5px, 1.12vw, 16.5px);
  line-height: 1.58;
  font-weight: 500;
  color: var(--campaign-muted);
  text-wrap: pretty;
}

.campaign-action-wrap {
  grid-area: action;
  align-self: start;
  margin-top: 22px;
  position: relative;
  z-index: 5;
  display: flex;
  align-items: center;
}

.campaign-cta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 48px;
  padding: 0 24px;
  border: 0;
  border-radius: 9999px;
  background: var(--commerce-paper);
  color: var(--error);
  font-family: var(--font-heading);
  font-size: 14.5px;
  font-weight: 800;
  letter-spacing: -0.01em;
  white-space: nowrap;
  box-shadow: 0 10px 26px color-mix(in srgb, var(--gray-700) 24%, transparent);
  cursor: pointer;
  transition: background-color 180ms var(--ease-out), color 180ms var(--ease-out), transform 180ms var(--ease-out);
}
.campaign-cta svg { flex: none; }
.campaign-cta:hover {
  background: var(--accent);
  color: var(--gray-700);
  transform: translateY(-2px);
}
.campaign-cta:active { transform: translateY(0); }

.campaign-art {
  grid-area: art;
  position: relative;
  min-width: 0;
  width: 100%;
  aspect-ratio: 1.36;
  isolation: isolate;
  pointer-events: none;
  overflow: visible;
  margin-left: -2%;
}
.campaign-glow {
  position: absolute;
  inset: -65% -56%;
  z-index: 0;
  pointer-events: none;
}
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
.campaign-burst--front {
  z-index: 4;
  mask-image: linear-gradient(to bottom, transparent 0%, transparent 70%, var(--commerce-ink) 75%, var(--commerce-ink) 100%);
  -webkit-mask-image: linear-gradient(to bottom, transparent 0%, transparent 70%, var(--commerce-ink) 75%, var(--commerce-ink) 100%);
}
.campaign-burst--break {
  inset: -5% -5% -3%;
  width: 110%;
  height: 108%;
  animation-duration: 6s;
  opacity: 0.78;
}
.campaign-floor {
  position: absolute;
  left: 8%; right: 9%; bottom: 4%; height: 15%;
  background: radial-gradient(ellipse at center, color-mix(in srgb, var(--gray-700) 36%, transparent), transparent 68%);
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
  filter: drop-shadow(0 12px 20px color-mix(in srgb, var(--gray-700) 28%, transparent));
  animation: campaign-float 6s ease-in-out infinite;
  will-change: transform;
}
.campaign-banner[data-theme="value"] .campaign-pack {
  inset: 2% 4% auto;
  width: 92%;
  height: 88%;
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
  filter: drop-shadow(2px 5px 4px color-mix(in srgb, var(--gray-700) 24%, transparent));
  animation: campaign-ingredient-drift var(--piece-duration) var(--piece-delay) ease-in-out infinite;
  will-change: transform;
}
.campaign-ingredient--ice {
  background-size: 200% 200%;
  clip-path: none;
  filter: drop-shadow(2px 6px 5px color-mix(in srgb, var(--pantry-green) 36%, transparent));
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
  aspect-ratio: 0.62;
  border-radius: 51% 51% 58% 58%;
  background:
    radial-gradient(ellipse at 32% 18%, var(--commerce-paper) 0%, color-mix(in srgb, var(--commerce-paper) 84%, transparent) 12%, transparent 38%),
    radial-gradient(ellipse at 55% 74%, color-mix(in srgb, var(--commerce-paper) 64%, transparent), color-mix(in srgb, var(--commerce-paper) 20%, transparent) 48%, color-mix(in srgb, var(--gray-700) 22%, transparent) 85%);
  box-shadow: inset 0 -1px 1px color-mix(in srgb, var(--commerce-paper) 55%, transparent), 0 1px 2px color-mix(in srgb, var(--gray-700) 40%, transparent);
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
  background: linear-gradient(transparent, color-mix(in srgb, var(--commerce-paper) 34%, transparent) 74%, color-mix(in srgb, var(--commerce-paper) 65%, transparent));
}
@keyframes campaign-condensation-fall {
  0%, 10% { transform: translateY(0) scale(0.65); opacity: 0; }
  20% { opacity: 0.9; }
  72% { opacity: 0.95; }
  88%, 100% { transform: translateY(var(--drop-travel)) scale(0.88, 1.18); opacity: 0; }
}
@keyframes campaign-ingredient-drift {
  0%, 100% { transform: translate(-8%, 3%) rotate(var(--piece-tilt)); }
  50% { transform: translate(10%, -28%) rotate(calc(var(--piece-tilt) + 24deg)); }
}

/* Balanced bottom-right carousel controller on desktop, compact only on mobile */
.campaign-navigation {
  position: absolute;
  right: max(var(--commerce-page-gutter, clamp(16px, 2.4vw, 40px)), calc((100% - var(--container-max-width, 100%)) / 2 + var(--commerce-page-gutter, clamp(16px, 2.4vw, 40px))));
  bottom: 48px;
  z-index: 6;
  display: flex;
  align-items: center;
  color: var(--commerce-paper);
}
.campaign-pagination {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 46px;
  padding: 5px 10px;
  border-radius: 9999px;
  background: color-mix(in srgb, var(--gray-700) 44%, transparent);
  border: 1px solid color-mix(in srgb, var(--commerce-paper) 26%, transparent);
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
}
.campaign-dots {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0 6px;
}
.campaign-nav-sep {
  width: 1px;
  height: 20px;
  margin: 0 6px;
  background: color-mix(in srgb, var(--commerce-paper) 28%, transparent);
}
.campaign-navigation button {
  position: relative;
  display: grid;
  place-items: center;
  background: transparent;
  border: 0;
  color: var(--commerce-paper);
  cursor: pointer;
  border-radius: 9999px;
  padding: 0;
  transition: background-color 160ms var(--ease-out), opacity 160ms var(--ease-out);
}
.campaign-arrow,
.campaign-pause {
  width: 36px;
  height: 36px;
}
.campaign-arrow svg {
  width: 18px;
  height: 18px;
}
.campaign-pause svg {
  width: 14px;
  height: 14px;
}
.campaign-dot {
  width: auto;
  height: 36px;
  padding: 0 5px;
}
.campaign-dot span {
  display: block;
  width: 8px;
  height: 8px;
  background: color-mix(in srgb, var(--commerce-paper) 45%, transparent);
  border-radius: 9999px;
  transition: width 220ms var(--ease-out), background-color 180ms var(--ease-out);
}
.campaign-dot.is-active span {
  width: 26px;
  background: var(--commerce-paper);
}
.campaign-navigation button:hover {
  background: color-mix(in srgb, var(--commerce-paper) 20%, transparent);
}
.campaign-hero button:focus-visible {
  outline: 2px solid var(--commerce-paper);
  outline-offset: 2px;
}

@keyframes campaign-float {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-1.6%); }
}
@keyframes campaign-shadow {
  0%, 100% { opacity: 0.95; transform: scale(1, 0.75); }
  50% { opacity: 0.65; transform: scale(1.12, 0.7); }
}
@keyframes campaign-burst-drift {
  0% { transform: translate3d(-0.7%, 1%, 0) rotate(-1.7deg) scale(1.02); }
  100% { transform: translate3d(1.1%, -1%, 0) rotate(1.7deg) scale(1.045); }
}
[data-motion-paused="true"] .campaign-pack,
[data-motion-paused="true"] .campaign-burst,
[data-motion-paused="true"] .campaign-floor,
[data-motion-paused="true"] .campaign-ingredient,
[data-motion-paused="true"] .campaign-condensation,
[data-motion-paused="true"] .campaign-droplet {
  animation-play-state: paused;
  will-change: auto;
}

@media (min-width: 768px) and (max-width: 1050px) {
  .campaign-banner {
    min-height: 430px;
    padding: 20px var(--commerce-page-gutter, 24px) 52px;
    grid-template-columns: 44% 56%;
  }
  .campaign-title { font-size: clamp(30px, 4.2vw, 44px); }
  .campaign-description { font-size: 13.5px; }
  .campaign-navigation { right: var(--commerce-page-gutter, 24px); bottom: 36px; }
}

/* Mobile Poster Hero: Artwork Commands Center Spotlight + Compact Bottom-Right Controls */
@media (max-width: 767px) {
  #hero-section.campaign-hero { padding: 0; }
  .campaign-banner {
    grid-template-columns: 1fr;
    grid-template-rows: auto 1fr auto;
    grid-template-areas:
      "copy"
      "art"
      "action";
    align-items: center;
    border-radius: 0;
    min-height: clamp(540px, calc(100dvh - 50px - var(--commerce-nav-measured, 64px)), 700px);
    padding: 14px var(--commerce-page-gutter, 16px) 16px;
    gap: 8px;
    background: linear-gradient(168deg, var(--campaign-deep) 0%, var(--campaign-mid) 56%, color-mix(in srgb, var(--campaign-mid) 72%, var(--accent)) 100%) !important;
  }
  .campaign-banner[data-theme="break"] {
    background: linear-gradient(168deg, var(--campaign-deep) 0%, color-mix(in srgb, var(--error) 62%, var(--accent)) 32%, var(--campaign-mid) 64%, var(--accent) 100%) !important;
  }

  .campaign-copy {
    align-self: start;
    align-items: center;
    text-align: center;
    gap: 6px;
    padding: 2px 4px 0;
  }
  .campaign-eyebrow {
    font-size: 10.5px;
    letter-spacing: 0.13em;
  }
  .campaign-title {
    font-size: clamp(30px, 8.6vw, 38px);
    line-height: 1.06;
    letter-spacing: -0.03em;
  }
  .campaign-accent { margin-top: 2px; }
  .campaign-description {
    margin: 2px auto 0;
    font-size: 13px;
    line-height: 1.48;
    max-width: 34ch;
    text-align: center;
    text-wrap: balance;
  }

  /* Artwork Spotlight Stage */
  .campaign-art {
    align-self: center;
    justify-self: center;
    margin-left: 0;
    width: min(108%, 400px);
    max-height: 320px;
    aspect-ratio: 1.24;
    margin-block: 2px;
  }
  .campaign-pack { inset: 0; width: 100%; height: 100%; }
  .campaign-banner[data-theme="value"] .campaign-pack {
    inset: 2% 2% auto;
    width: 96%;
    height: 94%;
  }
  .campaign-floor { bottom: 2%; }
  .campaign-glow { inset: -42% -34%; }
  .campaign-condensation { top: 0; height: 100%; }
  .campaign-burst { inset: -3% -4%; width: 108%; height: 106%; }
  .campaign-burst--value { inset: -2% -5%; width: 110%; height: 106%; }

  /* Bottom Action Row: CTA on left, Compact Nav anchored bottom-right */
  .campaign-action-wrap {
    margin-top: 0;
    align-self: end;
    justify-content: flex-start;
    padding-right: 138px;
  }
  .campaign-cta {
    min-height: 44px;
    padding: 0 18px;
    gap: 8px;
    font-size: 13.5px;
  }

  .campaign-navigation {
    right: var(--commerce-page-gutter, 16px);
    bottom: 24px;
  }
  .campaign-pagination {
    gap: 2px;
    height: 28px;
    padding: 2px 4px;
  }
  .campaign-dots {
    gap: 2px;
    padding: 0 2px;
  }
  .campaign-nav-sep {
    height: 12px;
    margin: 0 2px;
  }
  .campaign-arrow,
  .campaign-pause {
    width: 22px;
    height: 22px;
  }
  .campaign-arrow svg {
    width: 14px;
    height: 14px;
  }
  .campaign-pause svg {
    width: 11px;
    height: 11px;
  }
  .campaign-dot {
    height: 22px;
    padding: 0 2.5px;
  }
  .campaign-dot span {
    width: 5px;
    height: 5px;
  }
  .campaign-dot.is-active span {
    width: 14px;
  }
}

@media (max-width: 360px) {
  .campaign-title { font-size: 28px; }
  .campaign-description { font-size: 12.5px; }
  .campaign-cta { padding: 0 14px; font-size: 12.5px; }
}

@media (prefers-reduced-motion: reduce) {
  .campaign-pack, .campaign-burst, .campaign-floor, .campaign-ingredient, .campaign-condensation, .campaign-droplet { animation: none; }
  .campaign-droplet { opacity: 0.75; }
  .campaign-hero button { transition: none; }
}
</style>
