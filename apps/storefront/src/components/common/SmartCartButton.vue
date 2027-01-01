<script setup lang="ts">
import { computed, nextTick, ref, watch, type ComponentPublicInstance, type FunctionalComponent } from 'vue';
import { Check, ChevronDown, LoaderCircle, Plus, ShoppingCart } from '@lucide/vue';
import type { CartPendingSide } from '../../composables/useCartActionScope';
import DopAsyncButton from './DopAsyncButton.vue';
import QuantitySelector from './QuantitySelector.vue';

defineOptions({ inheritAttrs: false });
const v1 = typeof __STOREFRONT_DESIGN__ === 'undefined' || __STOREFRONT_DESIGN__ === 'v1';
const PassThrough: FunctionalComponent = (_, { slots }) => slots.default?.();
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
  basketLock?: boolean;
  quietGuard?: boolean;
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
  quantityLabel?: string;
  addTitle?: string;
}>(), {
  max: Infinity, min: 0, busy: false, pendingSide: null, confirmed: false,
  addLabel: 'Thêm vào giỏ', variant: 'card',
});
const emit = defineEmits<{
  add: [event: MouseEvent]; step: [delta: number, event: MouseEvent]; openUnits: [event: MouseEvent];
}>();
defineSlots<{ 'add-icon'?(): unknown }>();
const root = ref<HTMLElement>();
function bindRoot(value: Element | ComponentPublicInstance | null) {
  const element = value && '$el' in value ? value.$el : value;
  root.value = element instanceof HTMLElement ? element : undefined;
}
const side = computed(() => props.pendingSide === 'dec' || props.pendingSide === 'inc' ? props.pendingSide : null);
const locked = computed(() => props.disabled || props.busy || props.mode === 'unavailable');
const caption = computed(() => props.busy ? 'Đang thêm…' : props.confirmed ? 'Đã thêm' : props.disabledReason || props.addCaption || props.addLabel);
const qtyLabel = computed(() => props.quantityLabel ?? ('Số lượng ' + props.productName + ' trong giỏ'));
const summaryName = computed(() => 'Trong giỏ: ' + (props.summaryFull || props.summaryText || '') + '. Chỉnh quy cách cho ' + props.productName);
const label = computed(() => !v1 && props.busy ? props.addLabel : props.disabledReason ? props.disabledReason + ': ' + props.productName : props.addLabel);
const inlinePhase = computed(() => props.busy ? 'pending' : props.confirmed ? 'success' : 'idle');
let keyboardIntent: 'add' | 'inc' | 'dec' | null = null;

function remember(event: MouseEvent, intent: 'add' | 'inc' | 'dec') {
  if (event.detail === 0) keyboardIntent = intent;
  else keyboardIntent = null;
}
function add(event: MouseEvent) {
  if (locked.value) return;
  remember(event, 'add');
  if (props.hasUnits) emit('openUnits', event);
  else emit('add', event);
}
function step(delta: number, event: MouseEvent) {
  if (locked.value || (delta > 0 && props.increaseDisabled)) return;
  remember(event, delta > 0 ? 'inc' : 'dec');
  emit('step', delta, event);
}
function openUnits(event: MouseEvent) {
  if (locked.value) return;
  keyboardIntent = null;
  emit('openUnits', event);
}
function availableButton(preferPlus = true) {
  return (preferPlus ? root.value?.querySelector<HTMLButtonElement>('.card-qty-btn--plus:enabled, .purchase-quantity button:last-child:enabled') : undefined)
    ?? root.value?.querySelector<HTMLButtonElement>('button:enabled');
}
defineExpose({ focus: (options?: FocusOptions) => availableButton()?.focus(options) });
watch([() => props.mode, () => props.quantity, () => props.busy, () => props.disabled], async () => {
  if (!keyboardIntent) return;
  await nextTick();
  if (!root.value?.isConnected || locked.value) return;
  const active = document.activeElement;
  // Do not pull focus back if the user moved to a different control/dialog.
  if (active !== document.body && !root.value.contains(active)) { keyboardIntent = null; return; }
  if (active instanceof HTMLButtonElement && root.value.contains(active) && !active.disabled) { keyboardIntent = null; return; }
  const target = availableButton(keyboardIntent !== 'dec');
  if (target) { target.focus({ preventScroll: true }); keyboardIntent = null; }
}, { flush: 'post' });
const inlinePhaseLabels = computed(() => ({ idle: props.addCaption || props.addLabel, pending: 'Đang thêm…', success: 'Đã thêm' }));
</script>

<template>
  <component :is="v1 ? 'div' : PassThrough" :ref="v1 ? bindRoot : undefined"
    :class="v1 ? 'smart-cart-control' : undefined" :data-smart-cart-mode="v1 ? mode : undefined" :data-smart-cart-variant="v1 ? variant : undefined"
    :data-basket-lock="v1 && basketLock && (!increaseDisabled || quietGuard) || undefined">
    <button v-if="mode === 'summary'" v-bind="$attrs" type="button" class="card-unit-summary smart-cart-slot"
      :class="{ 'btn-primary': v1 }"
      :aria-label="summaryName" :title="summaryFull" :aria-expanded="expanded" :disabled="locked" :aria-busy="busy || undefined" @click="openUnits">
      <span>{{ summaryText }}</span><ChevronDown :size="14" aria-hidden="true" />
    </button>
    <QuantitySelector v-else-if="mode === 'stepper'" v-bind="$attrs" :card="variant === 'card'"
      :model-value="quantity" :display-value="optimisticQty" :min="min" :max="max"
      :label="qtyLabel" :decrease-label="variant==='card' ? (quantity===1 ? 'Xóa '+productName+' khỏi giỏ' : 'Giảm số lượng '+productName) : undefined"
      :increase-label="variant==='card' ? 'Tăng số lượng '+productName+(disabledReason ? ' — '+disabledReason : '') : undefined" :increase-title="disabledReason || undefined"
      :pending-side="side" :basket-lock="basketLock" :quiet-increase-lock="quietGuard" :disabled="disabled || (busy && !side)" :increase-disabled="increaseDisabled"
      :market-pick="marketPick" :aria-busy="busy || undefined" @step="step" />
    <DopAsyncButton v-else-if="variant === 'inline'" v-bind="$attrs" class="purchase-btn purchase-btn-primary btn-primary"
      icon="cart" :label="caption" :phase="inlinePhase" :phase-labels="inlinePhaseLabels"
      :disabled="locked" lock-width live @click="add" />
    <button v-else v-bind="$attrs" type="button" class="cart-add-btn smart-cart-slot"
      :class="{ 'btn-primary': v1 && (variant !== 'rail' || forGroup), 'btn-secondary': v1 && variant === 'rail' && !forGroup, added:confirmed, 'has-units':hasUnits, 'has-unit-cart':!smartMulti&&hasUnits&&quantity>0, 'market-card-add':marketPick,
        'purchase-btn purchase-btn-outline pdp25-mobile-add':variant==='rail' }"
      :data-market-pick="marketPick || undefined" :aria-label="label" :title="addTitle || disabledReason || addCaption || addLabel"
      :aria-expanded="hasUnits ? expanded : undefined" :disabled="locked" :aria-busy="busy || undefined" @click="add">
      <LoaderCircle v-if="busy" class="commerce214-spinner" :size="variant==='rail'?20:17" aria-hidden="true"/>
      <span v-if="!busy && disabledReason && variant === 'card' && !quietGuard" class="market-card-state card-action-state">{{ disabledReason }}</span>
      <Check v-else-if="!busy && confirmed" :size="17" aria-hidden="true"/>
      <slot v-else-if="!busy || (v1 && variant === 'card')" name="add-icon"><Plus v-if="stagePlusIcon" class="cart-add-cart-icon" :size="19" aria-hidden="true" /><ShoppingCart v-else class="cart-add-cart-icon" :size="variant==='rail'?20:18" aria-hidden="true"/></slot>
      <span v-if="!smartMulti && hasUnits && (unitBadgeCount ?? 0)>0 && !busy && !confirmed" class="cart-unit-badge-count" aria-hidden="true">{{unitBadgeCount}}</span>
      <span v-if="!v1 && marketPick && !disabledReason && quantity>0" class="sr-only">Trong giỏ · {{quantity}}</span>
    </button>
    <span v-if="v1" class="dop-field-sr-only" role="status" aria-live="polite">{{ busy ? (side==='inc' || side==='dec' ? 'Đang cập nhật số lượng' : 'Đang thêm…') : confirmed ? 'Đã thêm' : disabledReason || '' }}</span>
  </component>
</template>
