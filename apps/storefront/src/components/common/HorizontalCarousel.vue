<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { ChevronLeft, ChevronRight } from '@lucide/vue';

withDefaults(
  defineProps<{
    label: string;
    trackId?: string;
    trackClass?: string;
    itemVariant?: 'category' | 'product';
  }>(),
  {
    itemVariant: 'product',
  },
);

const track = ref<HTMLElement | null>(null);
const canPrev = ref(false);
const canNext = ref(false);
const dragging = ref(false);

let pointerDown = false;
let pointerId = -1;
let startX = 0;
let startScrollLeft = 0;
let moved = false;
let suppressNextClick = false;
let resizeObserver: ResizeObserver | null = null;
let mutationObserver: MutationObserver | null = null;

function updateScrollState() {
  const el = track.value;
  if (!el) return;
  const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
  canPrev.value = el.scrollLeft > 12;
  canNext.value = maxScroll - el.scrollLeft > 12;
}

function stepBy(direction: -1 | 1) {
  const el = track.value;
  if (!el) return;
  const firstItem = el.firstElementChild as HTMLElement | null;
  const styles = getComputedStyle(el);
  const gap = parseFloat(styles.columnGap || styles.gap || '14') || 14;
  const cardSpan = firstItem ? firstItem.getBoundingClientRect().width + gap : el.clientWidth * 0.75;
  const visibleCount = Math.max(1, Math.floor((el.clientWidth + gap) / cardSpan));
  const step = Math.max(cardSpan, cardSpan * Math.min(2, visibleCount));
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollBy({ left: direction * step, behavior: reduced ? 'auto' : 'smooth' });
}

function onPointerDown(event: PointerEvent) {
  // Let native touch scrolling handle touch pointers smoothly; enable drag-swipe for mouse.
  if (event.pointerType !== 'mouse' || event.button !== 0) return;
  const el = track.value;
  if (!el || el.scrollWidth <= el.clientWidth + 2) return;
  pointerDown = true;
  pointerId = event.pointerId;
  startX = event.clientX;
  startScrollLeft = el.scrollLeft;
  moved = false;
}

function onPointerMove(event: PointerEvent) {
  if (!pointerDown || event.pointerId !== pointerId) return;
  const el = track.value;
  if (!el) return;
  const delta = event.clientX - startX;
  if (!moved && Math.abs(delta) > 6) {
    moved = true;
    dragging.value = true;
    el.setPointerCapture?.(pointerId);
  }
  if (moved) {
    event.preventDefault();
    el.scrollLeft = startScrollLeft - delta;
  }
}

function endPointerDrag(event: PointerEvent) {
  if (!pointerDown || event.pointerId !== pointerId) return;
  const el = track.value;
  if (moved) {
    suppressNextClick = true;
    window.setTimeout(() => {
      suppressNextClick = false;
    }, 80);
  }
  if (el?.hasPointerCapture?.(pointerId)) {
    el.releasePointerCapture(pointerId);
  }
  pointerDown = false;
  pointerId = -1;
  moved = false;
  dragging.value = false;
}

function onClickCapture(event: MouseEvent) {
  if (!suppressNextClick) return;
  event.preventDefault();
  event.stopPropagation();
  suppressNextClick = false;
}

onMounted(() => {
  const el = track.value;
  if (!el) return;
  updateScrollState();
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(updateScrollState);
    resizeObserver.observe(el);
  }
  if (typeof MutationObserver !== 'undefined') {
    mutationObserver = new MutationObserver(updateScrollState);
    mutationObserver.observe(el, { childList: true });
  }
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  mutationObserver?.disconnect();
});
</script>

<template>
  <div
    class="dop-carousel"
    :class="[`dop-carousel--${itemVariant}`, { 'is-dragging': dragging }]"
    role="region"
    :aria-label="label"
  >
    <button
      v-show="canPrev"
      type="button"
      class="dop-carousel-nav dop-carousel-nav--prev"
      aria-label="Cuộn sang trái"
      @click="stepBy(-1)"
    >
      <ChevronLeft :size="18" aria-hidden="true" />
    </button>

    <div
      :id="trackId"
      ref="track"
      class="dop-carousel-track"
      :class="trackClass"
      @scroll.passive="updateScrollState"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="endPointerDrag"
      @pointercancel="endPointerDrag"
      @click.capture="onClickCapture"
    >
      <slot />
    </div>

    <button
      v-show="canNext"
      type="button"
      class="dop-carousel-nav dop-carousel-nav--next"
      aria-label="Cuộn sang phải"
      @click="stepBy(1)"
    >
      <ChevronRight :size="18" aria-hidden="true" />
    </button>
  </div>
</template>

<style scoped>
.dop-carousel {
  position: relative;
  width: 100%;
  min-width: 0;
  --carousel-cols: 2;
  --carousel-gap: 10px;
}

.dop-carousel--category {
  --carousel-cols: 2.35;
}

@media (min-width: 640px) {
  .dop-carousel {
    --carousel-cols: 4;
    --carousel-gap: 12px;
  }
}

@media (min-width: 960px) {
  .dop-carousel {
    --carousel-cols: 5;
    --carousel-gap: 14px;
  }
}

@media (min-width: 1280px) {
  .dop-carousel {
    --carousel-cols: 6;
    --carousel-gap: 16px;
  }
}

@media (min-width: 1280px) {
  .dop-carousel--category {
    --carousel-cols: 7;
    --carousel-gap: 16px;
  }
}

.dop-carousel-track {
  display: flex;
  flex-direction: row;
  flex-wrap: nowrap;
  align-items: stretch;
  gap: var(--carousel-gap);
  overflow-x: auto;
  overflow-y: visible;
  scroll-snap-type: x proximity;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior-x: contain;
  padding: 2px 2px 12px;
  margin: -2px -2px -2px;
  cursor: grab;
  user-select: none;
  scrollbar-width: none;
}

.dop-carousel-track::-webkit-scrollbar {
  display: none;
}

.dop-carousel.is-dragging .dop-carousel-track {
  cursor: grabbing;
  scroll-snap-type: none;
}

.dop-carousel-track > :deep(*) {
  flex: 0 0 calc((100% - (var(--carousel-cols) - 1) * var(--carousel-gap)) / var(--carousel-cols));
  width: calc((100% - (var(--carousel-cols) - 1) * var(--carousel-gap)) / var(--carousel-cols));
  min-width: 0;
  max-width: none;
  scroll-snap-align: start;
}

.dop-carousel-nav {
  position: absolute;
  top: calc(50% - 6px);
  transform: translateY(-50%);
  z-index: 4;
  width: 40px;
  height: 40px;
  border-radius: 9999px;
  border: 1px solid var(--commerce-line);
  background: color-mix(in srgb, var(--commerce-paper) 94%, transparent);
  color: var(--commerce-ink);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: 0 6px 16px color-mix(in srgb, var(--commerce-ink) 12%, transparent);
  transition: background-color 150ms ease, color 150ms ease, border-color 150ms ease, transform 150ms ease;
}

.dop-carousel-nav:hover {
  background: var(--commerce-action);
  border-color: var(--commerce-action);
  color: var(--commerce-paper);
}

.dop-carousel-nav:focus-visible {
  outline: 2px solid var(--commerce-focus);
  outline-offset: 2px;
}

.dop-carousel-nav--prev {
  left: -14px;
}

.dop-carousel-nav--next {
  right: -14px;
}

@media (pointer: coarse) {
  .dop-carousel-nav {
    width: 44px;
    height: 44px;
  }
}

@media (max-width: 767px) {
  .dop-carousel-nav {
    display: none;
  }
  .dop-carousel-track {
    cursor: auto;
    padding-bottom: 10px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .dop-carousel-nav {
    transition: none;
  }
}
</style>
