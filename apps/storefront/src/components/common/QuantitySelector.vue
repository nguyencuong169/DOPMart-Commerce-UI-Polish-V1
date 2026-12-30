<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { LoaderCircle, Minus, Plus } from '@lucide/vue';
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
  /** Shows spinner & aria-busy strictly on the pressed side without dimming the other icon unfairly. */
  pendingSide?: Extract<CartPendingSide, 'dec' | 'inc'> | null;
  /** Visual preview quantity shown immediately before server acknowledgement. */
  displayValue?: number | null;
  /** Optional hook to keep keyboard focus inside the stepper when one side becomes disabled. */
  retainFocus?: boolean;
}>(), {
  min: 1,
  max: Infinity,
  label: 'Số lượng',
  pendingSide: null,
  displayValue: null,
  retainFocus: true,
});

const emit = defineEmits<{
  'update:modelValue': [value: number];
  step: [delta: number, event: MouseEvent];
}>();

const rootRef = ref<HTMLDivElement>();
const decBtnRef = ref<HTMLButtonElement>();
const incBtnRef = ref<HTMLButtonElement>();
const lastFocusedSide = ref<'dec' | 'inc' | null>(null);

const shownQty = computed(() => props.displayValue ?? props.modelValue);
const isBusy = computed(() => props.pendingSide === 'dec' || props.pendingSide === 'inc');
const decDisabled = computed(() => Boolean(props.disabled || isBusy.value || shownQty.value <= props.min));
const incDisabled = computed(() =>
  Boolean(props.disabled || isBusy.value || props.increaseDisabled || shownQty.value >= props.max),
);
const isOptimistic = computed(() =>
  props.displayValue != null && props.displayValue !== props.modelValue,
);

function onButtonFocus(side: 'dec' | 'inc'): void {
  lastFocusedSide.value = side;
}

function onButtonBlur(event: FocusEvent): void {
  const next = event.relatedTarget as Node | null;
  if (next && rootRef.value && !rootRef.value.contains(next)) {
    lastFocusedSide.value = null;
  }
}

function change(delta: number, event: MouseEvent): void {
  if (props.disabled || isBusy.value || (delta > 0 && props.increaseDisabled)) return;
  const current = shownQty.value;
  const next = delta < 0
    ? Math.max(props.min, current + delta)
    : Math.min(props.max, Math.max(props.min, current + delta));
  if (next !== current && next >= props.min) {
    emit('update:modelValue', next);
    emit('step', delta, event);
  }
}

watch([decDisabled, incDisabled], async ([decOff, incOff]) => {
  if (!props.retainFocus || typeof document === 'undefined' || !lastFocusedSide.value) return;
  await nextTick();
  const active = document.activeElement;
  const lostToBody = !active || active === document.body || active === document.documentElement;
  const stuckOnDisabled =
    (lastFocusedSide.value === 'dec' && decOff && active === decBtnRef.value) ||
    (lastFocusedSide.value === 'inc' && incOff && active === incBtnRef.value);
  if (!lostToBody && !stuckOnDisabled) return;

  if (lastFocusedSide.value === 'inc') {
    if (!incOff) incBtnRef.value?.focus();
    else if (!decOff) decBtnRef.value?.focus();
  } else if (lastFocusedSide.value === 'dec') {
    if (!decOff) decBtnRef.value?.focus();
    else if (!incOff) incBtnRef.value?.focus();
  }
});
</script>

<template>
  <div
    ref="rootRef"
    :class="card ? 'card-qty-stepper' : 'purchase-quantity'"
    role="group"
    :aria-label="label"
    :data-pending-side="pendingSide || undefined"
  >
    <button
      ref="decBtnRef"
      type="button"
      :class="card ? 'card-qty-btn' : undefined"
      :disabled="decDisabled"
      :aria-busy="pendingSide === 'dec' ? 'true' : undefined"
      :aria-label="decreaseLabel || 'Giảm ' + label.toLowerCase()"
      @focus="onButtonFocus('dec')"
      @blur="onButtonBlur"
      @click="change(-1, $event)"
    >
      <LoaderCircle
        v-if="pendingSide === 'dec'"
        :size="15"
        class="dop-action-icon dop-qty-spinner"
        aria-hidden="true"
      />
      <Minus v-else-if="v1" :size="16" aria-hidden="true" />
      <template v-else>−</template>
    </button>
    <output
      :class="card ? 'card-qty-value' : undefined"
      :data-optimistic="isOptimistic ? 'true' : undefined"
      aria-live="polite"
    >{{ shownQty }}</output>
    <button
      ref="incBtnRef"
      type="button"
      :class="card ? 'card-qty-btn card-qty-btn--plus' : undefined"
      :disabled="incDisabled"
      :aria-busy="pendingSide === 'inc' ? 'true' : undefined"
      :aria-label="increaseLabel || 'Tăng ' + label.toLowerCase()"
      :title="increaseTitle"
      :data-market-pick="marketPick || undefined"
      @focus="onButtonFocus('inc')"
      @blur="onButtonBlur"
      @click="change(1, $event)"
    >
      <LoaderCircle
        v-if="pendingSide === 'inc'"
        :size="15"
        class="dop-action-icon dop-qty-spinner"
        aria-hidden="true"
      />
      <Plus v-else-if="v1" :size="16" aria-hidden="true" />
      <template v-else>+</template>
    </button>
  </div>
</template>
