<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { LoaderCircle, Minus, Plus } from '@lucide/vue';
import type { gsap } from 'gsap';
import { subscribeAsyncButtonMotion, warmAsyncButtonMotion } from '../../composables/asyncButtonMotion';
import type { CartPendingSide } from '../../composables/useCartActionScope';

const v1 = typeof __STOREFRONT_DESIGN__ === 'undefined' || __STOREFRONT_DESIGN__ === 'v1';
const props = withDefaults(defineProps<{
  modelValue: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  label?: string;
  card?: boolean;
  decreaseLabel?: string;
  increaseLabel?: string;
  increaseDisabled?: boolean;
  increaseTitle?: string;
  marketPick?: boolean;
  pendingSide?: Extract<CartPendingSide, 'dec' | 'inc'> | null;
  displayValue?: number | null;
  rollbackError?: string;
  retainFocus?: boolean;
  basketLock?: boolean;
  quietIncreaseLock?: boolean;
}>(), { min: 1, max: Infinity, label: 'Số lượng', pendingSide: null, displayValue: null, retainFocus: true });
const emit = defineEmits<{ 'update:modelValue': [value: number]; step: [delta: number, event: MouseEvent] }>();
const root = ref<HTMLElement>();
const currentNumber = ref<HTMLElement>();
const minus = ref<HTMLButtonElement>();
const plus = ref<HTMLButtonElement>();
const shownQty = computed(() => props.displayValue ?? props.modelValue);
// Keep the number node stable. Acknowledgement of an optimistic write does not replay the tick.
let unsubscribeMotion: (() => void) | undefined;
let motionEngine: typeof gsap | undefined;
let motionContext: gsap.Context | undefined;
function clearMotion() {
  motionContext?.revert();
  motionContext = undefined;
  root.value?.removeAttribute('data-quantity-motion');
}
onMounted(() => {
  if (!v1) return;
  unsubscribeMotion = subscribeAsyncButtonMotion(core => {
    clearMotion();
    motionEngine = core;
  }, false);
});
function warmQuantity() {
  if (v1) warmAsyncButtonMotion();
}
const quantityIntent = { pointerenter: warmQuantity, pointerdown: warmQuantity, focusin: warmQuantity };
if (v1) watch([shownQty, () => props.displayValue, () => props.rollbackError], ([value, optimistic, error], [oldValue, oldOptimistic]) => {
  if (value === oldValue) return;
  const element = root.value, number = currentNumber.value;
  if (!element || !number) return;
  const direction = value > oldValue ? 'up' : 'down';
  // One watcher; no second reactive render solely for direction.
  number.parentElement?.setAttribute('data-direction', direction);
  const core = motionEngine;
  if (!core) return;
  clearMotion();
  const rollback = !!error && oldOptimistic != null && optimistic == null;
  element.dataset.quantityMotion = rollback ? 'rollback' : direction;
  const context = core.context(() => {
    const timeline = core.timeline({ defaults: { ease: 'power2.out' } });
    timeline.fromTo(number, { y: value > oldValue ? -6 : 6, autoAlpha: 0.65 }, { y: 0, autoAlpha: 1, duration: 0.22 }, 0);
    if (rollback) {
      timeline.to(number, { keyframes: [
        { x: -4, duration: 0.05 }, { x: 4, duration: 0.07 }, { x: -2, duration: 0.06 }, { x: 0, duration: 0.10 },
      ] }, 0);
      timeline.fromTo(element, { '--qty-rollback-alpha': 0 }, { '--qty-rollback-alpha': 1, duration: 0.08 }, 0)
        .to(element, { '--qty-rollback-alpha': 0, duration: 0.20 }, 0.08);
    }
    timeline.set(number, { clearProps: 'transform,opacity,visibility' });
    if (rollback) timeline.set(element, { clearProps: '--qty-rollback-alpha' });
    timeline.eventCallback('onComplete', () => {
      if (motionContext !== context) return;
      element.removeAttribute('data-quantity-motion');
      element.style.removeProperty('--qty-rollback-alpha');
      motionContext = undefined;
    });
  }, element);
  motionContext = context;
}, { flush: 'post' });
onUnmounted(() => {
  unsubscribeMotion?.();
  clearMotion();
});
const isBusy = computed(() => props.pendingSide === 'dec' || props.pendingSide === 'inc');
const decBlocked = computed(() => props.disabled || props.modelValue <= props.min);
const incBlocked = computed(() => props.disabled || props.increaseDisabled || props.modelValue >= props.max);

function change(delta: number, event: MouseEvent) {
  if (props.disabled || isBusy.value || (delta > 0 && props.increaseDisabled)) return;
  if (delta > 0 && props.modelValue >= props.max) return;
  warmQuantity();
  const next = delta < 0
    ? Math.max(props.min, props.modelValue + delta)
    : Math.min(props.max, Math.max(props.min, props.modelValue + delta));
  if (next !== props.modelValue && next >= props.min) {
    emit('update:modelValue', next);
    emit('step', delta, event);
  }
}

// Only restore focus previously owned by this stepper; never steal focus
// from a user who has already moved to another control.
let lostFocus: 'dec' | 'inc' | null = null;
watch([decBlocked, incBlocked, isBusy], async () => {
  if (!v1 || !props.retainFocus || typeof document === 'undefined' || !root.value) { lostFocus = null; return; }
  const active = document.activeElement;
  if (active === minus.value) lostFocus = 'dec';
  else if (active === plus.value) lostFocus = 'inc';
  else if (active !== document.body) lostFocus = null;
  if (!lostFocus) return;
  await nextTick();
  if (!root.value?.isConnected || !lostFocus || !props.retainFocus) return;
  const current = document.activeElement;
  if (current !== document.body && current !== minus.value && current !== plus.value) { lostFocus = null; return; }
  const preferred = lostFocus === 'dec' ? minus.value : plus.value;
  if ((current === minus.value && !minus.value?.disabled) || (current === plus.value && !plus.value?.disabled)) { lostFocus = null; return; }
  const target = [preferred, lostFocus === 'dec' ? plus.value : minus.value].find(candidate => candidate && !candidate.disabled);
  if (target) {
    target.focus({ preventScroll: true });
    lostFocus = null;
  }
}, { flush: 'pre' });
</script>

<template>
  <div ref="root" v-on="v1 ? quantityIntent : {}" :class="card ? 'card-qty-stepper' : 'purchase-quantity'" role="group" :aria-label="label" :data-pending-side="pendingSide || undefined">
    <button ref="minus" type="button" :class="card ? 'card-qty-btn' : undefined" :disabled="decBlocked || isBusy"
      :aria-label="decreaseLabel || 'Giảm '+label.toLowerCase()" :aria-busy="pendingSide === 'dec' || undefined"
      :data-pending-lock="(basketLock && modelValue > min) || (isBusy && !decBlocked && pendingSide !== 'dec') ? 'true' : undefined" @click="change(-1,$event)">
      <LoaderCircle v-if="pendingSide === 'dec'" :size="15" class="dop-action-icon dop-qty-spinner" aria-hidden="true" />
      <Minus v-if="v1" :size="16" aria-hidden="true" /><template v-else-if="pendingSide !== 'dec'">−</template>
    </button>
    <output :class="card ? 'card-qty-value' : undefined" aria-live="polite"
      :data-optimistic="displayValue != null && displayValue !== modelValue ? 'true' : undefined">
      <span v-if="v1" class="qty-roll">
        <span ref="currentNumber" class="qty-current">{{ shownQty }}</span>
      </span>
      <template v-else>{{ shownQty }}</template>
    </output>
    <button ref="plus" type="button" :class="card ? 'card-qty-btn card-qty-btn--plus' : undefined" :disabled="incBlocked || isBusy"
      :aria-label="increaseLabel || 'Tăng '+label.toLowerCase()" :title="increaseTitle"
      :aria-description="v1 && incBlocked && increaseTitle && !increaseLabel?.includes(increaseTitle) ? increaseTitle : undefined" :data-market-pick="marketPick || undefined"
      :aria-busy="pendingSide === 'inc' || undefined" :data-pending-lock="(basketLock && !increaseDisabled && modelValue < max) || (quietIncreaseLock && increaseDisabled && modelValue < max) || (isBusy && !incBlocked && pendingSide !== 'inc') ? 'true' : undefined" @click="change(1,$event)">
      <LoaderCircle v-if="pendingSide === 'inc'" :size="15" class="dop-action-icon dop-qty-spinner" aria-hidden="true" />
      <Plus v-if="v1" :size="16" aria-hidden="true" /><template v-else-if="pendingSide !== 'inc'">+</template>
    </button>
  </div>
</template>
