<script setup lang="ts">
import { ref, onMounted, onUnmounted, useSlots } from 'vue';
import type { TicketTone } from '../../types/admin';

withDefaults(
  defineProps<{
    isOpen?: boolean;
    title?: string;
    width?: string;
    tone?: TicketTone;
  }>(),
  {
    isOpen: false,
    title: 'CHI TIẾT',
    width: '420px',
    tone: 'neon'
  }
);

const emit = defineEmits<{
  (e: 'update:isOpen', val: boolean): void;
  (e: 'confirm'): void;
  (e: 'cancel'): void;
}>();

const props = defineProps<{
  isOpen?: boolean;
  title?: string;
  width?: string;
  tone?: TicketTone;
}>();

const slots = useSlots();

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    emit('update:isOpen', false);
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <div
    v-if="props.isOpen"
    class="pos-drawer-backdrop"
    @click="props.isOpen ? emit('update:isOpen', false) : null"
  >
    <div
      class="pos-drawer-panel"
      :style="{ width: props.width }"
      :class="`pos-drawer--${props.tone || 'neon'}`"
    >
      <div class="pos-drawer-head">
        <h3 class="pos-drawer-head-title">{{ props.title }}</h3>
        <button
          type="button"
          class="pos-close-x mono"
          @click="emit('update:isOpen', false)"
          aria-label="Đóng"
        >
          ✕
        </button>
      </div>
      <div class="pos-drawer-body">
        <slot name="body" />
      </div>
      <div class="pos-drawer-foot">
        <button type="button" class="pos-btn" @click="emit('cancel')">Hủy</button>
        <button type="button" class="pos-btn pos-btn--neon" @click="emit('confirm')">
          Xác nhận
        </button>
      </div>
    </div>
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
.pos-drawer-panel {
  width: var(--width, 420px);
  max-width: 90vw;
  background: var(--surface-pos);
  border-left: 4px solid var(--neon);
  border-top: 1.5px dashed var(--line-neon);
  border-bottom: 1.5px dashed var(--line-neon);
  border-right: 1.5px dashed var(--line-neon);
  border-radius: 0 12px 12px 0;
  display: flex;
  flex-direction: column;
  height: 100vh;
  transform: translateX(100%);
  transition: transform 0.22s ease;
}
.pos-drawer-backdrop.open .pos-drawer-panel,
.pos-drawer-panel[data-open="true"] {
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
.pos-drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 10px;
  margin-bottom: 14px;
  border-bottom: 1.5px dashed var(--line-crisp);
}
.pos-drawer-head-title {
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
.pos-drawer-body {
  padding: 0 20px;
  flex: 1;
  overflow-y: auto;
}
.pos-drawer-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 16px 20px;
  border-top: 1.5px dashed var(--line-crisp);
}
</style>
