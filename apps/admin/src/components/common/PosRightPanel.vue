<script setup lang="ts">
import type { TicketTone } from '../../types/admin';

withDefaults(
  defineProps<{
    isOpen?: boolean;
    title?: string;
    width?: string;
    maxWidth?: string;
    tone?: TicketTone;
  }>(),
  {
    isOpen: false,
    title: 'CHI TIẾT',
    width: '420px',
    maxWidth: '90vw',
    tone: 'neon',
  }
);

const emit = defineEmits<{
  (e: 'update:isOpen', val: boolean): void;
}>();
</script>

<template>
  <div
    v-if="isOpen"
    class="pos-drawer-backdrop"
    :class="{ open: isOpen }"
    @click="emit('update:isOpen', false)"
  >
    <aside
      class="pos-right-panel"
      :style="{ width: width, maxWidth: maxWidth }"
      :class="`pos-drawer--${tone}`"
      role="dialog"
      aria-modal="true"
      @click.stop
    >
      <div class="pos-panel-head">
        <h3 class="pos-panel-head-title">{{ title }}</h3>
        <button
          type="button"
          class="pos-close-x mono"
          @click="emit('update:isOpen', false)"
          aria-label="Đóng"
        >
          ✕
        </button>
      </div>
      <div class="pos-panel-body">
        <slot name="body" />
      </div>
      <div class="pos-panel-foot">
        <slot name="foot" />
      </div>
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
  align-items: center;
  justify-content: flex-end;
}
.pos-right-panel {
  width: var(--width, 420px);
  max-width: 90vw;
  height: 100vh;
  background: var(--surface-pos);
  border-left: 4px solid var(--neon);
  border-top: 1.5px dashed var(--line-neon);
  border-bottom: 1.5px dashed var(--line-neon);
  border-right: 1.5px dashed var(--line-neon);
  border-radius: 0 12px 12px 0;
  display: flex;
  flex-direction: column;
  transform: translateX(100%);
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
  box-sizing: border-box;
}
.pos-drawer-backdrop.open .pos-right-panel,
.pos-right-panel[data-open="true"] {
  transform: translateX(0);
}
.pos-drawer--neon {
  border-left-color: var(--neon);
}
.pos-drawer--amber {
  border-left-color: var(--amber);
}
.pos-drawer--coral {
  border-left-color: var(--coral);
}
.pos-drawer--sky {
  border-left-color: var(--sky);
}
.pos-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 10px;
  margin-bottom: 14px;
  border-bottom: 1.5px dashed var(--line-crisp);
}
.pos-panel-head-title {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--fs-lg);
  font-weight: 800;
  color: var(--neon);
}
.pos-close-x {
  width: 30px;
  height: 30px;
  border-radius: 7px;
  border: 1.5px solid var(--line-bright);
  background: var(--surface-elev);
  color: var(--text-ink);
  cursor: pointer;
}
.pos-panel-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow-y: auto;
  padding: 0 20px;
}
.pos-panel-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 16px 20px;
  border-top: 1.5px dashed var(--line-crisp);
}

@media (prefers-reduced-motion: reduce) {
  .pos-right-panel {
    transition-duration: 0.08s !important;
    transition-delay: 0s !important;
  }
}
</style>
