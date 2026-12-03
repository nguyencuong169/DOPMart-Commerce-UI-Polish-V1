<script setup lang="ts">
import { useToast } from './composables/useToast';

const { toastState } = useToast();
</script>

<template>
  <router-view />
  <div v-if="toastState" class="global-toast mono">
    {{ toastState.text }}
  </div>
</template>

<style scoped>
.global-toast {
  position: fixed;
  bottom: 20px;
  right: 20px;
  z-index: var(--z-toast);
  background: var(--surface-elev);
  border-top: 1.5px dashed var(--line-neon);
  border-right: 1.5px dashed var(--line-neon);
  border-bottom: 1.5px dashed var(--line-neon);
  border-left: 4px solid var(--neon);
  border-radius: 9px;
  padding: 10px 15px;
  color: var(--text-ink);
  font-size: var(--fs-xs);
  font-weight: 700;
}
</style>
