<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import gsap from "gsap";
import { HERO_SLIDES } from "../../data/homeData";
import { activeHeroTheme } from "../../stores/home";
import { actions } from "../../runtime/storefront";
import { catalog, resetCatalog } from "../../stores/catalog";
import { createHeroAutoplay } from "../../utils/heroAutoplay";
import {
  heroArtworkSizes as heroSizes,
  responsiveHeroSrcset,
  canWarmHero,
} from "../../utils/heroArtwork";
import snackArtwork from "../../assets/banner/premium-snack.webp";
import noodlesArtwork from "../../assets/banner/premium-noodles-modern-corrected.webp";
import drinksArtwork from "../../assets/banner/premium-drinks-v2.webp";
import ingredientAtlas from "../../assets/banner/premium-ingredient-atlas.webp";
import noodleRibbon from "../../assets/banner/premium-noodle-ribbon.webp";
import iceArc from "../../assets/banner/premium-ice-arc.webp";
import crystalIce from "../../assets/banner/premium-crystal-ice.webp";
import snackCompact from "../../assets/banner/compact/premium-snack-mobile.webp";
import noodleCompact from "../../assets/banner/compact/premium-noodles-modern-corrected-mobile.webp";
import drinksCompact from "../../assets/banner/compact/premium-drinks-v2-mobile.webp";
import ribbonCompact from "../../assets/banner/compact/premium-noodle-ribbon-mobile.webp";
import iceCompact from "../../assets/banner/compact/premium-ice-arc-mobile.webp";

const props = defineProps<{ loading?: boolean }>();

const hero = ref<HTMLElement | null>(null);
const inView = ref(true),
  pageVisible = ref(true);
const index = ref(0);
const displayIndex = ref(0);
const paused = ref(false);
const motionPaused = computed(
  () => paused.value || !inView.value || !pageVisible.value,
);
const slide = computed(() => HERO_SLIDES[displayIndex.value]!);
const isV2 = __STOREFRONT_DESIGN__ !== "v1";
const v1CompactCta = { brand: "Chọn món", break: "Đồ uống", value: "Mì ly" } as const;
const mobileCopy = {
  brand: { eyebrow: "ĂN VẶT VĂN PHÒNG", cta: "Xem sản phẩm" },
  value: { eyebrow: "MÌ LY VĂN PHÒNG", cta: "Xem mì ly" },
  break: { eyebrow: "TEABREAK VĂN PHÒNG", cta: "Xem đồ uống" },
} as const;
watch(
  () => slide.value.id,
  (theme) => {
    activeHeroTheme.value = theme;
  },
  { immediate: true, flush: "sync" },
);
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
  { x: 19, y: 23, size: 0.85, fall: 570, duration: 4.4, delay: -2.7 },
  { x: 36.5, y: 35, size: 0.65, fall: 610, duration: 5.1, delay: -1.6 },
  { x: 39.4, y: 39, size: 0.8, fall: 560, duration: 4.8, delay: -3.4 },
  { x: 62.8, y: 44, size: 0.65, fall: 650, duration: 5.2, delay: -0.9 },
  { x: 68.6, y: 24, size: 0.75, fall: 600, duration: 4.5, delay: -2.2 },
  { x: 85.2, y: 35, size: 0.8, fall: 640, duration: 5.4, delay: -4.2 },
];
const visuals = {
  brand: { artwork: snackArtwork, pieces: snackPieces, burst: null },
  value: { artwork: noodlesArtwork, pieces: noodlePieces, burst: noodleRibbon },
  break: { artwork: drinksArtwork, pieces: icePieces, burst: iceArc },
};
const visual = computed(() => visuals[slide.value.id]);
const compactArtwork = new Map([
  [snackArtwork, snackCompact],
  [noodlesArtwork, noodleCompact],
  [drinksArtwork, drinksCompact],
  [noodleRibbon, ribbonCompact],
  [iceArc, iceCompact],
]);
function heroSrcset(source: string) {
  return responsiveHeroSrcset(source, compactArtwork.get(source));
}
// A failed responsive candidate can still recover from the other real packshot.
// Do not substitute an unrelated product or repeatedly fetch a failed URL.
function recoverCampaignImage(event: Event) {
  if (isV2) return;
  const img = event.currentTarget as HTMLImageElement;
  const original = img.getAttribute("src") || "";
  const alternate = compactArtwork.get(original);
  if (!img.dataset.artworkRetry && alternate) {
    img.dataset.artworkRetry = "true";
    const failedCompact = img.currentSrc.endsWith(alternate);
    img.removeAttribute("srcset");
    img.removeAttribute("sizes");
    img.src = failedCompact ? original : alternate;
    return;
  }
  // The failed-state CSS owns display independently of GSAP opacity/visibility.
  // These images are absolutely positioned; hiding them preserves the stage.
  img.dataset.artworkFailed = "true";
}


const { start: startTimer, stop: stopTimer } = createHeroAutoplay(
  () => !motionPaused.value,
  () => {
    select(index.value + 1, 1);
  },
);
let reduceMotion: MediaQueryList | undefined;
let observer: IntersectionObserver | undefined;
let prefetchTimer: ReturnType<typeof setTimeout> | undefined;
let idleHandle: number | undefined;
const warmed = new Set<string>(),
  warming = new Set<string>();
const preloadImages = new Set<HTMLImageElement>();
function cancelPrefetch() {
  clearTimeout(prefetchTimer);
  if (idleHandle !== undefined) window.cancelIdleCallback?.(idleHandle);
  idleHandle = undefined;
}
function activeArtworkReady() {
  const image = hero.value?.querySelector<HTMLImageElement>(".campaign-pack");
  return !!image?.complete && image.naturalWidth > 0;
}
function warmNext() {
  cancelPrefetch();
  if (motionPaused.value || !activeArtworkReady()) return;
  const connection = (
    navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }
  ).connection;
  if (!canWarmHero(connection)) return;
  const upcomingSlides = isV2 ? HERO_SLIDES.filter((_, i) => i !== index.value) : [HERO_SLIDES[(index.value + 1) % HERO_SLIDES.length]!];
  if (!upcomingSlides.length) return;
  const prefetch = () => {
    idleHandle = undefined;
    if (motionPaused.value || !activeArtworkReady()) return;
    for (const next of upcomingSlides) {
      const upcoming = visuals[next.id];
      for (const src of [
        upcoming.artwork,
        upcoming.burst,
        next.id === "break" ? crystalIce : ingredientAtlas,
      ]) {
        if (!src || warmed.has(src) || warming.has(src)) continue;
        warming.add(src);
        const image = new Image();
        image.decoding = "async";
        image.fetchPriority = "low";
        preloadImages.add(image);
        image.onload = () => {
          warmed.add(src);
          warming.delete(src);
          preloadImages.delete(image);
        };
        image.onerror = () => {
          warming.delete(src);
          preloadImages.delete(image);
        };
        const srcset = heroSrcset(src);
        if (srcset) {
          image.sizes = heroSizes;
          image.srcset = srcset;
        }
        image.src = src;
      }
    }
  };
  // Give LCP, catalog content and first interaction priority. Idle work is
  // cancellable when the slide changes, the page hides or scrolling leaves hero.
  prefetchTimer = setTimeout(() => {
    if (typeof window.requestIdleCallback === "function")
      idleHandle = window.requestIdleCallback(prefetch, { timeout: 1000 });
    else prefetch();
  }, 1000);
}
function visibilityChanged() {
  pageVisible.value = !document.hidden;
  startTimer();
  if (motionPaused.value) cancelPrefetch();
  else warmNext();
}

// === GSAP Animation Engine (gsap-core, gsap-timeline, gsap-utils, gsap-performance) ===
let gsapCtx: gsap.Context | undefined;
let gsapMm: gsap.MatchMedia | undefined;
let entranceTl: gsap.core.Timeline | undefined;
let transitionTl: gsap.core.Timeline | undefined;
let ambientTl: gsap.core.Timeline | undefined;
let transitionToken = 0;
let isDesktopParallax = false;
let isReducedMotion = false;
let motionScale = 1;

type QuickSetter = (value: number) => gsap.core.Tween;
let parallaxSetters: Array<{
  x: QuickSetter;
  y: QuickSetter;
  ampX: number;
  ampY: number;
}> = [];

// Read the authored resting alpha, not the inline opacity of an interrupted
// tween. The drink splash stays secondary even after a reduced-motion reveal.
function heroRestAlpha(_index: number, target: HTMLElement) {
  if (isV2) return 1;
  const value = getComputedStyle(target).getPropertyValue("--campaign-layer-opacity").trim();
  return value ? Number(value) : 1;
}

function queryHeroLayers() {
  const root = hero.value;
  if (!root) return null;
  // Exclude .campaign-glow: DefaultLayout measures its rect for the unified
  // header+hero .campaign-surface-glow and hides it via CSS visibility:hidden.
  const decor = Array.from(
    root.querySelectorAll<HTMLElement>(
      ".campaign-burst, .campaign-floor, .campaign-ingredient",
    ),
  );
  const visualEls = Array.from(
    root.querySelectorAll<HTMLElement>(".campaign-pack, .campaign-condensation"),
  );
  const copyEls = Array.from(
    root.querySelectorAll<HTMLElement>(
      ".campaign-eyebrow, .campaign-title, .campaign-description, .campaign-cta, .campaign-signature",
    ),
  );
  return { decor, visualEls, copyEls };
}

function clearParallaxSetters() {
  parallaxSetters = [];
}

function bindParallaxTargets() {
  clearParallaxSetters();
  if (!isDesktopParallax || isReducedMotion || !hero.value) return;
  const art = hero.value.querySelector<HTMLElement>(".campaign-art");
  if (art) {
    parallaxSetters.push({
      x: gsap.quickTo(art, "x", { duration: 0.5, ease: "power3.out" }),
      y: gsap.quickTo(art, "y", { duration: 0.5, ease: "power3.out" }),
      ampX: 10,
      ampY: 8,
    });
  }
  const bursts = hero.value.querySelectorAll<HTMLElement>(".campaign-burst");
  bursts.forEach((el) => {
    parallaxSetters.push({
      x: gsap.quickTo(el, "x", { duration: 0.5, ease: "power3.out" }),
      y: gsap.quickTo(el, "y", { duration: 0.5, ease: "power3.out" }),
      ampX: -6,
      ampY: -5,
    });
  });
  const pieces = hero.value.querySelectorAll<HTMLElement>(".campaign-ingredient");
  pieces.forEach((el, i) => {
    const depth = i % 2 === 0 ? 12 : -9;
    parallaxSetters.push({
      x: gsap.quickTo(el, "x", { duration: 0.5, ease: "power3.out" }),
      y: gsap.quickTo(el, "y", { duration: 0.5, ease: "power3.out" }),
      ampX: depth,
      ampY: Math.round(depth * 0.8),
    });
  });
}

function handleHeroPointerMove(event: PointerEvent) {
  if (!isDesktopParallax || isReducedMotion || !hero.value || !parallaxSetters.length) return;
  const rect = hero.value.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const nx = gsap.utils.clamp(-1, 1, ((event.clientX - rect.left) / rect.width) * 2 - 1);
  const ny = gsap.utils.clamp(-1, 1, ((event.clientY - rect.top) / rect.height) * 2 - 1);
  for (const setter of parallaxSetters) {
    setter.x(nx * setter.ampX);
    setter.y(ny * setter.ampY);
  }
}

function handleHeroPointerLeave() {
  for (const setter of parallaxSetters) {
    setter.x(0);
    setter.y(0);
  }
}

function stopAmbient() {
  ambientTl?.kill();
  ambientTl = undefined;
}

function startAmbient() {
  stopAmbient();
  if (isReducedMotion || !hero.value || props.loading) return;
  const root = hero.value;
  const run = () => {
    const tl = gsap.timeline({ paused: motionPaused.value });
    const packs = root.querySelectorAll<HTMLElement>(".campaign-pack, .campaign-condensation");
    const floor = root.querySelector<HTMLElement>(".campaign-floor");
    const bursts = root.querySelectorAll<HTMLElement>(".campaign-burst");
    const pieces = root.querySelectorAll<HTMLElement>(".campaign-ingredient");

    if (packs.length) {
      tl.to(
        packs,
        {
          y: -8 * motionScale,
          duration: 3,
          ease: "sine.inOut",
          repeat: -1,
          yoyo: true,
        },
        0,
      );
    }
    if (floor) {
      tl.to(
        floor,
        {
          scaleX: 1.08,
          scaleY: 0.72,
          autoAlpha: 0.65,
          duration: 3,
          ease: "sine.inOut",
          repeat: -1,
          yoyo: true,
        },
        0,
      );
    }
    if (bursts.length) {
      tl.to(
        bursts,
        {
          rotation: 1.7 * motionScale,
          scale: 1.035,
          duration: 3.6,
          ease: "sine.inOut",
          repeat: -1,
          yoyo: true,
        },
        0,
      );
    }
    pieces.forEach((el, i) => {
      const piece = visual.value.pieces[i];
      const baseTilt = piece?.tilt ?? 0;
      const dur = (piece?.duration ?? 4.6) / 2;
      gsap.set(el, { rotation: baseTilt });
      tl.to(
        el,
        {
          y: -14 * motionScale,
          rotation: baseTilt + 16 * motionScale,
          duration: dur,
          ease: "sine.inOut",
          repeat: -1,
          yoyo: true,
        },
        (i % 4) * 0.25,
      );
    });
    ambientTl = tl;
  };
  if (gsapCtx) gsapCtx.add(run); else run();
}

function playEntrance() {
  if (!hero.value || props.loading) return;
  entranceTl?.kill();
  transitionTl?.kill();
  stopAmbient();
  const run = () => {
    const layers = queryHeroLayers();
    if (!layers) return;
    const { decor, visualEls, copyEls } = layers;
    const tl = gsap.timeline({
      defaults: { ease: "power3.out", overwrite: "auto" },
      onComplete: () => {
        bindParallaxTargets();
        startAmbient();
      },
    });

    if (isReducedMotion) {
      tl.fromTo(
        [...decor, ...visualEls, ...copyEls],
        { autoAlpha: 0 },
        { autoAlpha: heroRestAlpha, duration: 0.25, ease: "power1.out" },
      );
      entranceTl = tl;
      return;
    }

    // Lớp 1 (Nền & Khối trang trí)
    if (decor.length) {
      tl.fromTo(
        decor,
        { scale: 1.04, autoAlpha: 0 },
        { scale: 1, autoAlpha: heroRestAlpha, duration: 0.6 },
        0,
      );
    }
    // Lớp 2 (Hình ảnh sản phẩm / Hero visual chính)
    if (visualEls.length) {
      tl.fromTo(
        visualEls,
        { y: 24 * motionScale, scale: 0.94, autoAlpha: 0 },
        {
          y: 0,
          scale: 1,
          autoAlpha: 1,
          duration: 0.55,
          ease: "back.out(1.25)",
        },
        "-=0.4",
      );
    }
    // Lớp 3 (Badge/Tag, Tiêu đề chính, Mô tả ngắn, Nút CTA, Signature)
    if (copyEls.length) {
      tl.fromTo(
        copyEls,
        { y: 16 * motionScale, autoAlpha: 0 },
        { y: 0, autoAlpha: 1, stagger: 0.06, duration: 0.45 },
        "-=0.35",
      );
    }
    entranceTl = tl;
  };
  if (gsapCtx) gsapCtx.add(run); else run();
}

function playSlideTransition(nextIndex: number, direction: 1 | -1) {
  const token = ++transitionToken;
  entranceTl?.kill();
  transitionTl?.kill();
  stopAmbient();
  clearParallaxSetters();

  const swapAndEnter = async () => {
    if (token !== transitionToken) return;
    displayIndex.value = nextIndex;
    await nextTick();
    if (token !== transitionToken || !hero.value || props.loading) return;

    const runEnter = () => {
      const layers = queryHeroLayers();
      if (!layers) return;
      const { decor, visualEls, copyEls } = layers;
      const tl = gsap.timeline({
        defaults: { ease: "power3.out", overwrite: "auto" },
        onComplete: () => {
          if (token !== transitionToken) return;
          bindParallaxTargets();
          startAmbient();
        },
      });

      if (isReducedMotion) {
        tl.fromTo(
          [...decor, ...visualEls, ...copyEls],
          { autoAlpha: 0 },
          { autoAlpha: heroRestAlpha, duration: 0.2, ease: "power1.out" },
        );
        transitionTl = tl;
        return;
      }

      const shift = 32 * direction * motionScale;
      if (decor.length) {
        tl.fromTo(
          decor,
          { scale: 1.03, autoAlpha: 0 },
          { scale: 1, autoAlpha: heroRestAlpha, duration: 0.36 },
          0,
        );
      }
      if (visualEls.length) {
        tl.fromTo(
          visualEls,
          {
            x: shift,
            scale: 0.93,
            rotation: 3.5 * direction * motionScale,
            autoAlpha: 0,
          },
          {
            x: 0,
            scale: 1,
            rotation: 0,
            autoAlpha: 1,
            duration: 0.42,
            ease: "power3.out",
          },
          0,
        );
      }
      if (copyEls.length) {
        tl.fromTo(
          copyEls,
          { x: shift, autoAlpha: 0 },
          { x: 0, autoAlpha: 1, duration: 0.36, stagger: 0.04 },
          0.04,
        );
      }
      transitionTl = tl;
    };
    if (gsapCtx) gsapCtx.add(runEnter); else runEnter();
  };

  const layers = queryHeroLayers();
  if (!layers || props.loading) {
    void swapAndEnter();
    return;
  }

  const { decor, visualEls, copyEls } = layers;
  const runExit = () => {
    const tl = gsap.timeline({
      defaults: { ease: "power2.in", overwrite: "auto" },
      onComplete: () => {
        void swapAndEnter();
      },
    });

    if (isReducedMotion) {
      tl.to([...decor, ...visualEls, ...copyEls], {
        autoAlpha: 0,
        duration: 0.16,
        ease: "power1.in",
      });
      transitionTl = tl;
      return;
    }

    const exitShift = -32 * direction * motionScale;
    if (copyEls.length) {
      tl.to(
        copyEls,
        { x: exitShift, autoAlpha: 0, duration: 0.24 },
        0,
      );
    }
    if (visualEls.length) {
      tl.to(
        visualEls,
        {
          x: exitShift,
          scale: 0.96,
          rotation: -2.5 * direction * motionScale,
          autoAlpha: 0,
          duration: 0.24,
        },
        0,
      );
    }
    if (decor.length) {
      tl.to(decor, { autoAlpha: 0, scale: 0.98, duration: 0.2 }, 0);
    }
    transitionTl = tl;
  };
  if (gsapCtx) gsapCtx.add(runExit); else runExit();
}

function select(i: number, explicitDir?: 1 | -1) {
  cancelPrefetch();
  const total = HERO_SLIDES.length;
  const nextIndex = ((i % total) + total) % total;
  if (nextIndex === index.value) {
    startTimer();
    return;
  }
  const direction: 1 | -1 =
    explicitDir ?? (nextIndex > index.value ? 1 : -1);
  index.value = nextIndex;
  playSlideTransition(nextIndex, direction);
  startTimer();
}
// Keyboard focus pauses rotation, including on the carousel controls.
function onKeyboardFocus(event: FocusEvent) {
  const target = event.target as HTMLElement | null;
  if (target?.matches(":focus-visible")) {
    paused.value = true;
    stopTimer();
    cancelPrefetch();
  }
}
function togglePause() {
  paused.value = !paused.value;
  startTimer();
  if (paused.value) cancelPrefetch();
  else warmNext();
}
function motionPreferenceChanged(event: MediaQueryListEvent) {
  if (event.matches) paused.value = true;
  startTimer();
  if (motionPaused.value) cancelPrefetch();
  else warmNext();
}
function primary() {
  resetCatalog();
  if (slide.value.id === "value") catalog.category = "noodles";
  if (slide.value.id === "break") catalog.category = "drinks";
  actions.openCatalogCategory(
    slide.value.id === "value"
      ? "noodles"
      : slide.value.id === "break"
        ? "drinks"
        : "all",
  );
}

watch(motionPaused, (isPaused) => {
  if (!ambientTl) return;
  if (isPaused) ambientTl.pause();
  else if (!isReducedMotion) ambientTl.resume();
});

watch(
  () => props.loading,
  async (isLoading, wasLoading) => {
    if (wasLoading && !isLoading) {
      await nextTick();
      playEntrance();
    }
  },
);

onMounted(() => {
  reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  paused.value = reduceMotion.matches;
  reduceMotion.addEventListener("change", motionPreferenceChanged);
  pageVisible.value = !document.hidden;
  document.addEventListener("visibilitychange", visibilityChanged);
  if (hero.value && typeof IntersectionObserver !== "undefined") {
    observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        const visible = entry.isIntersecting;
        if (inView.value === visible) return;
        inView.value = visible;
        startTimer();
        if (!visible) cancelPrefetch();
        else warmNext();
      },
      { threshold: 0 },
    );
    observer.observe(hero.value);
  }
  if (hero.value) {
    gsapCtx = gsap.context(() => {
      gsapMm = gsap.matchMedia();
      gsapMm.add(
        {
          isDesktop: "(min-width: 1024px) and (hover: hover)",
          isMobile: "(max-width: 1023px)",
          reduceMotion: "(prefers-reduced-motion: reduce)",
        },
        (context) => {
          const { isDesktop, isMobile, reduceMotion: reduced } =
            context.conditions!;
          isReducedMotion = Boolean(reduced);
          isDesktopParallax = Boolean(isDesktop && !reduced);
          motionScale = isMobile ? 0.5 : 1;

          const el = hero.value;
          if (isDesktopParallax && el) {
            bindParallaxTargets();
            el.addEventListener("pointermove", handleHeroPointerMove, {
              passive: true,
            });
            el.addEventListener("pointerleave", handleHeroPointerLeave, {
              passive: true,
            });
          }

          return () => {
            clearParallaxSetters();
            el?.removeEventListener("pointermove", handleHeroPointerMove);
            el?.removeEventListener("pointerleave", handleHeroPointerLeave);
          };
        },
      );
    }, hero.value);
    if (!props.loading) playEntrance();
  }
  startTimer();
  if (hero.value?.querySelector<HTMLImageElement>(".campaign-pack")?.complete)
    warmNext();
});
onUnmounted(() => {
  transitionToken++;
  entranceTl?.kill();
  transitionTl?.kill();
  stopAmbient();
  gsapMm?.revert();
  gsapCtx?.revert();
  clearParallaxSetters();
  stopTimer();
  activeHeroTheme.value = "brand";
  reduceMotion?.removeEventListener("change", motionPreferenceChanged);
  document.removeEventListener("visibilitychange", visibilityChanged);
  observer?.disconnect();
  cancelPrefetch();
  for (const img of preloadImages) {
    img.onload = null;
    img.onerror = null;
  }
  preloadImages.clear();
});
</script>

<template>
  <section
    id="hero-section"
    ref="hero"
    class="campaign-hero"
    :data-theme="slide.id"
    :data-motion-paused="motionPaused"
    aria-label="Khám phá DOP Mart"
    aria-roledescription="carousel"
    @focusin="onKeyboardFocus"
  >
    <div class="campaign-shell">
      <div
        v-if="loading"
        class="skeleton-row skeleton-hero"
        aria-hidden="true"
      ></div>
      <template v-else>
        <div
          class="campaign-banner"
          :data-theme="slide.id"
          role="group"
          aria-roledescription="slide"
          :aria-label="index + 1 + ' / ' + HERO_SLIDES.length"
        >
          <div
            class="campaign-copy"
            :key="slide.id"
            :aria-live="paused ? 'polite' : 'off'"
          >
            <div class="campaign-message">
              <p v-if="isV2" class="campaign-eyebrow">
                <span class="campaign-desktop-label">{{ slide.eyebrow }}</span>
                <span class="campaign-mobile-label">{{
                  mobileCopy[slide.id].eyebrow
                }}</span>
              </p>
              <p v-else class="campaign-eyebrow">{{ slide.eyebrow }}</p>
              <h1
                class="campaign-title"
                :aria-label="
                  slide.id === 'brand'
                    ? 'Small Money. Big Happiness.'
                    : undefined
                "
              >
                <span class="campaign-title-primary">{{ slide.title }}</span>
                <span class="campaign-accent"
                  ><span class="campaign-accent-text">{{
                    slide.accent
                  }}</span></span
                >
              </h1>
              <p class="campaign-description">{{ slide.description }}</p>
              <button class="campaign-cta" type="button" :aria-label="isV2 || slide.id === 'brand' ? undefined : slide.cta" @click="primary">
                <template v-if="!isV2">
                  <span class="campaign-cta-desktop-label">{{ slide.cta }}</span>
                  <span class="campaign-cta-mobile-label">{{ v1CompactCta[slide.id] }}</span>
                </template>
                <template v-else>{{ slide.cta }}</template>
                <svg
                  viewBox="0 0 24 24"
                  width="21"
                  height="21"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  aria-hidden="true"
                >
                  <path
                    d="M5 12h13m-6-6 6 6-6 6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </button>
            </div>
            <div class="campaign-signature">
              <p class="campaign-philosophy">
                <span class="campaign-philosophy-prefix">Ở nhà có vợ –</span
                ><strong class="campaign-philosophy-highlight"
                  >Ở công ty có DOP</strong
                >
              </p>
              <p v-if="isV2 || slide.id === 'break'" class="campaign-note">
                {{ slide.note }}
              </p>
            </div>
          </div>
          <div class="campaign-art" :key="slide.id + '-art'" aria-hidden="true">
            <div class="campaign-glow"></div>
            <img
              v-if="visual.burst"
              class="campaign-burst campaign-burst--back"
              :class="'campaign-burst--' + slide.id"
              :src="visual.burst"
              :srcset="heroSrcset(visual.burst)"
              :sizes="heroSizes"
              alt=""
              decoding="async"
              @error="recoverCampaignImage"
            />
            <div class="campaign-floor"></div>
            <img
              class="campaign-pack"
              :src="visual.artwork"
              :srcset="heroSrcset(visual.artwork)"
              :sizes="heroSizes"
              alt=""
              decoding="async"
              @error="recoverCampaignImage"
              width="1448"
              height="1086"
              :fetchpriority="index === 0 ? 'high' : 'auto'"
              @load="warmNext"
            />
            <!-- The lower noodle ribbon passes in front of the cups, while the
                 matching upper portion remains behind. Both move in phase. -->
            <img
              v-if="slide.id === 'value'"
              class="campaign-burst campaign-burst--front campaign-burst--value"
              :src="noodleRibbon"
              :srcset="heroSrcset(noodleRibbon)"
              :sizes="heroSizes"
              alt=""
              decoding="async"
              @error="recoverCampaignImage"
            />
            <span
              v-for="(piece, i) in visual.pieces"
              :key="i"
              class="campaign-ingredient"
              :class="{ 'campaign-ingredient--ice': slide.id === 'break' }"
              :style="{
                '--piece-x': piece.x + '%',
                '--piece-y': piece.y + '%',
                '--piece-size': piece.size + '%',
                '--piece-tilt': piece.tilt + 'deg',
                '--piece-duration': piece.duration + 's',
                '--piece-delay': piece.delay + 's',
                '--piece-bg-x':
                  (slide.id === 'break'
                    ? (piece.sprite % 2) * 100
                    : ((piece.sprite % 4) * 100) / 3) + '%',
                '--piece-bg-y':
                  Math.floor(piece.sprite / (slide.id === 'break' ? 2 : 4)) *
                    100 +
                  '%',
                '--piece-image':
                  'url(' +
                  (slide.id === 'break' ? crystalIce : ingredientAtlas) +
                  ')',
              }"
            ></span>
            <div v-if="slide.id === 'break'" class="campaign-condensation">
              <span
                v-for="(drop, i) in condensationDrops"
                :key="i"
                class="campaign-droplet"
                :style="{
                  '--drop-x': drop.x + '%',
                  '--drop-y': drop.y + '%',
                  '--drop-size': drop.size + '%',
                  '--drop-travel': drop.fall + '%',
                  '--drop-duration': drop.duration + 's',
                  '--drop-delay': drop.delay + 's',
                }"
              ></span>
            </div>
          </div>
          <div v-if="isV2" class="campaign-mobile-rail">
            <button
              class="campaign-cta campaign-mobile-cta"
              type="button"
              @click="primary"
            >
              {{ mobileCopy[slide.id].cta }}
              <svg
                viewBox="0 0 24 24"
                width="21"
                height="21"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                aria-hidden="true"
              >
                <path
                  d="M5 12h13m-6-6 6 6-6 6"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </button>
          </div>
          <div
            v-if="!isV2"
            class="campaign-navigation campaign-navigation-v1"
            role="group"
            aria-label="Điều khiển banner"
          >
            <div
              class="campaign-chapters"
              role="group"
              aria-label="Trạng thái ba slide"
              @keydown.left.prevent="select(index - 1, -1)"
              @keydown.right.prevent="select(index + 1, 1)"
            >
              <button v-for="(item, i) in HERO_SLIDES" :key="item.id" type="button"
                class="campaign-dot campaign-tab" :class="{ 'is-active': i === index }"
                :aria-label="'Slide ' + (i + 1) + ': ' + item.label" :aria-pressed="i === index"
                @click="select(i)">
                <span class="campaign-chapter-number">{{ '0' + (i + 1) }}</span>
                <span class="campaign-chapter-name">{{ ['Snack & niềm vui', 'Giờ nghỉ mát lạnh', 'Ăn ngon, giá tốt'][i] }}</span>
              </button>
            </div>
            <span class="campaign-counter" aria-hidden="true">{{ index + 1 }}/{{ HERO_SLIDES.length }}</span>
            <div class="campaign-controls">
              <button type="button" class="campaign-pause"
                :aria-label="paused ? 'Phát tự động' : 'Tạm dừng tự động'" @click="togglePause">
                <svg v-if="paused" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m9 5 11 7-11 7Z" /></svg>
                <svg v-else width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h3v14H7zm7 0h3v14h-3z" /></svg>
              </button>
              <button type="button" class="campaign-arrow" aria-label="Slide trước" @click="select(index - 1, -1)">
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m14 6-6 6 6 6" stroke-linecap="round" stroke-linejoin="round"/></svg>
              </button>
              <button type="button" class="campaign-arrow" aria-label="Slide sau" @click="select(index + 1, 1)">
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m10 6 6 6-6 6" stroke-linecap="round" stroke-linejoin="round"/></svg>
              </button>
            </div>
          </div>
          <div
            v-else
            class="campaign-navigation"
            role="group"
            aria-label="Điều khiển banner"
          >
            <button
              type="button"
              class="campaign-pause"
              :aria-label="paused ? 'Phát tự động' : 'Tạm dừng tự động'"
              @click="togglePause"
            >
              <svg
                v-if="paused"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="m9 5 11 7-11 7Z" />
              </svg>
              <svg
                v-else
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M7 5h3v14H7zm7 0h3v14h-3z" />
              </svg>
            </button>
            <div
              class="campaign-pagination"
              @keydown.left.prevent="select(index - 1, -1)"
              @keydown.right.prevent="select(index + 1, 1)"
            >
              <button
                type="button"
                class="campaign-arrow"
                aria-label="Slide trước"
                @click="select(index - 1, -1)"
              >
                <svg
                  width="19"
                  height="19"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  aria-hidden="true"
                >
                  <path
                    d="m14 6-6 6 6 6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </button>
              <button
                v-for="(item, i) in HERO_SLIDES"
                :key="item.id"
                type="button"
                class="campaign-dot campaign-tab"
                :class="{ 'is-active': i === index }"
                :aria-label="'Slide ' + (i + 1) + ': ' + item.label"
                :aria-pressed="i === index"
                @click="select(i)"
              >
                <span></span>
              </button>
              <span class="campaign-counter" aria-hidden="true"
                >{{ index + 1 }}/{{ HERO_SLIDES.length }}</span
              >
              <button
                type="button"
                class="campaign-arrow"
                aria-label="Slide sau"
                @click="select(index + 1, 1)"
              >
                <svg
                  width="19"
                  height="19"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  aria-hidden="true"
                >
                  <path
                    d="m10 6 6 6-6 6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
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
  --campaign-deep: var(--hero-campaign-brand-deep);
  --campaign-mid: var(--hero-campaign-brand-mid);
  --campaign-light: var(--hero-campaign-brand-light);
  --campaign-accent: var(--hero-campaign-brand-accent);
  --campaign-copy: var(--hero-campaign-ink-white);
  --campaign-muted: var(--hero-campaign-brand-muted);
  background: none;
  min-height: 0;
  padding: 0;
  border: 0;
  position: relative;
}
#hero-section.campaign-hero[data-theme="value"] {
  --campaign-deep: var(--hero-campaign-value-deep);
  --campaign-mid: var(--hero-campaign-value-mid);
  --campaign-light: var(--hero-campaign-value-light);
  --campaign-accent: var(--hero-campaign-value-accent);
  --campaign-muted: var(--hero-campaign-value-muted);
}
#hero-section.campaign-hero[data-theme="break"] {
  /* Golden-orange stage with a pale lemon spotlight. The deeper orange
     behind the copy preserves white text contrast while the cans stay bright. */
  --campaign-deep: var(--hero-campaign-break-deep);
  --campaign-mid: var(--hero-campaign-break-mid);
  --campaign-light: var(--hero-campaign-break-light);
  --campaign-accent: var(--hero-campaign-break-accent);
  --campaign-muted: var(--hero-campaign-break-muted);
}
#hero-section.campaign-hero::after {
  content: none;
}
.campaign-shell {
  width: 100%;
}
.campaign-banner {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 40%) minmax(0, 60%);
  align-items: center;
  min-height: clamp(360px, 31vw, 500px);
  padding: 14px
    max(
      var(--commerce-page-gutter, clamp(18px, 3vw, 56px)),
      calc(
        (100% - var(--container-max-width, 1920px)) / 2 +
          var(--commerce-page-gutter, clamp(18px, 3vw, 56px))
      )
    )
    48px;
  box-sizing: border-box;
  width: 100%;
  overflow: hidden;
  isolation: isolate;
  color: var(--campaign-copy);
  background-color: var(--campaign-deep);
  background: linear-gradient(
    112deg,
    var(--campaign-deep) 8%,
    var(--campaign-mid) 65%,
    var(--campaign-deep) 125%
  ) !important;
}
.campaign-banner[data-theme="break"] {
  background: linear-gradient(
    112deg,
    var(--campaign-deep) 0%,
    var(--hero-campaign-break-stop) 35%,
    var(--campaign-mid) 69%,
    var(--hero-campaign-break-end) 100%
  ) !important;
}
.campaign-copy {
  min-width: 0;
  max-width: 600px;
  padding: 8px 0 6px;
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: clamp(14px, 1.7vw, 24px);
  position: relative;
  z-index: 4;
}
.campaign-header {
  display: flex;
  align-items: center;
  gap: 14px;
}
.campaign-series {
  font-size: 12px;
  font-weight: 700;
  line-height: 1.16;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: var(--campaign-muted);
}
.campaign-eyebrow {
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.08em;
  font-kerning: normal;
  margin-bottom: 16px;
  color: var(--campaign-accent);
}
.campaign-title {
  font-family: var(--font-heading);
  font-size: clamp(30px, 3.8vw, 66px);
  font-size: clamp(20px, 12.4cqi, 76px);
  line-height: 1.2;
  font-weight: 900;
  font-kerning: normal;
  letter-spacing: normal;
  color: var(--hero-campaign-ink-white);
  margin: 0;
  text-shadow: 0 3px 28px var(--hero-campaign-title-shadow);
}
.campaign-title span {
  display: block;
  white-space: nowrap;
}
.campaign-accent {
  color: var(--campaign-accent);
}
.campaign-description {
  font-size: clamp(var(--text-sm), 1.15vw, 17px);
  line-height: 1.4;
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
  border: 1px solid transparent;
  border-radius: 999px;
  background: var(--commerce-paper);
  color: var(--commerce-action);
  font-size: 14px;
  font-weight: 700;
  box-shadow: 0 8px 20px var(--hero-campaign-cta-shadow);
  cursor: pointer;
  transition:
    background-color 180ms var(--ease-out),
    color 180ms var(--ease-out),
    box-shadow 180ms var(--ease-out);
}
.campaign-cta svg {
  transition: transform 180ms var(--ease-out);
}
@media (hover: hover) and (pointer: fine) {
  .campaign-cta:hover {
    background: var(--commerce-neutral);
    color: var(--commerce-action-hover);
    box-shadow: 0 12px 24px var(--hero-campaign-cta-shadow);
  }
  .campaign-cta:hover svg {
    transform: translateX(3px);
  }
}
.campaign-signature {
  display: grid;
  gap: 5px;
}
.campaign-note {
  margin: 0;
  color: var(--campaign-muted);
  font-size: 12px;
  line-height: 1.4;
}
.campaign-philosophy {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 3px 6px;
  margin: 0;
  color: var(--campaign-muted);
  font-size: clamp(12px, 1.1vw, 15px);
  font-weight: 650;
  line-height: 1.35;
}
.campaign-philosophy strong {
  color: var(--campaign-accent);
  font-weight: 850;
}
.campaign-philosophy-separator {
  color: var(--campaign-accent);
}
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
  position: absolute;
  inset: -65% -56%;
  z-index: 0;
  pointer-events: none;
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
}
.campaign-burst--value {
  inset: -3% -7% -5%;
  width: 114%;
  max-width: none;
  height: 108%;
}
/* Only the lower strands cross the foreground; never cover product labels. */
.campaign-burst--front {
  z-index: 4;
  mask-image: linear-gradient(
    to bottom,
    transparent 0%,
    transparent 70%,
    var(--hero-campaign-mask-opaque) 75%,
    var(--hero-campaign-mask-opaque) 100%
  );
  -webkit-mask-image: linear-gradient(
    to bottom,
    transparent 0%,
    transparent 70%,
    var(--hero-campaign-mask-opaque) 75%,
    var(--hero-campaign-mask-opaque) 100%
  );
}
.campaign-burst--break {
  inset: -5% -5% -3%;
  width: 110%;
  height: 108%;
  /* The product artwork already includes a clear splash. Keep this moving
     arc secondary so it frames, rather than competes with, the three cans. */
  --campaign-layer-opacity: 0.72;
  opacity: var(--campaign-layer-opacity);
}
.campaign-floor {
  position: absolute;
  left: 8%;
  right: 9%;
  bottom: 4%;
  height: 15%;
  background: radial-gradient(ellipse at center, var(--hero-campaign-floor-shadow), transparent 68%);
  filter: blur(12px);
}
.campaign-pack {
  position: absolute;
  inset: 1% 0 1%;
  width: 100%;
  height: 98%;
  z-index: 3;
  object-fit: contain;
  filter: drop-shadow(0 9px 14px var(--hero-campaign-pack-shadow));
  will-change: transform;
}
/* Unlike visibility/opacity, display is never written by the motion engine.
   Failed absolute artwork must stay hidden, even if its entrance is in flight. */
.campaign-art img[data-artwork-failed="true"] {
  display: none;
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
  filter: drop-shadow(2px 5px 3px var(--hero-campaign-pack-shadow));
}
.campaign-ingredient--ice {
  background-size: 200% 200%;
  clip-path: none;
  filter: drop-shadow(2px 6px 4px var(--hero-campaign-ice-shadow));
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
}
.campaign-droplet {
  position: absolute;
  left: var(--drop-x);
  top: var(--drop-y);
  width: clamp(3px, var(--drop-size), 8px);
  aspect-ratio: 0.62;
  border-radius: 51% 51% 58% 58%;
  background:
    radial-gradient(
      ellipse at 32% 18%,
      var(--hero-campaign-ink-white) 0%,
      var(--hero-campaign-drop-highlight) 10%,
      transparent 37%
    ),
    radial-gradient(ellipse at 55% 74%, var(--hero-campaign-drop-tint), var(--hero-campaign-drop-mid) 47%, var(--hero-campaign-drop-edge) 85%);
  box-shadow:
    inset 0 -1px 1px var(--hero-campaign-drop-inset),
    0 1px 2px var(--hero-campaign-drop-shadow);
  animation: campaign-condensation-fall var(--drop-duration) var(--drop-delay)
    linear infinite;
}
.campaign-droplet::before {
  content: "";
  position: absolute;
  width: 32%;
  height: 170%;
  left: 34%;
  bottom: 72%;
  border-radius: 100%;
  background: linear-gradient(transparent, var(--hero-campaign-drop-trail-mid) 74%, var(--hero-campaign-drop-trail-end));
}
@keyframes campaign-condensation-fall {
  0%,
  10% {
    transform: translateY(0) scale(0.65);
    opacity: 0;
  }
  20% {
    opacity: 0.9;
  }
  72% {
    opacity: 0.95;
  }
  88%,
  100% {
    transform: translateY(var(--drop-travel)) scale(0.88, 1.18);
    opacity: 0;
  }
}

.campaign-navigation {
  position: absolute;
  right: max(
    var(--commerce-page-gutter, clamp(18px, 3vw, 56px)),
    calc(
      (100% - var(--container-max-width, 1920px)) / 2 +
        var(--commerce-page-gutter, clamp(18px, 3vw, 56px))
    )
  );
  bottom: 16px;
  z-index: 6;
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--hero-campaign-ink-white);
}
.campaign-pagination {
  display: flex;
  align-items: center;
  gap: 0;
  padding: 2px 4px;
  border-radius: 40px;
  background: var(--hero-campaign-nav-bg);
  border: 1px solid var(--hero-campaign-nav-border);
  -webkit-backdrop-filter: blur(7px);
  backdrop-filter: blur(7px);
}
.campaign-navigation button {
  display: grid;
  place-items: center;
  background: transparent;
  border: 0;
  color: var(--hero-campaign-ink-white);
  cursor: pointer;
  border-radius: 50%;
  transition:
    background 0.2s,
    opacity 0.2s;
}
.campaign-arrow,
.campaign-pause {
  width: 44px;
  height: 44px;
}
.campaign-pause {
  background: var(--hero-campaign-nav-bg) !important;
  border: 1px solid var(--hero-campaign-nav-border) !important;
  opacity: 0.85;
  -webkit-backdrop-filter: blur(7px);
  backdrop-filter: blur(7px);
}
.campaign-dot {
  width: 40px;
  height: 44px;
}
.campaign-counter {
  display: none;
}
.campaign-dot span {
  display: block;
  width: 9px;
  height: 9px;
  background: transparent;
  border: 1.5px solid var(--hero-campaign-dot-border);
  border-radius: 50%;
  transition:
    background 0.2s,
    scale 0.2s;
}
.campaign-dot.is-active span {
  background: var(--hero-campaign-ink-white);
  border-color: var(--hero-campaign-ink-white);
  scale: 1.2;
}
.campaign-banner[data-theme="break"] .campaign-pagination,
.campaign-banner[data-theme="break"] .campaign-pause {
  background: color-mix(
    in srgb,
    var(--commerce-ink) 64%,
    transparent
  ) !important;
  border-color: color-mix(
    in srgb,
    var(--commerce-paper) 42%,
    transparent
  ) !important;
}
@media (hover: hover) and (pointer: fine) {
  .campaign-navigation button:hover {
    background: var(--hero-campaign-nav-hover);
  }
}
.campaign-hero button:focus-visible {
  outline: 2px solid var(--hero-campaign-ink-white);
  outline-offset: 3px;
}
[data-motion-paused="true"] .campaign-droplet {
  animation-play-state: paused;
}
@media (min-width: 768px) and (max-width: 1050px) {
  .campaign-banner {
    min-height: 420px;
    padding: 20px var(--commerce-page-gutter, 24px) 56px;
    grid-template-columns: 42% 58%;
  }
  .campaign-copy {
    padding: 12px 0;
    gap: 16px;
  }
  .campaign-navigation {
    right: var(--commerce-page-gutter, 24px);
    bottom: 12px;
  }
}
@media (min-width: 960px) {
  .campaign-banner {
    --campaign-inset: max(
      var(--commerce-page-gutter),
      calc((100% - var(--commerce-masthead-width)) / 2)
    );
    padding-inline: var(--campaign-inset);
    grid-template-columns: minmax(0, 43fr) minmax(0, 57fr);
    gap: clamp(12px, 1.4vw, 22px);
  }
  .campaign-navigation {
    right: var(--campaign-inset);
  }
}
@media (max-width: 767px) {
  #hero-section.campaign-hero {
    padding: 0;
  }
  .campaign-banner {
    grid-template-columns: 1fr;
    border-radius: 0;
    min-height: 0;
    padding: 12px var(--commerce-page-gutter, 14px) 48px;
    gap: 2px;
    background: linear-gradient(
      165deg,
      var(--campaign-deep) 7%,
      var(--campaign-mid) 72%,
      var(--campaign-deep) 125%
    ) !important;
  }
  .campaign-banner[data-theme="break"] {
    background: linear-gradient(
      165deg,
      var(--campaign-deep) 0%,
      var(--hero-campaign-break-stop-mobile) 34%,
      var(--campaign-mid) 73%,
      var(--hero-campaign-break-end) 100%
    ) !important;
  }
  .campaign-copy {
    padding: 0;
    gap: 6px;
  }
  .campaign-series {
    font-size: 12px;
  }
  .campaign-eyebrow {
    font-size: 12px;
    margin-bottom: 8px;
  }
  .campaign-title {
    font-size: clamp(30px, 10vw, 52px);
    font-size: clamp(20px, 12.2cqi, 52px);
  }
  .campaign-description {
    margin: 6px 0 8px;
    min-block-size: 2.8em;
    max-width: 48ch;
  }
  .campaign-philosophy {
    font-size: 12px;
  }
  /* On slides 2 and 3 the backdrop turns peach and pale gold right under the CTA, so the
     slogan carries its own dark tint (masthead ink token) and stays above 4.5:1 everywhere. */
  .campaign-signature {
    align-self: flex-start;
    margin-inline-start: -9px;
    padding: 5px 9px;
    border-radius: 10px;
    background: color-mix(
      in srgb,
      var(--campaign-masthead-ink, var(--commerce-action-hover)) 88%,
      transparent
    );
  }
  .campaign-note {
    display: none;
  }
  .campaign-cta {
    min-height: 44px;
    padding: 10px 14px;
  }
  .campaign-art {
    margin-left: 0;
    width: 100%;
    aspect-ratio: 1.85;
  }
  .campaign-pack {
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .campaign-floor {
    bottom: 3%;
  }
  .campaign-glow {
    inset: -48% -35%;
  }
  .campaign-condensation {
    top: 0;
    height: 100%;
  }
  .campaign-burst {
    inset: -2% -3%;
    width: 106%;
    height: 104%;
  }
  .campaign-burst--value {
    inset: -2% -4%;
    width: 108%;
    height: 104%;
  }
  .campaign-navigation {
    right: 12px;
    bottom: 10px;
    gap: 5px;
  }
  .campaign-pagination {
    padding: 1px 3px;
  }
  .campaign-arrow,
  .campaign-pause {
    width: 44px;
    height: 44px;
  }
  .campaign-pause svg {
    width: 14px;
    height: 14px;
  }
  .campaign-arrow svg {
    width: 16px;
    height: 16px;
  }
  .campaign-pagination .campaign-dot {
    display: none;
  }
  .campaign-counter {
    display: grid;
    place-items: center;
    min-width: 34px;
    color: currentColor;
    font: 700 12px/1 var(--font-body, system-ui);
    font-variant-numeric: tabular-nums;
  }
}
@media (max-width: 359px) {
  .campaign-copy {
    padding-inline: 0;
  }
}
@media (max-width: 359px) and (max-height: 650px) {
  .campaign-banner {
    padding-bottom: 43px;
  }
  .campaign-art {
    aspect-ratio: 2;
  }
}
@media (prefers-reduced-motion: reduce) {
  .campaign-droplet {
    animation: none;
    opacity: 0.75;
  }
  .campaign-hero button,
  .campaign-cta svg {
    transition: none;
  }
}

/* === Option 3A: Knockout Tape Typography & Per-Slide Flavor Palette === */
#hero-section.campaign-hero {
  --hero-ko-bg: color-mix(
    in srgb,
    var(--campaign-deep) 78%,
    var(--commerce-ink)
  );
  --hero-ko-text: var(--campaign-accent);
  --hero-ko-border: var(--campaign-accent);
  --hero-ko-shadow: var(--campaign-accent);
  --hero-eyebrow-bg: var(--campaign-muted);
  --hero-eyebrow-text: var(--campaign-deep);
  --hero-eyebrow-shadow: color-mix(
    in srgb,
    var(--campaign-deep) 65%,
    var(--commerce-ink)
  );
  --hero-pill-bg: color-mix(in srgb, var(--campaign-deep) 56%, transparent);
  --hero-pill-border: color-mix(
    in srgb,
    var(--campaign-accent) 58%,
    transparent
  );
  --hero-pill-hl-bg: var(--campaign-accent);
  --hero-pill-hl-text: color-mix(
    in srgb,
    var(--campaign-deep) 78%,
    var(--commerce-ink)
  );
}
#hero-section.campaign-hero[data-theme="value"] {
  --hero-ko-bg: color-mix(
    in srgb,
    var(--campaign-deep) 60%,
    var(--commerce-ink)
  );
  --hero-ko-text: var(--campaign-muted);
  --hero-ko-border: color-mix(
    in srgb,
    var(--campaign-accent) 72%,
    var(--campaign-light)
  );
  --hero-ko-shadow: var(--hero-ko-border);
  --hero-eyebrow-bg: var(--campaign-muted);
  --hero-eyebrow-text: var(--campaign-deep);
  --hero-eyebrow-shadow: color-mix(
    in srgb,
    var(--campaign-deep) 60%,
    var(--commerce-ink)
  );
  --hero-pill-bg: color-mix(in srgb, var(--hero-ko-bg) 56%, transparent);
  --hero-pill-border: color-mix(
    in srgb,
    var(--hero-ko-border) 58%,
    transparent
  );
  --hero-pill-hl-bg: var(--hero-ko-border);
  --hero-pill-hl-text: var(--hero-ko-bg);
}
#hero-section.campaign-hero[data-theme="break"] {
  --hero-ko-bg: color-mix(
    in srgb,
    var(--commerce-success) 74%,
    var(--commerce-ink)
  );
  --hero-ko-text: color-mix(
    in srgb,
    var(--campaign-accent) 62%,
    var(--commerce-paper)
  );
  --hero-ko-border: color-mix(
    in srgb,
    var(--campaign-accent) 78%,
    var(--commerce-paper)
  );
  --hero-ko-shadow: var(--hero-ko-border);
  --hero-eyebrow-bg: var(--commerce-paper);
  --hero-eyebrow-text: var(--hero-ko-bg);
  --hero-eyebrow-shadow: color-mix(in srgb, var(--hero-ko-bg) 52%, transparent);
  --hero-pill-bg: color-mix(in srgb, var(--hero-ko-bg) 68%, transparent);
  --hero-pill-border: color-mix(
    in srgb,
    var(--hero-ko-border) 58%,
    transparent
  );
  --hero-pill-hl-bg: var(--hero-ko-border);
  --hero-pill-hl-text: var(--hero-ko-bg);
}
#hero-section.campaign-hero[data-theme="break"] .campaign-description,
#hero-section.campaign-hero[data-theme="break"] .campaign-note {
  width: fit-content;
  padding: 5px 10px;
  border-radius: 9px;
  background: color-mix(in srgb, var(--campaign-deep) 82%, var(--commerce-ink));
}
#hero-section.campaign-hero .campaign-eyebrow {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  max-width: 100%;
  padding: 5px 11px;
  border-radius: 5px;
  background: var(--hero-eyebrow-bg);
  color: var(--hero-eyebrow-text);
  box-shadow: 3px 3px 0 var(--hero-eyebrow-shadow);
  letter-spacing: 0.1em;
  line-height: 1.25;
}
#hero-section.campaign-hero .campaign-title {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  color: var(--campaign-copy);
  line-height: 1.06;
  letter-spacing: -0.025em;
}
#hero-section.campaign-hero .campaign-title-primary {
  display: inline-block;
  color: var(--campaign-copy);
}
#hero-section.campaign-hero[data-theme="break"] .campaign-title-primary {
  text-shadow:
    0 2px 12px color-mix(in srgb, var(--commerce-ink) 44%, transparent),
    0 1px 3px color-mix(in srgb, var(--commerce-ink) 34%, transparent);
}
#hero-section.campaign-hero .campaign-accent {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  padding: 4px 18px 8px;
  border-radius: 11px;
  border: 2px solid var(--hero-ko-border);
  background: var(--hero-ko-bg);
  color: var(--hero-ko-text);
  box-shadow: 6px 6px 0 var(--hero-ko-shadow);
  transform: skewX(-5deg);
  text-shadow: none;
  margin-inline-start: 2px;
}
#hero-section.campaign-hero .campaign-accent-text {
  display: inline-block;
  transform: skewX(5deg);
}
#hero-section.campaign-hero .campaign-philosophy {
  display: inline-flex;
  align-items: center;
  flex-wrap: nowrap;
  width: fit-content;
  max-width: 100%;
  gap: 0;
  border-radius: 999px;
  overflow: hidden;
  background: var(--hero-pill-bg);
  border: 1.5px solid var(--hero-pill-border);
}
#hero-section.campaign-hero .campaign-philosophy-prefix {
  padding: 6px 10px 6px 13px;
  color: var(--campaign-muted);
  white-space: nowrap;
}
#hero-section.campaign-hero .campaign-philosophy-highlight {
  padding: 6px 13px;
  background: var(--hero-pill-hl-bg);
  color: var(--hero-pill-hl-text);
  font-weight: 900;
  white-space: nowrap;
}
#hero-section.campaign-hero[data-theme="break"] .campaign-cta {
  color: var(--hero-ko-bg);
}
/* The longer brand tape needs its existing tablet copy column, not a smaller font. */
@media (min-width: 768px) and (max-width: 959px) {
  #hero-section.campaign-hero
    .campaign-banner[data-theme="brand"]
    .campaign-accent {
    padding-inline: 9px;
  }
}
@media (max-width: 767px) {
  #hero-section.campaign-hero .campaign-eyebrow {
    padding: 4px 9px;
    box-shadow: 2px 2px 0 var(--hero-eyebrow-shadow);
  }
  #hero-section.campaign-hero .campaign-title {
    gap: 6px;
  }
  #hero-section.campaign-hero .campaign-accent {
    padding: 3px 13px 6px;
    border-radius: 8px;
    box-shadow: 4px 4px 0 var(--hero-ko-shadow);
  }
  #hero-section.campaign-hero .campaign-philosophy-prefix {
    padding: 5px 8px 5px 10px;
  }
  #hero-section.campaign-hero .campaign-philosophy-highlight {
    padding: 5px 10px;
  }
}
@media (max-width: 359px) {
  #hero-section.campaign-hero .campaign-philosophy {
    flex-wrap: wrap;
    border-radius: 12px;
  }
  #hero-section.campaign-hero .campaign-philosophy-prefix,
  #hero-section.campaign-hero .campaign-philosophy-highlight {
    flex: 1 1 auto;
    padding: 4px 8px;
  }
}
</style>
