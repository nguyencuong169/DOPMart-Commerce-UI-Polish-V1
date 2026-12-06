<script setup lang="ts">
import type { KpiMetricItem } from '../../types/admin';

defineProps<{
  items: KpiMetricItem[];
}>();

const emit = defineEmits<{
  (e: 'select', id: string): void;
}>();
</script>

<template>
  <section class="pos-kpis" aria-label="Chỉ số vận hành">
    <KpiTicketCard
      v-for="item in items"
      :key="item.id"
      :item="item"
      @select="emit('select', item.id)"
    />
  </section>
</template>

<style scoped>
.pos-kpis {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
  width: 100%;
  margin-bottom: 4px;
}
</style>
