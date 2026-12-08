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
  min-width: 0;
  margin-bottom: 4px;
}
@media (max-width: 1120px) {
  .pos-kpis {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 860px) {
  .pos-kpis {
    display: flex;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    gap: 10px;
    padding-bottom: 4px;
    scrollbar-width: none;
  }
  .pos-kpis::-webkit-scrollbar {
    display: none;
  }
  .pos-kpis :deep(> .receipt-ticket) {
    flex: 0 0 74%;
    scroll-snap-align: start;
  }
}
@media (max-width: 480px) {
  .pos-kpis :deep(> .receipt-ticket) {
    flex-basis: 84%;
  }
}
</style>
