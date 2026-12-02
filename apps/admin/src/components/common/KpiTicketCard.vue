<script setup lang="ts">
import ReceiptTicket from './ReceiptTicket.vue';
import type { KpiMetricItem } from '../../types/admin';

defineProps<{
  item: KpiMetricItem;
}>();

const emit = defineEmits<{
  (e: 'select', id: string): void;
}>();
</script>

<template>
  <ReceiptTicket :tone="item.tone || 'neon'" clickable @click="emit('select', item.id)">
    <div class="kpi-code mono">
      <span>{{ item.code }}</span>
      <span>{{ item.tag }}</span>
    </div>
    <p class="kpi-label">{{ item.label }}</p>
    <div class="kpi-val mono">{{ item.value }}</div>
    <div class="kpi-foot">
      <span class="kpi-delta mono" :class="`kpi-delta--${item.deltaTone || 'up'}`">
        {{ item.delta }}
      </span>
      <span v-if="item.hint" class="kpi-hint">{{ item.hint }}</span>
    </div>
  </ReceiptTicket>
</template>

<style scoped>
.kpi-code {
  display: flex;
  justify-content: space-between;
  font-size: var(--fs-2xs);
  font-weight: 700;
  color: var(--text-dim);
  margin-bottom: 4px;
}
.kpi-label {
  margin: 0;
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--text-sub);
}
.kpi-val {
  font-size: var(--fs-xl);
  font-weight: 800;
  color: var(--text-ink);
  margin: 6px 0 10px;
  letter-spacing: -0.02em;
}
.kpi-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: var(--fs-xs);
}
.kpi-delta {
  padding: 2px 8px;
  border-radius: 5px;
  font-size: var(--fs-2xs);
  font-weight: 800;
}
.kpi-delta--up {
  background: var(--neon-soft);
  color: var(--neon);
  border: 1px solid var(--neon-border);
}
.kpi-delta--warn {
  background: var(--amber-soft);
  color: var(--amber);
  border: 1px solid var(--amber-border);
}
.kpi-delta--coral {
  background: var(--coral-soft);
  color: var(--coral);
  border: 1px solid var(--coral-border);
}
.kpi-delta--sky {
  background: var(--sky-soft);
  color: var(--sky);
  border: 1px solid var(--sky-border);
}
.kpi-hint {
  color: var(--text-dim);
}
</style>