<script setup lang="ts">
import { ref, computed, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { ChevronDown, Check } from '@lucide/vue';

const props = withDefaults(
  defineProps<{
    modelValue: string | number;
    options: { value: string | number; label: string }[];
    label: string;
    disabled?: boolean;
    showLabel?: boolean;
    triggerText?: string;
    active?: boolean;
    variant?: 'default' | 'inverse';
    size?: 'md' | 'lg';
  }>(),
  { showLabel: true, variant: 'default', size: 'md' },
);

const emit = defineEmits<{ change: [value: string | number] }>();

const root = ref<HTMLElement | null>(null);
const trigger = ref<HTMLButtonElement | null>(null);
const list = ref<HTMLElement | null>(null);
const open = ref(false);
const index = ref(0);
const alignRight = ref(false);
const openUp = ref(false);

const selected = computed(() =>
  props.options.find((o) => o.value === props.modelValue),
);

function close(focus = false) {
  open.value = false;
  if (focus) trigger.value?.focus();
}

function updatePlacement() {
  const rect = trigger.value?.getBoundingClientRect();
  if (!rect) return;
  const menuMinWidth = Math.max(rect.width, 200);
  alignRight.value = window.innerWidth - rect.left < menuMinWidth + 16 && rect.right > menuMinWidth;
  openUp.value = window.innerHeight - rect.bottom < 220 && rect.top > 220;
}

async function show() {
  if (props.disabled || !props.options.length) return;
  index.value = Math.max(
    0,
    props.options.findIndex((o) => o.value === props.modelValue),
  );
  updatePlacement();
  open.value = true;
  await nextTick();
  focusOption();
}

function focusOption() {
  list.value?.querySelectorAll<HTMLButtonElement>('button')[index.value]?.focus();
}

function choose(value: string | number) {
  if (props.disabled) {
    close();
    return;
  }
  emit('change', value);
  close(true);
}

function key(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value) {
    e.preventDefault();
    e.stopPropagation();
    close(true);
    return;
  }
  if (e.key === 'Tab') {
    close();
    return;
  }
  if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
    e.preventDefault();
    if (!open.value) {
      void show();
      return;
    }
    const n = props.options.length;
    index.value =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? n - 1
          : (index.value + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
    focusOption();
  }
}

function outside(e: PointerEvent) {
  if (!root.value?.contains(e.target as Node)) close();
}

onMounted(() => document.addEventListener('pointerdown', outside));
onBeforeUnmount(() => document.removeEventListener('pointerdown', outside));
</script>

<template>
  <div
    ref="root"
    class="dop-select"
    :class="[
      `dop-select--${variant}`,
      `dop-select--${size}`,
      { 'is-open': open, 'is-active': active },
    ]"
    @keydown="key"
  >
    <span v-if="showLabel !== false" class="dop-select-label">{{ label }}</span>
    <button
      ref="trigger"
      type="button"
      class="dop-select-trigger"
      :disabled="disabled"
      :aria-label="label + ': ' + (selected?.label ?? '')"
      aria-haspopup="listbox"
      :aria-expanded="open"
      @click="open ? close() : show()"
    >
      <slot name="trigger-icon" />
      <span>{{ triggerText ?? selected?.label ?? '—' }}</span>
      <ChevronDown :size="15" aria-hidden="true" />
    </button>
    <div
      v-if="open"
      ref="list"
      class="dop-select-list"
      :class="{ 'align-right': alignRight, 'open-up': openUp }"
      role="listbox"
      :aria-label="label"
    >
      <button
        v-for="(option, i) in options"
        :key="option.value"
        type="button"
        role="option"
        :aria-selected="option.value === modelValue"
        :tabindex="i === index ? 0 : -1"
        @focus="index = i"
        @click="choose(option.value)"
      >
        <span>{{ option.label }}</span>
        <Check v-if="option.value === modelValue" :size="15" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.dop-select {
  position: relative;
  display: grid;
  gap: 5px;
  min-width: 0;
  width: 100%;
  font: inherit;
}

.dop-select-label {
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: var(--commerce-muted);
  line-height: 1.3;
  white-space: nowrap;
}

.dop-select-trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  min-width: 0;
  min-height: 40px;
  padding: 7px 11px 7px 12px;
  border: 1px solid var(--commerce-line);
  border-radius: 10px;
  background: var(--commerce-neutral);
  color: var(--commerce-ink);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease, box-shadow 150ms ease;
}

.dop-select--lg .dop-select-trigger {
  min-height: 46px;
  padding: 8px 12px 8px 14px;
  font-size: 13.5px;
  background: var(--commerce-paper);
  border-color: var(--commerce-control-line);
}

.dop-select.is-active .dop-select-trigger {
  background: var(--commerce-action-soft);
  border-color: color-mix(in srgb, var(--commerce-action) 38%, var(--commerce-line));
  color: var(--commerce-action-hover);
}

.dop-select-trigger span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dop-select-trigger svg {
  flex: none;
  color: var(--commerce-muted);
  transition: transform 160ms ease, color 150ms ease;
}

.dop-select.is-active .dop-select-trigger svg,
.dop-select-trigger[aria-expanded="true"] svg {
  color: var(--commerce-action);
}

.dop-select-trigger[aria-expanded="true"] svg {
  transform: rotate(180deg);
}

.dop-select-trigger:hover:not(:disabled) {
  background: var(--commerce-paper);
  border-color: color-mix(in srgb, var(--commerce-action) 50%, var(--commerce-line));
}

.dop-select-trigger[aria-expanded="true"],
.dop-select-trigger:focus-visible {
  background: var(--commerce-paper);
  border-color: var(--commerce-action);
  outline: 2px solid color-mix(in srgb, var(--commerce-focus) 26%, transparent);
  outline-offset: 1px;
}

.dop-select--inverse .dop-select-trigger {
  min-height: 44px;
  background: color-mix(in srgb, var(--gray-700) 40%, transparent);
  border-color: color-mix(in srgb, var(--commerce-paper) 28%, transparent);
  color: var(--commerce-paper);
}

.dop-select--inverse .dop-select-trigger svg {
  color: color-mix(in srgb, var(--commerce-paper) 82%, transparent);
}

.dop-select--inverse .dop-select-trigger:hover:not(:disabled) {
  background: color-mix(in srgb, var(--gray-700) 56%, transparent);
  border-color: color-mix(in srgb, var(--commerce-paper) 54%, transparent);
  color: var(--commerce-paper);
}

.dop-select--inverse .dop-select-trigger[aria-expanded="true"],
.dop-select--inverse .dop-select-trigger:focus-visible {
  background: color-mix(in srgb, var(--gray-700) 64%, transparent);
  border-color: var(--commerce-promo-gold);
  color: var(--commerce-paper);
  outline: 2px solid color-mix(in srgb, var(--commerce-promo-gold) 45%, transparent);
  outline-offset: 2px;
}

.dop-select--inverse .dop-select-trigger[aria-expanded="true"] svg {
  color: var(--commerce-promo-gold);
}

.dop-select-trigger:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.dop-select-list {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  min-width: 100%;
  width: max-content;
  max-width: min(260px, calc(100vw - 32px));
  max-height: 260px;
  overflow: auto;
  overscroll-behavior: contain;
  z-index: 40;
  box-sizing: border-box;
  padding: 5px;
  border: 1px solid var(--commerce-line);
  border-radius: 12px;
  background: var(--commerce-paper);
  box-shadow: 0 12px 28px color-mix(in srgb, var(--commerce-ink) 14%, transparent);
  display: grid;
  gap: 2px;
}

.dop-select-list.align-right {
  left: auto;
  right: 0;
}

.dop-select-list.open-up {
  top: auto;
  bottom: calc(100% + 6px);
}

.dop-select-list button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  min-height: 38px;
  padding: 7px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--commerce-ink);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}

.dop-select-list button span {
  min-width: 0;
  overflow-wrap: anywhere;
}

.dop-select-list button:hover,
.dop-select-list button:focus-visible {
  background: var(--commerce-neutral);
  color: var(--commerce-ink);
}

.dop-select-list button[aria-selected="true"] {
  background: var(--commerce-action-soft);
  color: var(--commerce-action-hover);
  font-weight: 700;
}

.dop-select-list button:focus-visible {
  outline: 2px solid var(--commerce-focus);
  outline-offset: -2px;
}

.dop-select-list svg {
  flex: none;
  color: var(--commerce-action);
}

@media (max-width: 767px) {
  .dop-select-trigger {
    min-height: 44px;
    font-size: 14px;
    padding: 9px 12px;
  }
  .dop-select-list button {
    min-height: 42px;
    font-size: 14px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .dop-select-trigger,
  .dop-select-trigger svg,
  .dop-select-list button {
    transition: none;
  }
}
</style>