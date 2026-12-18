<script setup lang="ts">
const props = defineProps<{ page: number; totalPages: number; label: string }>();
const emit = defineEmits<{ 'update:page': [page: number] }>();
function change(offset: number) {
  const next = props.page + offset;
  if (next > 0 && next <= props.totalPages) emit('update:page', next);
}
</script>

<template>
  <nav class="pos-page-nav" :aria-label="label">
    <button type="button" class="act-btn" :disabled="page <= 1" @click="change(-1)">‹ Trước</button>
    <span class="mono" aria-live="polite">Trang {{ page }} / {{ totalPages }}</span>
    <button type="button" class="act-btn" :disabled="page >= totalPages" @click="change(1)">Sau ›</button>
  </nav>
</template>

<style scoped>
.pos-page-nav {
  display: flex;
  flex-shrink: 0;
  justify-content: flex-end;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: var(--fs-xs);
}
@media (max-width: 860px) {
  .pos-page-nav { justify-content: space-between; width: 100%; }
  .pos-page-nav .act-btn { min-height: 44px; }
}
</style>
