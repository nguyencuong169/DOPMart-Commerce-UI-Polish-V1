<script setup lang="ts">
import { ref, watch, nextTick, onUnmounted, useId } from 'vue';
import { useHeaderPopover } from '../../../../use-header-popover';
import { captureAdminFocusFallback, restoreAdminFocus } from '../../composables/useHeaderActions';
import type { TicketTone } from '../../types/admin';

const props = withDefaults(defineProps<{
  isOpen?: boolean;
  title?: string;
  width?: string;
  maxWidth?: string;
  tone?: TicketTone;
  busy?: boolean;
  headerAnchor?: HTMLElement | null;
  panelId?: string;
}>(), {
  isOpen: false,
  title: 'CHI TIẾT',
  width: '420px',
  maxWidth: '90vw',
  tone: 'neon',
});

const emit = defineEmits<{ (e: 'update:isOpen', value: boolean): void }>();
const panel = ref<HTMLElement | null>(null);
const titleId = useId();
const closeControl = ref<HTMLButtonElement | null>(null);
const { anchored, place } = useHeaderPopover(
  // Only a real header popover closes at this breakpoint. Ordinary drawers keep their content.
  () => props.headerAnchor, panel, () => Boolean(props.headerAnchor && props.isOpen), 861, dismiss,
);
let restoreFocusOnClose = true;
let previousFocus: HTMLElement | null = null;
let actionFallback: ReturnType<typeof captureAdminFocusFallback>;

function dismiss(restoreFocus: boolean) {
  if (props.busy) return;
  restoreFocusOnClose = restoreFocus;
  emit('update:isOpen', false);
}

function close() { dismiss(true); }

function handleKeydown(event: KeyboardEvent) {
  if (!props.isOpen) return;
  if (event.key === 'Escape') {
    event.stopPropagation();
    close();
    return;
  }
  if (event.key !== 'Tab' || !panel.value || anchored.value) return;

  const focusable = Array.from(panel.value.querySelectorAll<HTMLElement>(
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
  )).filter(node => node.getClientRects().length);
  if (!focusable.length) {
    event.preventDefault();
    panel.value.focus();
    return;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.value)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

watch(() => props.isOpen, async open => {
  if (open) {
    previousFocus = document.activeElement as HTMLElement | null;
    actionFallback = captureAdminFocusFallback(previousFocus);
    restoreFocusOnClose = true;
    await nextTick();
    if (!props.isOpen) return;
    if (anchored.value) {
      place();
      panel.value?.showPopover();
    }
    (anchored.value ? closeControl.value : panel.value)?.focus({ preventScroll: true });
  } else {
    await nextTick();
    if (props.isOpen) return;
    if (restoreFocusOnClose) restoreAdminFocus(props.headerAnchor ?? previousFocus, actionFallback);
    previousFocus = null;
    actionFallback = undefined;
  }
}, { immediate: true });

onUnmounted(() => previousFocus?.focus());
</script>

<template>
  <div v-if="isOpen" :class="anchored ? 'pos-header-popover-host' : 'pos-drawer-backdrop'" @click.self="close">
    <aside
      :id="panelId"
      ref="panel"
      class="pos-right-panel"
      :popover="anchored ? 'manual' : undefined"
      :style="anchored ? { '--header-popover-width': width } : { width, maxWidth }"
      :class="`pos-drawer--${tone}`"
      role="dialog"
      :aria-modal="anchored ? undefined : 'true'"
      :aria-labelledby="titleId"
      tabindex="-1"
      @keydown="handleKeydown"
      @click.stop
    >
      <div class="pos-panel-head">
        <h3 :id="titleId" class="pos-panel-head-title">{{ title }}</h3>
        <button ref="closeControl" type="button" class="pos-close-x mono" :disabled="busy" @click="close" aria-label="Đóng">✕</button>
      </div>
      <div class="pos-panel-body"><slot name="body" /></div>
      <div class="pos-panel-foot"><slot name="foot" /></div>
    </aside>
  </div>
</template>

<style scoped>
.pos-drawer-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-overlay);
  background: rgba(4, 6, 9, 0.6);
  display: flex;
  align-items: stretch;
  justify-content: flex-end;
}
.pos-right-panel {
  width: var(--width, 420px);
  max-width: min(90vw, 620px);
  min-width: 0;
  height: 100%;
  max-height: 100dvh;
  background: var(--surface-pos);
  border-left: 4px solid var(--neon);
  border-top: 1.5px dashed var(--line-neon);
  border-bottom: 1.5px dashed var(--line-neon);
  border-right: 1.5px dashed var(--line-neon);
  border-radius: 12px 0 0 12px;
  display: flex;
  flex-direction: column;
  min-height: 0;
  box-sizing: border-box;
  outline: none;
  transform: translateX(0);
}
.pos-header-popover-host { display: contents; }
.pos-right-panel[popover] {
  position: fixed;
  inset: var(--header-popover-top) auto auto max(var(--header-popover-gutter), calc(var(--header-popover-end) - var(--header-popover-width)));
  margin: 0;
  padding: 0;
  height: auto;
  width: min(var(--header-popover-width), calc(var(--header-popover-end) - var(--header-popover-gutter)));
  max-width: none;
  max-height: min(570px, calc(100dvh - var(--header-popover-top) - var(--header-popover-gutter)));
  border-radius: 12px;
  box-shadow: 0 16px 40px color-mix(in srgb, var(--bg-pos) 70%, transparent);
}
.pos-right-panel[popover]:not(:popover-open) { display: none; }
.pos-drawer--amber { border-left-color: var(--amber); }
.pos-drawer--coral { border-left-color: var(--coral); }
.pos-drawer--sky { border-left-color: var(--sky); }
.pos-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 20px 10px;
  margin-bottom: 0;
  border-bottom: 1.5px dashed var(--line-crisp);
  flex-shrink: 0;
}
.pos-panel-head-title {
  min-width: 0;
  overflow-wrap: anywhere;
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--fs-lg);
  font-weight: 800;
  color: var(--neon);
}
.pos-drawer--amber .pos-panel-head-title { color: var(--amber); }
.pos-drawer--coral .pos-panel-head-title { color: var(--coral); }
.pos-drawer--sky .pos-panel-head-title { color: var(--sky); }
.pos-close-x {
  flex-shrink: 0;
  width: 36px;
  min-height: 36px;
  border-radius: 7px;
  border: 1.5px solid var(--line-bright);
  background: var(--surface-elev);
  color: var(--text-ink);
  cursor: pointer;
}
.pos-close-x:focus-visible, .pos-right-panel:focus-visible {
  outline: 2px solid var(--sky);
  outline-offset: 2px;
}
.pos-panel-body {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 16px 20px;
}
.pos-panel-foot {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 16px 20px;
  border-top: 1.5px dashed var(--line-crisp);
  flex-shrink: 0;
}
@media (max-width: 860px) {
  .pos-drawer-backdrop {
    align-items: flex-end;
  }
  .pos-right-panel {
    width: 100% !important;
    max-width: 100% !important;
    height: auto;
    max-height: 90dvh;
    border-left-width: 1.5px;
    border-left-style: dashed;
    border-top: 4px solid var(--neon);
    border-radius: 16px 16px 0 0;
  }
  .pos-drawer--amber.pos-right-panel { border-top-color: var(--amber); border-left-color: var(--line-amber); }
  .pos-drawer--coral.pos-right-panel { border-top-color: var(--coral); border-left-color: var(--line-coral); }
  .pos-drawer--sky.pos-right-panel { border-top-color: var(--sky); border-left-color: var(--line-sky); }
  .pos-panel-head { padding: 14px 16px 10px; }
  .pos-panel-body { padding: 14px 16px; }
  .pos-panel-foot { padding: 12px 16px calc(16px + env(safe-area-inset-bottom, 0px)); }
  .pos-panel-foot .pos-btn, .pos-close-x { min-height: 44px; min-width: 44px; }
}
@media (max-width: 560px) {
  .pos-panel-foot { justify-content: stretch; }
  .pos-panel-foot > button { flex: 1 1 auto; }
}
@media (prefers-reduced-motion: reduce) {
  .pos-right-panel { transition: none; }
}
</style>
