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
const entrance = ref('');
let revealFallback: ReturnType<typeof setTimeout> | undefined;
function revealSlide() {
  clearTimeout(revealFallback);
  if (entrance.value === 'slide-waiting') entrance.value = 'slide-enter';
}
watch(index, () => {
  clearTimeout(revealFallback);
  entrance.value = '';
  if (!matchMedia('(max-width: 767px) and (prefers-reduced-motion: no-preference)').matches) return;
  entrance.value = 'slide-waiting';
  // Keep the CTA available even on a slow or failed image request.
  revealFallback = setTimeout(revealSlide, 650);
});
onUnmounted(() => clearTimeout(revealFallback));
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
  { x: 39.4, y: 39, size: .8, fall: 560, duration: 7.8, delay: -3.4 },
  { x: 62.8, y: 44, size: .65, fall: 650, duration: 5.2, delay: -.9 },
  { x: 68.6, y: 24, size: .75, fall: 600, duration: 7.5, delay: -2.2 },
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


let gesture: { pointer: number; x: number; y: number; time: number } | undefined;
function beginSwipe(event: PointerEvent) {
  if (!event.isPrimary || event.button !== 0 || (event.target as Element).closest('button,a,input')) return;
  gesture = { pointer: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
  hero.value?.setPointerCapture(event.pointerId);
}
function endSwipe(event: PointerEvent) {
  if (!gesture || gesture.pointer !== event.pointerId) return;
  const { x, y, time } = gesture;
  gesture = undefined;
  const dx = event.clientX - x;
  const dy = event.clientY - y;
  const threshold = event.timeStamp - time < 250 ? 26 : 52;
  if (Math.abs(dx) >= threshold && Math.abs(dx) > Math.abs(dy) * 1.4) {
    select(index.value + (dx < 0 ? 1 : -1));
  } else if (Math.hypot(dx, dy) < 8 && matchMedia('(max-width: 767px)').matches) {
    const art = hero.value?.querySelector('.campaign-art')?.getBoundingClientRect();
    if (art && x >= art.left && x <= art.right && y >= art.top && y <= art.bottom) togglePause();
  }
}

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
    @pointerdown="beginSwipe"
    @pointerup="endSwipe"
    @lostpointercapture="gesture = undefined"
    @pointercancel="gesture = undefined"
    @dragstart.prevent
  >
    <div class="campaign-shell">
      <div v-if="loading" class="skeleton-row skeleton-hero" aria-hidden="true"></div>
      <template v-else>
        <div class="campaign-banner" :class="entrance" :data-theme="slide.id" role="group" aria-roledescription="slide" :aria-label="(index + 1) + ' / ' + HERO_SLIDES.length">
          <div class="campaign-copy" :key="slide.id" :aria-live="paused ? 'polite' : 'off'">
            <div class="campaign-header">
              <span class="campaign-series">For office. For you.</span>
            </div>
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
            <img v-if="visual.burst" class="campaign-burst campaign-burst--back" :class="'campaign-burst--' + slide.id" :src="visual.burst" :srcset="heroSrcset(visual.burst)" :sizes="heroSizes" alt="" decoding="async" />
            <div class="campaign-floor"></div>
            <img class="campaign-pack" :src="visual.artwork" :srcset="heroSrcset(visual.artwork)" :sizes="heroSizes" alt="" decoding="async" width="1448" height="1086" :fetchpriority="index === 0 ? 'high' : 'auto'" @load="revealSlide(); warmNext()" @error="revealSlide" />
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
  touch-action: pan-y pinch-zoom;
  user-select: none;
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
  background-color: var(--campaign-deep);
  background: linear-gradient(112deg, var(--campaign-deep) 8%, var(--campaign-mid) 65%, var(--campaign-deep) 125%) !important;
}
.campaign-banner[data-theme="break"] {
  background: linear-gradient(112deg, var(--campaign-deep) 0%, #c34c0a 35%, var(--campaign-mid) 69%, #ffb62a 100%) !important;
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
  margin-left: -3%;
}
.campaign-glow {
  position: absolute;
  inset: -65% -56%;
  z-index: 0;
  pointer-events: none;
}
/* Both effect assets have transparent perimeter padding. Neither is clipped
    against a hard image edge or stretched to fill an arbitrary box. */
.campaign-burst {
  /* The ribbon extends beyond both sides of the stage. */
  max-width: none;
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
/* Only the lower strands cross the foreground; never cover product labels. */
.campaign-burst--front {
  z-index: 4;
  mask-image: linear-gradient(to bottom, transparent 0%, transparent 70%, #000 75%, #000 100%);
  -webkit-mask-image: linear-gradient(to bottom, transparent 0%, transparent 70%, #000 75%, #000 100%);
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
/* Center the noodle cups inside the original orbit; the front arc
   now naturally overlaps their feet. Sizes are proportional to the stage. */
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
  0%, 100% { transform: translate(-2px, 1px) rotate(var(--piece-tilt)); }
  50% { transform: translate(3px, -7px) rotate(calc(var(--piece-tilt) + 10deg)); }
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
  50% { transform: translateY(-9px); }
}
@keyframes campaign-shadow {
  0%, 100% { opacity: .95; transform: scale(1,.75); }
  50% { opacity: .65; transform: scale(.96,.7); }
}
@keyframes campaign-burst-drift {
  0% { transform: translate3d(-2px,2px,0) rotate(-.5deg) scale(1.02); }
  100% { transform: translate3d(2px,-2px,0) rotate(.5deg) scale(1.025); }
}
[data-motion-paused="true"] .campaign-pack,
[data-motion-paused="true"] .campaign-burst,
[data-motion-paused="true"] .campaign-floor,
[data-motion-paused="true"] .campaign-ingredient,
[data-motion-paused="true"] .campaign-condensation,
[data-motion-paused="true"] .campaign-droplet { animation-play-state: paused; will-change: auto; }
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
    padding: 16px 16px 62px; gap: 6px; align-content: center;
    background: linear-gradient(165deg, var(--campaign-deep) 7%, var(--campaign-mid) 72%, var(--campaign-deep) 125%) !important;
  }
  .campaign-banner[data-theme="break"] {
    background: linear-gradient(165deg, var(--campaign-deep) 0%, #bb480a 34%, var(--campaign-mid) 73%, #ffb62a 100%) !important;
  }
  .campaign-copy { padding: 0 4px; gap: 9px; }
  .campaign-header, .campaign-note { display: none; }
  .campaign-cta { min-height: 44px; font-size: 12px; padding: 10px 14px; }
  .campaign-art { margin-inline: auto; justify-self: center; width: 100%; aspect-ratio: 1.33; }
  .campaign-pack { inset: 0; width: 100%; height: 100%; }
  .campaign-floor { bottom: 3%; }
  .campaign-glow { inset: -48% -35%; }
  .campaign-condensation { top: 0; height: 100%; }
  .campaign-burst { inset: -2% -3%; width: 106%; height: 104%; }
  .campaign-burst--value { inset: -2% -4%; width: 108%; height: 104%; }
  .campaign-eyebrow { font-size: 10px; letter-spacing: .1em; margin-bottom: 12px; }
  .campaign-title {
    font-size: clamp(34px, 13.6cqi, 58px);
    line-height: 1.03;
    letter-spacing: -.06em;
    rotate: -3deg;
    transform-origin: 0 50%;
    text-shadow: 0 .065em 0 var(--campaign-deep), 0 .09em 0 color-mix(in srgb, var(--campaign-copy) 38%, transparent);
    -webkit-text-stroke: .085em var(--campaign-deep);
    paint-order: stroke fill;
    padding-bottom: 2px;
  }
  .campaign-accent { margin: 2px 0 0 .42em; }
  .campaign-description { font-size: 13px; line-height: 1.5; max-width: 48ch; margin: 9px 0 11px; font-weight: 500; min-height: 0; text-wrap: pretty; }
  .campaign-philosophy { font-size: 11px; }
  .campaign-navigation { right: 10px; bottom: 8px; }
  .campaign-pagination {
    background: transparent;
    border: 0;
    padding: 0;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
  /* Keep pause available to keyboard users without a second visible control. */
  .campaign-navigation .campaign-pause:not(:focus-visible) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .campaign-dot { width: 24px; }
  .campaign-dot span {
    width: 6px;
    height: 6px;
    background: currentColor;
    border: 0;
    opacity: .55;
  }
  .campaign-dot.is-active span { opacity: 1; scale: 1.35; }
  .campaign-navigation button:hover { background: transparent; }
  .campaign-navigation button:active { opacity: .65; }
}

@media (max-width: 359px) {
  .campaign-copy { padding-inline: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .campaign-pack, .campaign-burst, .campaign-floor, .campaign-ingredient, .campaign-condensation, .campaign-droplet { animation: none; }
  .campaign-droplet { opacity: .75; }
  .campaign-hero button, .campaign-dot span { transition: none; }
}
@media (max-width: 767px) and (min-height: 741px) {
  /* Reserve room for both navigation bars, the headline, and the slide controls. */
  #hero-section .campaign-banner .campaign-art {
    max-width: min(100%, calc((100dvh - 506px) * 1.33));
  }
}
@media (max-width: 767px) and (max-height: 740px) {
  .campaign-banner { padding-top: 8px; padding-bottom: 56px; }
  .campaign-copy { gap: 5px; }
  .campaign-title { font-size: min(12.5cqi, 6.2dvh); }
  .campaign-eyebrow { margin-bottom: 7px; }
  .campaign-description { display: none; }
  .campaign-cta { margin-top: 8px; }
  .campaign-navigation { bottom: 6px; }
  #hero-section .campaign-banner .campaign-art { max-width: min(100%, 52dvh); }
}
@media (max-width: 767px) and (max-height: 600px) {
  .campaign-signature { display: none; }
  #hero-section .campaign-banner .campaign-art { max-width: min(100%, 46dvh); }
}
@media (max-width: 767px) and (prefers-reduced-motion: no-preference) {
  .campaign-dot span { transition: scale 200ms var(--ease-out), opacity 180ms; }
  .slide-waiting :is(.campaign-art, .campaign-copy):not(:focus-within) { opacity: 0; }
  .slide-enter .campaign-art { animation: premium-in 440ms var(--ease-out) backwards; }
  .slide-enter .campaign-copy:not(:focus-within) { animation: copy-in 350ms var(--ease-out) 150ms backwards; }
}
@keyframes premium-in {
  from { opacity: 0; transform: translateY(12px) scale(.92) rotate(-3deg); }
  to { opacity: 1; transform: none; }
}
@keyframes copy-in {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: none; }
}
@media (min-width:768px) and (max-width:1024px) and (orientation:portrait) {
  .storefront-layout #hero-section.campaign-hero .campaign-banner {
    min-height:clamp(480px, 60dvh, 740px);
    grid-template-columns: 40% 60%;
    padding-inline:clamp(20px, 3vw, 32px);
  }
}
</style>
