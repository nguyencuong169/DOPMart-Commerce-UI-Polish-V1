<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';

const toastState = ref<{ text: string; tone: string } | null>(null);
let timer: ReturnType<typeof setTimeout> | null = null;

onMounted(() => {
  // Check for initial toast state if any
});

function showToast(text: string, tone: string = 'neon', durationMs = 2200) {
  toastState.value = { text, tone };
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    toastState.value = null;
  }, durationMs);
}

defineExpose({ showToast });
</script>

<template>
  <div v-if="toastState" class="pos-toast mono" :class="{ show: toastState }">
    {{ toastState.text }}
  </div>
</template>

<style scoped>
.pos-toast {
  position: fixed;
  right: 20px;
  bottom: 20px;
  z-index: var(--z-toast);
  background: var(--surface-elev);
  color: var(--neon);
  border-top: 1.5px dashed var(--line-neon);
  border-right: 1.5px dashed var(--line-neon);
  border-bottom: 1.5px dashed var(--line-neon);
  border-left: 4px solid var(--neon);
  border-radius: 9px;
  padding: 10px 14px;
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  font-weight: 800;
  transform: translateY(130%);
  opacity: 0;
  pointer-events: none;
  transition: transform 0.2s ease, opacity 0.2s ease;
}
.pos-toast.show {
  transform: translateY(0);
  opacity: 1;
}
</style>