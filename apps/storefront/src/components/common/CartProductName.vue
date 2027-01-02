<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch, useId } from 'vue';
import { ArrowLeftRight, Square } from '@lucide/vue';
import { RouterLink, type RouteLocationRaw } from 'vue-router';

const props = defineProps<{ name: string; to: RouteLocationRaw; accessibleName?: string }>();
const root = ref<HTMLElement>();
const frame = ref<HTMLElement>();
const text = ref<HTMLElement>();
const overflows = ref(false);
const isPlaying = ref(false);
const isExpanded = ref(false);
const fullNameId = useId();
let observer: ResizeObserver | undefined;
let motionPreference: MediaQueryList | undefined;
let animation: Animation | undefined;
let triggeredBy: 'hover' | 'button' | undefined;

function stop() {
  animation?.cancel();
  animation = undefined;
  triggeredBy = undefined;
  isPlaying.value = false;
}

function measure() {
  if (!root.value || !text.value) return;
  // Measure against the entire row so the toggle itself never creates overflow.
  const clipped = text.value.getBoundingClientRect().width > root.value.clientWidth + 0.5;
  if (clipped !== overflows.value || !clipped) stop();
  overflows.value = clipped;
  if (!clipped) isExpanded.value = false;
}

function play(source: 'hover' | 'button') {
  const element = text.value;
  if (!overflows.value || !frame.value || !element || isPlaying.value || isExpanded.value) return;
  if (motionPreference?.matches || !element.animate) {
    if (source === 'button') isExpanded.value = true;
    return;
  }
  const travel = Math.ceil(element.getBoundingClientRect().width - frame.value.clientWidth);
  if (travel <= 1) return;
  const startHold = 380;
  const travelTime = Math.max(650, travel / 42 * 1000);
  const total = startHold + travelTime + 1050;
  const start = 'translateX(0px)';
  const end = `translateX(-${travel}px)`;
  triggeredBy = source;
  isPlaying.value = true;
  const run = element.animate([
    { transform: start, offset: 0 },
    { transform: start, offset: startHold / total },
    { transform: end, offset: (startHold + travelTime) / total },
    { transform: end, offset: 1 },
  ], { duration: total, easing: 'linear' });
  animation = run;
  run.onfinish = () => { if (animation === run) stop(); };
}

function toggle() {
  if (isExpanded.value) isExpanded.value = false;
  else if (isPlaying.value) stop();
  else play('button');
}

function escape(event: KeyboardEvent) {
  if (!isPlaying.value && !isExpanded.value) return;
  event.stopPropagation();
  stop();
  isExpanded.value = false;
}

onMounted(() => {
  motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  motionPreference.addEventListener('change', stop);
  observer = new ResizeObserver(() => {
    if (isPlaying.value) stop();
    measure();
  });
  if (root.value) observer.observe(root.value);
  if (text.value) observer.observe(text.value);
  measure();
});
watch(() => props.name, () => {
  stop();
  isExpanded.value = false;
  measure();
}, { flush: 'post' });
onUnmounted(() => {
  observer?.disconnect();
  motionPreference?.removeEventListener('change', stop);
  stop();
});
</script>

<template>
  <div ref="root" class="cart-line-name" :class="{ 'is-long': overflows, 'is-playing': isPlaying }" @keydown.esc="escape">
    <RouterLink
      :to="to"
      :aria-label="accessibleName"
      class="cart25-product-name"
      @pointerenter="(event: PointerEvent) => { if (event.pointerType === 'mouse') play('hover'); }"
      @pointerleave="() => { if (triggeredBy === 'hover') stop(); }"
    >
      <span ref="frame" class="cart-line-name__frame"><span ref="text" class="cart-line-name__text">{{ name }}</span></span>
    </RouterLink>
    <button
      v-if="overflows"
      type="button"
      class="cart-line-name__toggle"
      :aria-label="isPlaying ? 'Dừng chạy tên sản phẩm' : isExpanded ? 'Ẩn tên đầy đủ' : 'Đọc tên đầy đủ'"
      :aria-expanded="isExpanded || undefined"
      :aria-controls="isExpanded ? fullNameId : undefined"
      @click="toggle"
    >
      <Square v-if="isPlaying" :size="13" aria-hidden="true" />
      <ArrowLeftRight v-else :size="15" aria-hidden="true" />
    </button>
    <span v-if="isExpanded" :id="fullNameId" class="cart-line-name__full">{{ name }}</span>
  </div>
</template>

<style scoped>
.cart-line-name {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: center;
  min-width: 0;
}
.cart-line-name.is-long {
  grid-template-columns: minmax(0, 1fr) auto;
  column-gap: 2px;
}
.cart25-product-name,
.cart-line-name__frame {
  display: block;
  min-width: 0;
}
.cart-line-name__frame {
  overflow: hidden;
  white-space: nowrap;
}
.cart-line-name:not(.is-playing).is-long .cart-line-name__frame {
  mask-image: linear-gradient(to right, currentColor calc(100% - 12px), transparent);
}
.cart-line-name__text {
  display: inline-block;
  white-space: nowrap;
}
.cart-line-name__toggle {
  display: grid;
  place-items: center;
  inline-size: 32px;
  block-size: 32px;
  padding: 0;
  color: var(--commerce-muted);
  background: transparent;
  border: 0;
  border-radius: 6px;
}
@media (max-width: 767px), (pointer: coarse) {
  .cart-line-name__toggle {
    inline-size: var(--btn-height-md);
    block-size: var(--btn-height-md);
  }
}
.cart-line-name__toggle:hover,
.cart-line-name__toggle:focus-visible { color: var(--commerce-action); }
.cart-line-name__toggle:focus-visible {
  outline: 2px solid var(--commerce-focus);
  outline-offset: -2px;
}
.cart-line-name__full {
  grid-column: 1 / -1;
  padding-block: 3px;
  color: var(--commerce-ink);
  font-size: 0.875rem;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
</style>
