<script setup lang="ts">
import type { TicketTone } from '../../types/admin';

withDefaults(
  defineProps<{
    message?: string;
    tone?: TicketTone;
    actions?: string;
  }>(),
  {
    message: '',
    tone: 'coral',
    actions: '',
  }
);
</script>

<template>
  <div
    v-if="message || actions"
    class="pos-alert-bar"
    :class="`pos-alert-bar--${tone}`"
  >
    <span v-if="message">
      <b>{{ message }}</b>
    </span>
    <div v-if="actions" class="alert-actions">
      <span v-html="actions"></span>
    </div>
  </div>
</template>

<style scoped>
.pos-alert-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 9px;
  font-size: var(--fs-xs);
  font-weight: 600;
  line-height: 1.45;
  margin-bottom: 4px;
}
.pos-alert-bar--coral {
  background: rgba(255, 107, 87, 0.11);
  border-top: 1.5px dashed var(--line-coral);
  border-right: 1.5px dashed var(--line-coral);
  border-bottom: 1.5px dashed var(--line-coral);
  border-left: 4px solid var(--coral);
  color: var(--text-sub);
}
.pos-alert-bar--amber {
  background: rgba(251, 191, 36, 0.11);
  border-top: 1.5px dashed var(--line-amber);
  border-right: 1.5px dashed var(--line-amber);
  border-bottom: 1.5px dashed var(--line-amber);
  border-left: 4px solid var(--amber);
  color: var(--text-sub);
}
.pos-alert-bar--neon {
  background: rgba(74, 222, 128, 0.11);
  border-top: 1.5px dashed var(--line-neon);
  border-right: 1.5px dashed var(--line-neon);
  border-bottom: 1.5px dashed var(--line-neon);
  border-left: 4px solid var(--neon);
  color: var(--text-sub);
}
.pos-alert-bar--sky {
  background: rgba(56, 189, 248, 0.11);
  border-top: 1.5px dashed var(--line-sky-border);
  border-right: 1.5px dashed var(--line-sky-border);
  border-bottom: 1.5px dashed var(--line-sky-border);
  border-left: 4px solid var(--sky);
  color: var(--text-sub);
}
.alert-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
</style>
