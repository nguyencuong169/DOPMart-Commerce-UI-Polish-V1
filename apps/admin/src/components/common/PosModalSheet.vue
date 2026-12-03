<script setup lang="ts">
import { ref, onMounted, onUnmounted, useSlots } from 'vue';
import type { TicketTone } from '../../types/admin';

withDefaults(
  defineProps<{
    isOpen?: boolean;
    title?: string;
    width?: string;
    tone?: TicketTone;
    footerActions?: boolean;
  }>(),
  {
    isOpen: true,
    title: 'CHI TIẾT',
    width: '440px',
    tone: 'neon',
    footerActions: true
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
  footerActions?: boolean;
}>();

const slots = useSlots();

// Close on Esc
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
    class="pos-modal-backdrop"
    @click="props.isOpen ? emit('update:isOpen', false) : null"
  >
    <div class="pos-modal-box" :style="{ width: props.width }">
      <div class="pos-modal-head">
        <h3 class="pos-modal-head-title">{{ props.title }}</h3>
        <button
          type="button"
          class="pos-close-x mono"
          @click="emit('update:isOpen', false)"
          aria-label="Đóng"
        >
          ✕
        </button>
      </div>
      <div class="pos-modal-body">
        <slot name="body" />
      </div>
      <div v-if="props.footerActions" class="pos-modal-foot">
        <button type="button" class="pos-btn" @click="emit('cancel')">Hủy</button>
        <button type="button" class="pos-btn pos-btn--neon" @click="emit('confirm')">
          Xác nhận
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pos-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal);
  background: rgba(4, 6, 9, 0.86);
  display: flex;
  align-items: center;
  justify-content: center;
}
.pos-modal-box {
  width: var(--width, 440px);
  background: var(--surface-pos);
  border-top: 1.5px dashed var(--line-neon);
  border-right: 1.5px dashed var(--line-neon);
  border-bottom: 1.5px dashed var(--line-neon);
  border-left: 4px solid var(--neon);
  border-radius: 12px;
  padding: 20px;
}
.pos-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 10px;
  margin-bottom: 14px;
  border-bottom: 1.5px dashed var(--line-crisp);
}
.pos-modal-head-title {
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
.pos-modal-body {
  padding: 16px 0;
}
.pos-modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 16px;
}
</style>
