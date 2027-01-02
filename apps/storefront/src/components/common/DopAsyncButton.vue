<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch, type FunctionalComponent } from 'vue';
import type { gsap } from 'gsap';
import { AlertCircle, ArrowRight, Check, KeyRound, LoaderCircle, RotateCw, Search, ShoppingCart, Plus, Trash2, Copy } from '@lucide/vue';
import type { AsyncActionPhase } from '../../composables/useAsyncAction';
import { subscribeAsyncButtonMotion } from '../../composables/asyncButtonMotion';

defineOptions({ inheritAttrs: false });
// Preserve a direct button (and the existing direct-child CSS) unless a live
// region or a width stack is requested. A functional component forwards slots
// as real fragment children, unlike a dynamic Fragment symbol.
const v1 = typeof __STOREFRONT_DESIGN__ === 'undefined' || __STOREFRONT_DESIGN__ === 'v1';
const PassThrough: FunctionalComponent = (_, { slots }) => slots.default?.();
const props = withDefaults(defineProps<{
  label: string;
  mobileLabel?: string;
  phase?: AsyncActionPhase;
  variant?: 'primary' | 'outline' | 'danger' | 'ghost';
  type?: 'submit' | 'button' | 'reset';
  disabled?: boolean;
  icon?: 'arrow' | 'key' | 'none' | 'search' | 'cart' | 'plus' | 'trash' | 'copy' | 'refresh';
  iconOnly?: boolean;
  iconMotionOnly?: boolean;
  describedBy?: string;
  lockWidth?: boolean;
  phaseLabels?: Partial<Record<AsyncActionPhase, string>>;
  // List alternative labels when a phase can have several contextual variants.
  // Mobile copy may reserve its own shorter set; never borrow CSS from another UI.
  reserveLabels?: readonly (string | null | undefined)[];
  reserveMobileLabels?: readonly (string | null | undefined)[];
  mobileIconOnly?: boolean;
  allowRepeatSuccess?: boolean;
  iconPosition?: 'start' | 'end';
  live?: boolean;
  liveText?: string;
  spinnerPosition?: 'start' | 'end';
}>(), { phase: 'idle', variant: 'primary', type: 'button', icon: 'arrow', lockWidth: true, live: false, spinnerPosition: 'start' });
const emit = defineEmits<{ click: [event: MouseEvent] }>();
const slots = defineSlots<{ default?(): unknown; icon?(): unknown }>();
const button = ref<HTMLButtonElement>();
const motionCopy = ref<HTMLElement>();
defineExpose({ focus: (options?: FocusOptions) => button.value?.focus(options) });

const isBusy = computed(() => ['pending', 'waiting', 'checking', 'redirecting'].includes(props.phase));
const locked = computed(() => props.disabled || isBusy.value || (props.phase === 'success' && !(v1 && props.allowRepeatSuccess)));
const spinning = computed(() => ['pending', 'checking', 'redirecting'].includes(props.phase));
const stateIcon = computed(() => spinning.value ? LoaderCircle : props.phase === 'success' ? Check :
  props.phase === 'waiting' ? KeyRound : props.phase === 'retry' && props.icon !== 'key' ? RotateCw :
  props.phase === 'recovery' ? Search : props.phase === 'error' ? AlertCircle : null);
const iconComponent = computed(() => stateIcon.value ?? ({
  search: Search, key: KeyRound, arrow: ArrowRight, cart: ShoppingCart, plus: Plus,
  trash: Trash2, copy: Copy, refresh: RotateCw, none: null,
}[props.icon]));
const customIcon = computed(() => !stateIcon.value && !!slots.icon);
const iconAtStart = computed(() => v1 && props.iconPosition ? props.iconPosition === 'start' : spinning.value ? props.spinnerPosition === 'start' : props.icon === 'key' || props.icon === 'cart');
const iconPhases = ['pending', 'waiting', 'checking', 'redirecting', 'success', 'retry', 'recovery', 'error'];
const hasGhostIcon = computed(() =>
  props.icon !== 'none' || !!slots.icon || (v1 && !!props.reserveLabels?.length) || Object.keys(props.phaseLabels ?? {}).some(phase => iconPhases.includes(phase))
);
const explicitReserve = computed(() => v1 && !!props.reserveLabels?.length);
const reserveWidth = computed(() => props.lockWidth && !props.iconOnly && (!!props.phaseLabels || explicitReserve.value));
const uniqueLabels = (labels: readonly (string | null | undefined)[]) =>
  [...new Set(labels.filter((label): label is string => !!label))];
const separateMobile = computed(() => explicitReserve.value && !!props.reserveMobileLabels?.length && !!props.mobileLabel);
const candidates = computed(() => reserveWidth.value ? uniqueLabels([
  props.label, ...(separateMobile.value ? [] : [props.mobileLabel]),
  ...Object.values(props.phaseLabels ?? {}), ...(explicitReserve.value ? props.reserveLabels ?? [] : []),
]) : []);
const mobileCandidates = computed(() => separateMobile.value && reserveWidth.value
  ? uniqueLabels([props.mobileLabel, ...(props.reserveMobileLabels ?? [])]) : []);
// Scope motion to the visual copy. Native button state, measuring grid,
// accessible name and live region update synchronously, independent of GSAP.
let unsubscribeMotion: (() => void) | undefined;
let stopMotionWatch: (() => void) | undefined;
let transition: gsap.Context | undefined;
function stopTransition() {
  const previous = transition;
  transition = undefined;
  previous?.revert();
}
onMounted(() => {
  if (!v1 || !button.value) return;
  unsubscribeMotion = subscribeAsyncButtonMotion(engine => {
    stopMotionWatch?.();
    stopMotionWatch = undefined;
    stopTransition();
    if (!engine) return;
    stopMotionWatch = watch(
      [() => props.phase, () => props.label, () => props.mobileLabel],
      ([phase], [previousPhase]) => {
        // Progress copy (e.g. "Đang tải ảnh 2/4…") should not restart a
        // transition while the same request is already in flight.
        if (phase === previousPhase && (isBusy.value || props.iconMotionOnly)) return;
        stopTransition();
        const copy = motionCopy.value;
        if (!copy || !button.value) return;
        const target = props.iconMotionOnly ? copy.querySelector('.dop-action-icon') : copy;
        if (!target) return;
        const context = engine.context(() => {
          const timeline = engine.timeline({ defaults: { duration: 0.22, ease: 'power2.out' } });
          timeline.fromTo(target, { autoAlpha: 0.6, y: props.iconMotionOnly ? 3 : 6 }, { autoAlpha: 1, y: 0 }, 0);
          if (!props.iconMotionOnly && phase !== previousPhase && (phase === 'error' || phase === 'retry')) {
            timeline.to(copy, { keyframes: [
              { x: -3, duration: 0.045 },
              { x: 4, duration: 0.055 },
              { x: -2, duration: 0.05 },
              { x: 0, duration: 0.07 },
            ], ease: 'power2.out' }, 0);
          }
          // Neither the copy nor its icon has inline motion values. Clear these
          // GSAP properties at the end, without replaying a completed tween
          // through context.revert() in the ticker's completion callback.
          timeline.set(target, { clearProps: 'transform,opacity,visibility' }, 0.22);
          timeline.eventCallback('onComplete', () => {
            if (transition === context) transition = undefined;
          });
        }, button.value);
        transition = context;
      },
      { flush: 'post' },
    );
  });
});
onUnmounted(() => {
  unsubscribeMotion?.();
  stopMotionWatch?.();
  stopTransition();
});

function onClick(event: MouseEvent) {
  if (locked.value) { event.preventDefault(); return; }
  emit('click', event);
}
</script>

<template>
  <component :is="live ? 'span' : PassThrough" :class="live ? 'dop-async-wrap' : undefined">
    <button ref="button" v-bind="$attrs" class="dop-async-button"
      :class="['dop-action-'+variant, {'dop-action-icon-only': iconOnly, 'dop-action-mobile-icon-only': v1 && mobileIconOnly}]"
      :type="type" :disabled="locked" :data-phase="phase" :data-width-contract="reserveWidth ? 'reserved' : iconOnly ? 'icon' : undefined" :aria-busy="isBusy || undefined"
      :aria-describedby="describedBy ?? (typeof $attrs['aria-describedby'] === 'string' ? $attrs['aria-describedby'] : undefined)"
      :aria-label="typeof $attrs['aria-label'] === 'string' ? $attrs['aria-label'] : iconOnly ? label : undefined" @click="onClick">
      <component :is="reserveWidth ? 'span' : PassThrough" :class="reserveWidth ? 'dop-action-stack' : undefined">
        <span v-for="candidate in candidates" :key="candidate" class="dop-action-ghost" :class="{ 'dop-action-desktop-ghost': separateMobile }" :data-label="candidate" aria-hidden="true">
          <span v-if="hasGhostIcon" class="dop-action-ghost-icon" />
        </span>
        <span v-for="candidate in mobileCandidates" :key="'mobile:'+candidate" class="dop-action-ghost dop-action-mobile-ghost" :data-label="candidate" aria-hidden="true">
          <span v-if="hasGhostIcon" class="dop-action-ghost-icon" />
        </span>
        <span ref="motionCopy" class="dop-action-copy">
          <template v-if="iconAtStart">
            <slot v-if="customIcon" name="icon" />
            <component v-else-if="iconComponent" :is="iconComponent" :size="18" aria-hidden="true" class="dop-action-icon" />
          </template>
          <span :class="{ 'dop-action-desktop-copy': mobileLabel, 'dop-field-sr-only': iconOnly }">{{ label }}</span>
          <span v-if="mobileLabel && !iconOnly" class="dop-action-mobile-copy">{{ mobileLabel }}</span>
          <template v-if="!iconAtStart">
            <slot v-if="customIcon" name="icon" />
            <component v-else-if="iconComponent" :is="iconComponent" :size="18" aria-hidden="true" class="dop-action-icon" />
          </template>
          <slot />
        </span>
      </component>
    </button>
    <span v-if="live" class="dop-field-sr-only" role="status" aria-live="polite">{{ liveText ?? (isBusy || phase === 'success' || phase === 'error' ? label : '') }}</span>
  </component>
</template>
