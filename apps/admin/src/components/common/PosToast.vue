<script setup lang="ts">
import { useToast } from '../../composables/useToast';
const {toastState,showToast}=useToast();
defineExpose({showToast});
</script>

<template>
  <div v-if="toastState" class="pos-toast mono" :class="['show', 'tone-'+(toastState.tone || 'neon')]" :role="toastState.tone==='coral'?'alert':'status'">
    <span v-if="toastState.tone === 'neon'" class="toast-check">✓</span>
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
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transform: translateY(130%);
  opacity: 0;
  pointer-events: none;
  transition: transform 0.2s ease, opacity 0.2s ease;
}
.toast-check {
  font-size: var(--fs-2xs);
  line-height: 1;
}
.pos-toast.show {
  transform: translateY(0);
  opacity: 1;
}
.pos-toast{max-width:calc(100vw - 40px);box-sizing:border-box;overflow-wrap:anywhere}
.pos-toast.tone-coral{color:var(--coral);border-color:var(--coral)}
.pos-toast.tone-amber{color:var(--amber);border-color:var(--amber)}
.pos-toast.tone-sky{color:var(--sky);border-color:var(--sky)}
@media(max-width:860px){.pos-toast{left:14px;right:14px;max-width:none;justify-content:center;bottom:calc(var(--bottom-nav-h, 66px) + env(safe-area-inset-bottom, 0px) + 12px)}}
</style>