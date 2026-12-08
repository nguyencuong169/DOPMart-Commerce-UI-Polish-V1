<script setup lang="ts">
import { ref, watch, nextTick, onUnmounted } from 'vue';
import type { TicketTone } from '../../types/admin';

const props = withDefaults(defineProps<{
  isOpen?: boolean;
  title?: string;
  width?: string;
  tone?: TicketTone;
  busy?: boolean;
  cancelLabel?: string;
  confirmLabel?: string;
}>(), {
  isOpen: false,
  title: 'CHI TIẾT',
  width: '420px',
  tone: 'neon',
  busy: false,
  cancelLabel: 'Hủy',
  confirmLabel: 'Xác nhận'
});

const emit = defineEmits<{
  (e: 'update:isOpen', val: boolean): void;
  (e: 'confirm'): void;
  (e: 'cancel'): void;
}>();

const panel = ref<HTMLElement | null>(null);
let previous: HTMLElement | null = null;

function close() {
  if (props.busy) return;
  emit('cancel');
  emit('update:isOpen', false);
}

function handleKeydown(event: KeyboardEvent) {
  if (!props.isOpen) return;
  if (event.key === 'Escape') {
    event.stopPropagation();
    close();
    return;
  }
  if (event.key !== 'Tab' || !panel.value) return;
  const focusable = Array.from(panel.value.querySelectorAll<HTMLElement>(
    'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex="0"]'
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
    previous = document.activeElement as HTMLElement | null;
    await nextTick();
    panel.value?.focus();
  } else {
    await nextTick();
    previous?.focus();
    previous = null;
  }
}, { immediate: true });

onUnmounted(() => previous?.focus());
</script>

<template>
  <div v-if="props.isOpen" class="pos-drawer-backdrop" @click.self="close">
    <section
      ref="panel"
      class="pos-drawer-panel is-open"
      :style="{ width: props.width }"
      :class="[`pos-drawer--${props.tone || 'neon'}`, { 'is-busy': props.busy }]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pos-right-drawer-title"
      :aria-busy="props.busy ? 'true' : undefined"
      tabindex="-1"
      @keydown="handleKeydown"
      @click.stop
    >
      <div class="pos-drawer-head">
        <h3 id="pos-right-drawer-title" class="pos-drawer-head-title">{{ props.title }}</h3>
        <button type="button" class="pos-close-x mono" @click="close" aria-label="Đóng" :disabled="props.busy">✕</button>
      </div>
      <div class="pos-drawer-body">
        <slot name="body" />
      </div>
      <div class="pos-drawer-foot">
        <button type="button" class="pos-btn pos-btn--ghost" :disabled="props.busy" @click="close">{{ props.cancelLabel }}</button>
        <button
          type="button"
          class="pos-btn"
          :class="{
            'pos-btn--primary': props.tone === 'neon',
            'pos-btn--amber': props.tone === 'amber',
            'pos-btn--coral': props.tone === 'coral',
            'pos-btn--sky': props.tone === 'sky'
          }"
          :disabled="props.busy"
          @click="!props.busy && emit('confirm')"
        >{{ props.busy ? 'Đang xử lý…' : props.confirmLabel }}</button>
      </div>
    </section>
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
.pos-drawer-panel {
  width: var(--width, 420px);
  max-width: min(90vw, 620px);
  min-width: 0;
  background: var(--surface-pos);
  border-left: 4px solid var(--neon);
  border-top: 1.5px dashed var(--line-neon);
  border-bottom: 1.5px dashed var(--line-neon);
  border-right: 1.5px dashed var(--line-neon);
  border-radius: 12px 0 0 12px;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  outline: none;
  transform: translateX(100%);
  transition: transform 0.22s ease;
}
.pos-drawer-panel.is-open { transform: translateX(0); }
.pos-drawer--amber { border-left-color: var(--amber); }
.pos-drawer--coral { border-left-color: var(--coral); }
.pos-drawer--sky { border-left-color: var(--sky); }
.pos-drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 20px 10px;
  margin-bottom: 0;
  border-bottom: 1.5px dashed var(--line-crisp);
  flex-shrink: 0;
}
.pos-drawer-head-title {
  margin: 0;
  min-width: 0;
  overflow-wrap: anywhere;
  font-family: var(--font-mono);
  font-size: var(--fs-lg);
  font-weight: 800;
  color: var(--neon);
}
.pos-drawer--amber .pos-drawer-head-title { color: var(--amber); }
.pos-drawer--coral .pos-drawer-head-title { color: var(--coral); }
.pos-drawer--sky .pos-drawer-head-title { color: var(--sky); }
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
.pos-close-x:focus-visible, .pos-drawer-panel:focus-visible {
  outline: 2px solid var(--sky);
  outline-offset: 2px;
}
.pos-drawer-body {
  padding: 16px 20px;
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.pos-drawer-foot {
  display: flex;
  justify-content: flex-end;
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
  .pos-drawer-panel {
    width: 100% !important;
    max-width: 100%;
    height: auto;
    max-height: 90dvh;
    border-left-width: 1.5px;
    border-left-style: dashed;
    border-top: 4px solid var(--neon);
    border-radius: 16px 16px 0 0;
    transform: translateY(0);
  }
  .pos-drawer--amber.pos-drawer-panel { border-top-color: var(--amber); border-left-color: var(--line-amber); }
  .pos-drawer--coral.pos-drawer-panel { border-top-color: var(--coral); border-left-color: var(--line-coral); }
  .pos-drawer--sky.pos-drawer-panel { border-top-color: var(--sky); border-left-color: var(--line-sky); }
  .pos-drawer-head { padding: 14px 16px 10px; }
  .pos-drawer-body { padding: 14px 16px; }
  .pos-drawer-foot { padding: 12px 16px calc(16px + env(safe-area-inset-bottom, 0px)); }
  .pos-drawer-foot .pos-btn, .pos-close-x { min-height: 44px; min-width: 44px; }
}
@media (max-width: 560px) {
  .pos-drawer-foot { justify-content: stretch; }
  .pos-drawer-foot .pos-btn { flex: 1 1 auto; }
}
</style>
