<script setup lang="ts">
import ReceiptTicket from './ReceiptTicket.vue';
import type { KpiMetricItem } from '../../types/admin';

withDefaults(defineProps<{
  item: KpiMetricItem;
  interactive?: boolean;
}>(), { interactive: true });

const emit = defineEmits<{
  (e: 'select', id: string): void;
}>();
</script>

<template>
  <ReceiptTicket
    :tone="item.tone || 'neon'"
    :class="{ 'kpi-card--hero': item.hero }"
    :clickable="interactive"
    @click="emit('select', item.id)"
  >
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
.kpi-card--hero {
  background: linear-gradient(135deg, var(--surface-elev) 0%, rgba(74, 222, 128, 0.08) 100%);
}
.kpi-card--hero .kpi-val {
  font-size: clamp(22px, 5vw, 28px);
  color: var(--neon);
}
.kpi-code {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px 8px;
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
  overflow-wrap: anywhere;
}
.kpi-val {
  font-size: clamp(18px, 4.4vw, var(--fs-xl));
  font-weight: 800;
  color: var(--text-ink);
  margin: 6px 0 10px;
  letter-spacing: -0.02em;
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;
}
.kpi-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 8px;
  font-size: var(--fs-xs);
}
.kpi-delta {
  padding: 2px 8px;
  border-radius: 5px;
  font-size: var(--fs-2xs);
  font-weight: 800;
  max-width: 100%;
  overflow-wrap: anywhere;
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
  white-space: nowrap;
}
</style>