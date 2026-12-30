<script setup lang="ts">
import { computed, ref, useSlots, type Component } from 'vue';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  KeyRound,
  LoaderCircle,
  Plus,
  RotateCw,
  Search,
  ShoppingCart,
  Trash2,
} from '@lucide/vue';
import type { AsyncActionPhase } from '../../composables/useAsyncAction';

defineOptions({ inheritAttrs: false });

type DopButtonIcon =
  | 'arrow'
  | 'key'
  | 'none'
  | 'search'
  | 'cart'
  | 'plus'
  | 'trash'
  | 'copy'
  | 'refresh';

const props = withDefaults(defineProps<{
  label: string;
  mobileLabel?: string;
  phase?: AsyncActionPhase;
  variant?: 'primary' | 'outline' | 'danger' | 'ghost';
  type?: 'submit' | 'button' | 'reset';
  disabled?: boolean;
  icon?: DopButtonIcon;
  iconOnly?: boolean;
  describedBy?: string;
  /** Default true on non-iconOnly buttons when phaseLabels is provided; reserves widest label width on BOTH desktop & mobile. */
  lockWidth?: boolean;
  /** Optional map of candidate labels across lifecycle phases to reserve width via CSS grid stack. */
  phaseLabels?: Partial<Record<AsyncActionPhase, string>>;
  /** Emits an external polite status region (sr-only) outside the disabled button so screen readers announce updates reliably. */
  live?: boolean;
  liveText?: string;
  spinnerPosition?: 'start' | 'end';
}>(), {
  phase: 'idle',
  variant: 'primary',
  type: 'button',
  icon: 'arrow',
  lockWidth: true,
  live: false,
  spinnerPosition: 'start',
});

const emit = defineEmits<{ click: [event: MouseEvent] }>();
defineSlots<{ default?(): unknown; icon?(): unknown }>();

const slots = useSlots();
const button = ref<HTMLButtonElement>();
defineExpose({ focus: (options?: FocusOptions) => button.value?.focus(options) });

function resolveIconForPhase(targetPhase: AsyncActionPhase, iconName: DopButtonIcon): Component | null {
  if (targetPhase === 'pending' || targetPhase === 'checking' || targetPhase === 'redirecting') {
    return LoaderCircle;
  }
  if (targetPhase === 'success') return Check;
  if (targetPhase === 'waiting') return KeyRound;
  if (targetPhase === 'retry' && iconName !== 'key') return RotateCw;
  if (targetPhase === 'recovery') return Search;
  if (targetPhase === 'error') return AlertCircle;
  if (iconName === 'search') return Search;
  if (iconName === 'key') return KeyRound;
  if (iconName === 'arrow') return ArrowRight;
  if (iconName === 'cart') return ShoppingCart;
  if (iconName === 'plus') return Plus;
  if (iconName === 'trash') return Trash2;
  if (iconName === 'copy') return Copy;
  if (iconName === 'refresh') return RotateCw;
  return null;
}

const isBusy = computed(() =>
  props.phase === 'pending' ||
  props.phase === 'waiting' ||
  props.phase === 'checking' ||
  props.phase === 'redirecting',
);

const isSpinning = computed(() =>
  props.phase === 'pending' ||
  props.phase === 'checking' ||
  props.phase === 'redirecting',
);

const locked = computed(() =>
  Boolean(props.disabled || isBusy.value || props.phase === 'success'),
);

const iconComponent = computed(() => resolveIconForPhase(props.phase, props.icon));

const iconAtStart = computed(() => {
  if (props.icon === 'key' || props.icon === 'cart') return true;
  if (isSpinning.value && props.spinnerPosition === 'start' && props.icon === 'none') return true;
  return false;
});

const ghostEntries = computed(() => {
  if (!props.lockWidth || props.iconOnly || !props.phaseLabels) return [];
  const seen = new Set<string>();
  const items: Array<{ key: string; text: string; hasIcon: boolean }> = [];
  for (const [phaseKey, rawText] of Object.entries(props.phaseLabels) as Array<[AsyncActionPhase, string | undefined]>) {
    const text = rawText?.trim();
    if (!text) continue;
    const hasIcon = Boolean(slots.icon || resolveIconForPhase(phaseKey, props.icon));
    const dedupeKey = `${hasIcon ? '1' : '0'}:${text}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    items.push({ key: dedupeKey, text, hasIcon });
  }
  return items;
});

const liveAnnouncement = computed(() => {
  if (props.liveText !== undefined) return props.liveText;
  if (isBusy.value || props.phase === 'success' || props.phase === 'error') {
    return props.label;
  }
  return '';
});

function onClick(event: MouseEvent): void {
  if (locked.value) {
    event.preventDefault();
    return;
  }
  emit('click', event);
}
</script>

<template>
  <button
    ref="button"
    v-bind="$attrs"
    class="dop-async-button"
    :class="['dop-action-' + variant, { 'dop-action-icon-only': iconOnly }]"
    :type="type"
    :disabled="locked"
    :data-phase="phase"
    :aria-busy="isBusy ? 'true' : undefined"
    :aria-describedby="describedBy ?? (typeof $attrs['aria-describedby'] === 'string' ? $attrs['aria-describedby'] : undefined)"
    :aria-label="typeof $attrs['aria-label'] === 'string' ? $attrs['aria-label'] : iconOnly ? label : undefined"
    @click="onClick"
  >
    <span class="dop-action-stack">
      <span
        v-for="ghost in ghostEntries"
        :key="ghost.key"
        class="dop-action-ghost"
        :data-label="ghost.text"
        aria-hidden="true"
      >
        <span v-if="ghost.hasIcon" class="dop-action-ghost-icon"></span>
      </span>
      <span class="dop-action-copy">
        <template v-if="iconAtStart">
          <slot v-if="$slots.icon && phase === 'idle'" name="icon" />
          <component
            v-else-if="iconComponent"
            :is="iconComponent"
            :size="18"
            aria-hidden="true"
            class="dop-action-icon"
          />
        </template>
        <span :class="{ 'dop-action-desktop-copy': mobileLabel, 'dop-field-sr-only': iconOnly }">{{ label }}</span>
        <span v-if="mobileLabel && !iconOnly" class="dop-action-mobile-copy">{{ mobileLabel }}</span>
        <template v-if="!iconAtStart">
          <slot v-if="$slots.icon && phase === 'idle'" name="icon" />
          <component
            v-else-if="iconComponent"
            :is="iconComponent"
            :size="18"
            aria-hidden="true"
            class="dop-action-icon"
          />
        </template>
        <slot />
      </span>
    </span>
  </button>
  <span
    v-if="live"
    class="dop-field-sr-only"
    role="status"
    aria-live="polite"
  >{{ liveAnnouncement }}</span>
</template>
