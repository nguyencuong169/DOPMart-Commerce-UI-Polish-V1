<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { Check, LoaderCircle, Minus, Plus, ShoppingCart } from '@lucide/vue';
import type { CartPendingSide } from '../../composables/useCartActionScope';
import type { AsyncActionPhase } from '../../composables/useAsyncAction';
import DopAsyncButton from './DopAsyncButton.vue';

const props = withDefaults(defineProps<{
  mode: 'add' | 'stepper' | 'summary' | 'unavailable';
  productName: string;
  quantity: number;
  optimisticQty?: number | null;
  max?: number;
  min?: number;
  disabled?: boolean;
  increaseDisabled?: boolean;
  busy?: boolean;
  pendingSide?: CartPendingSide;
  confirmed?: boolean;
  disabledReason?: string;
  addLabel?: string;
  addCaption?: string;
  summaryText?: string;
  summaryFull?: string;
  hasUnits?: boolean;
  smartMulti?: boolean;
  unitBadgeCount?: number;
  forGroup?: boolean;
  marketPick?: boolean;
  stagePlusIcon?: boolean;
  expanded?: boolean;
  variant?: 'card' | 'inline' | 'rail';
}>(), {
  max: Infinity,
  min: 0,
  busy: false,
  pendingSide: null,
  confirmed: false,
  addLabel: 'Thêm vào giỏ',
  variant: 'card',
});

const emit = defineEmits<{
  add: [event: MouseEvent];
  step: [delta: number, event: MouseEvent];
  openUnits: [event: MouseEvent];
}>();

defineSlots<{ 'add-icon'?(): unknown }>();

const rootEl = ref<HTMLDivElement>();
const summaryBtnEl = ref<HTMLButtonElement>();
const decBtnEl = ref<HTMLButtonElement>();
const actionBtnEl = ref<HTMLButtonElement>();
const inlineBtnRef = ref<{ focus: (options?: FocusOptions) => void }>();

const keyboardTriggered = ref(false);

const isExpanded = computed(() => props.mode === 'stepper');
const effectiveQty = computed(() => props.optimisticQty ?? props.quantity);
const isOptimistic = computed(() => props.optimisticQty != null && props.optimisticQty !== props.quantity);

const isAdding = computed(() => props.pendingSide === 'add' || (props.busy && props.mode === 'add'));
const isDecPending = computed(() => props.pendingSide === 'dec');
const isIncPending = computed(() => props.pendingSide === 'inc');
const isStepBusy = computed(() => isDecPending.value || isIncPending.value);

const isUnavailable = computed(() => props.mode === 'unavailable' || Boolean(props.disabledReason));
const isAddDisabled = computed(() => Boolean(props.disabled || isUnavailable.value || isAdding.value));
const isDecDisabled = computed(() => Boolean(props.disabled || isStepBusy.value || effectiveQty.value <= props.min));
const isIncDisabled = computed(() =>
  Boolean(props.disabled || isStepBusy.value || props.increaseDisabled || effectiveQty.value >= props.max),
);
const isPrimaryActionDisabled = computed(() =>
  isExpanded.value ? isIncDisabled.value : isAddDisabled.value,
);

const inlinePhase = computed<AsyncActionPhase>(() => {
  if (isAdding.value) return 'pending';
  if (props.confirmed) return 'success';
  return 'idle';
});

const inlineLabel = computed(() => {
  if (isAdding.value) return 'Đang thêm…';
  if (props.confirmed) return 'Đã thêm';
  return props.addLabel;
});

const inlinePhaseLabels = computed<Partial<Record<AsyncActionPhase, string>>>(() => ({
  idle: props.addLabel,
  pending: 'Đang thêm…',
  success: 'Đã thêm',
}));

const resolvedAddAriaLabel = computed(() => {
  if (props.disabledReason) return `${props.productName}: ${props.disabledReason}`;
  if (props.forGroup) return `Thêm ${props.productName} vào giỏ nhóm`;
  return `${props.addLabel} ${props.productName}`;
});

const resolvedActionAriaLabel = computed(() =>
  isExpanded.value
    ? `Tăng số lượng ${props.productName}`
    : resolvedAddAriaLabel.value,
);

const liveMessage = computed(() => {
  if (isAdding.value) return `Đang thêm ${props.productName}`;
  if (props.confirmed) return `Đã thêm ${props.productName}`;
  if (isIncPending.value) return `Đang tăng số lượng ${props.productName}`;
  if (isDecPending.value) return `Đang giảm số lượng ${props.productName}`;
  return '';
});

function focusControl(options?: FocusOptions): void {
  if (props.mode === 'summary') {
    summaryBtnEl.value?.focus(options);
    return;
  }
  if (props.variant === 'inline' && !isExpanded.value) {
    inlineBtnRef.value?.focus(options);
    return;
  }
  if (isExpanded.value && isIncDisabled.value && !isDecDisabled.value) {
    decBtnEl.value?.focus(options);
    return;
  }
  actionBtnEl.value?.focus(options);
}

defineExpose({ focus: focusControl });

watch(
  () => props.mode,
  (nextMode, prevMode) => {
    if (keyboardTriggered.value && prevMode !== nextMode) {
      keyboardTriggered.value = false;
      void nextTick(() => focusControl());
    }
  },
);

function onPrimaryActionClick(event: MouseEvent): void {
  if (isPrimaryActionDisabled.value) {
    event.preventDefault();
    return;
  }
  keyboardTriggered.value = event.detail === 0;
  if (isExpanded.value) {
    emit('step', 1, event);
  } else {
    emit('add', event);
  }
}

function onDecClick(event: MouseEvent): void {
  if (!isExpanded.value || isDecDisabled.value) {
    event.preventDefault();
    return;
  }
  keyboardTriggered.value = event.detail === 0;
  emit('step', -1, event);
}

function onInlineAddClick(event: MouseEvent): void {
  if (isAddDisabled.value) {
    event.preventDefault();
    return;
  }
  keyboardTriggered.value = event.detail === 0;
  emit('add', event);
}

function onOpenUnits(event: MouseEvent): void {
  if (props.disabled || props.busy) {
    event.preventDefault();
    return;
  }
  keyboardTriggered.value = event.detail === 0;
  emit('openUnits', event);
}
</script>

<template>
  <div
    ref="rootEl"
    class="smart-cart-control"
    :class="[
      `smart-cart-control--${variant}`,
      { 'smart-cart-control--multi': smartMulti },
    ]"
    :data-mode="mode"
  >
    <button
      v-if="mode === 'summary'"
      ref="summaryBtnEl"
      type="button"
      class="card-unit-summary smart-cart-slot"
      :aria-expanded="expanded"
      :aria-label="summaryFull || summaryText || `Chọn quy cách ${productName}`"
      :aria-busy="busy ? 'true' : undefined"
      :disabled="disabled || busy"
      @click="onOpenUnits"
    >
      <span>{{ summaryText || `${effectiveQty} trong giỏ` }}</span>
    </button>

    <DopAsyncButton
      v-else-if="variant === 'inline' && !isExpanded"
      ref="inlineBtnRef"
      class="purchase-btn btn-primary smart-cart-slot"
      variant="primary"
      icon="cart"
      lock-width
      live
      :phase="inlinePhase"
      :label="inlineLabel"
      :phase-labels="inlinePhaseLabels"
      :disabled="isAddDisabled"
      :title="disabledReason || undefined"
      :aria-label="resolvedAddAriaLabel"
      @click="onInlineAddClick"
    />

    <div
      v-else
      class="smart-cart-pill smart-cart-slot"
      :class="{
        'smart-cart-pill--expanded': isExpanded,
        'smart-cart-pill--confirmed': !isExpanded && confirmed && !isAdding,
        'smart-cart-pill--unavailable': !isExpanded && isUnavailable,
        'smart-cart-pill--caption': !isExpanded && Boolean(addCaption),
        'market-card-add': marketPick,
        'pdp25-mobile-add': variant === 'rail',
      }"
      :data-pending-side="isStepBusy ? pendingSide : undefined"
      role="group"
      :aria-label="forGroup ? `Số lượng ${productName} trong giỏ nhóm` : `Số lượng ${productName} trong giỏ`"
    >
      <div class="smart-cart-pill-left" :aria-hidden="!isExpanded || undefined">
        <button
          ref="decBtnEl"
          type="button"
          class="smart-cart-pill-btn smart-cart-pill-dec card-qty-btn"
          :tabindex="isExpanded ? 0 : -1"
          :disabled="!isExpanded || isDecDisabled"
          :aria-busy="isDecPending ? 'true' : undefined"
          :aria-label="`Giảm số lượng ${productName}`"
          @click="onDecClick"
        >
          <LoaderCircle
            v-if="isDecPending"
            :size="15"
            class="dop-action-icon smart-cart-spinner"
            aria-hidden="true"
          />
          <Minus v-else :size="15" aria-hidden="true" />
        </button>
        <output
          class="smart-cart-pill-qty card-qty-value"
          :data-optimistic="isOptimistic ? 'true' : undefined"
          aria-live="polite"
        >{{ effectiveQty }}</output>
      </div>

      <button
        ref="actionBtnEl"
        type="button"
        class="smart-cart-pill-btn smart-cart-pill-action card-qty-btn--plus"
        :disabled="isPrimaryActionDisabled"
        :aria-busy="(isAdding || isIncPending) ? 'true' : undefined"
        :aria-label="resolvedActionAriaLabel"
        :title="!isExpanded && disabledReason ? disabledReason : undefined"
        @click="onPrimaryActionClick"
      >
        <LoaderCircle
          v-if="isAdding || isIncPending"
          :size="18"
          class="dop-action-icon smart-cart-spinner"
          aria-hidden="true"
        />
        <Plus v-else-if="isExpanded" :size="16" aria-hidden="true" />
        <Check v-else-if="confirmed" :size="18" aria-hidden="true" />
        <slot v-else-if="$slots['add-icon']" name="add-icon" />
        <Plus v-else-if="stagePlusIcon" :size="18" aria-hidden="true" />
        <ShoppingCart v-else :size="18" aria-hidden="true" />
        <span v-if="!isExpanded && addCaption" class="add-caption">{{ addCaption }}</span>
        <span v-if="!isExpanded && hasUnits && unitBadgeCount" class="smart-cart-unit-badge" aria-hidden="true">
          {{ unitBadgeCount }}
        </span>
      </button>
    </div>

    <span
      v-if="variant !== 'inline' || isExpanded"
      class="dop-field-sr-only"
      role="status"
      aria-live="polite"
    >{{ liveMessage }}</span>
  </div>
</template>
