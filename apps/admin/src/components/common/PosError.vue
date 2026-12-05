<script setup lang="ts">
import type { TicketTone } from '../../types/admin';

withDefaults(
  defineProps<{
    message?: string;
    tone?: TicketTone;
  }>(),
  {
    message: '',
    tone: 'coral',
  }
);
</script>

<template>
  <div v-if="message" role="alert" class="pos-error" :class="`pos-error--${tone}`">
    {{ message }}
  </div>
</template>

<style scoped>
.pos-error {
  background: rgba(255, 107, 87, 0.11);
  border-left: 4px solid var(--coral);
  border-radius: 8px;
  padding: 11px 14px;
  color: var(--coral);
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  font-weight: 700;
  margin: 0 0 14px;
}
.pos-error--amber {
  background: rgba(251, 191, 36, 0.11);
  border-left-color: var(--amber);
  color: var(--amber);
}
.pos-error--neon {
  background: rgba(74, 222, 128, 0.11);
  border-left-color: var(--neon);
  color: var(--neon);
}
.pos-error--sky {
  background: rgba(56, 189, 248, 0.11);
  border-left-color: var(--sky);
  color: var(--sky);
}
</style>
