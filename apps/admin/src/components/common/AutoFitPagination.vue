<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';

const props = withDefaults(
  defineProps<{
    containerRef: any;
    defaultSize?: number;
    currentPage: number;
    totalPages: number;
  }>(),
  {
    defaultSize: 5
  }
);

const emit = defineEmits<{
  (e: 'update:pageSize', val: number): void;
  (e: 'update:currentPage', val: number): void;
}>();

const isAutoFit = ref<boolean>(true);
const pageSize = ref<number>(props.defaultSize);

function computeFitSize(): number {
  const el = props.containerRef.value;
  if (!el || typeof window === 'undefined') return props.defaultSize;

  const mobile = window.innerWidth <= 860;
  const rowHeight = mobile ? 168 : 94;
  const bottomReserve = mobile ? 84 : 28;
  const rect = el.getBoundingClientRect();
  const usableHeight = Math.max(
    rowHeight,
    window.innerHeight - rect.top - bottomReserve - 135
  );
  return Math.max(3, Math.min(20, Math.floor(usableHeight / rowHeight)));
}

function recalculate() {
  if (!isAutoFit.value) return;
  pageSize.value = computeFitSize();
  emit('update:pageSize', pageSize.value);
}

function setManualPageSize(size: number) {
  isAutoFit.value = false;
  pageSize.value = Math.max(1, size);
  emit('update:pageSize', pageSize.value);
}

function enableAutoFit() {
  isAutoFit.value = true;
  recalculate();
}

function goPrev() {
  if (props.currentPage > 1) {
    emit('update:currentPage', props.currentPage - 1);
  }
}

function goNext() {
  if (props.currentPage < props.totalPages) {
    emit('update:currentPage', props.currentPage + 1);
  }
}

onMounted(() => {
  recalculate();
  window.addEventListener('resize', recalculate);
});

onUnmounted(() => {
  window.removeEventListener('resize', recalculate);
});
</script>

<template>
  <div class="pagination-row">
    <div class="page-size-box">
      <span>Số dòng/trang:</span>
      <select
        class="page-size-select"
        :value="pageSize"
        aria-label="Số SKU mỗi trang"
        @change="setManualPageSize(Number(($event.target as HTMLSelectElement).value))"
      >
        <option value="5">5 SKU</option>
        <option value="8">8 SKU</option>
        <option value="12">12 SKU</option>
      </select>
    </div>

    <div class="page-nav">
      <button
        type="button"
        class="act-btn"
        :disabled="props.currentPage <= 1"
        @click="goPrev"
      >
        ‹ Trước
      </button>
      <span class="mono">Trang {{ props.currentPage }} / {{ props.totalPages }}</span>
      <button
        type="button"
        class="act-btn"
        :disabled="props.currentPage >= props.totalPages"
        @click="goNext"
      >
        Sau ›
      </button>
    </div>
  </div>
</template>

<style scoped>
.pagination-row {
  margin-top: auto;
  padding-top: 12px;
  border-top: 1.5px dashed var(--line-crisp);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  font-size: var(--fs-xs);
  min-width: 0;
}
.page-size-box,
.page-nav {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.page-size-select {
  min-height: 32px;
  min-width: 96px;
  background-color: var(--bg-pos);
  color: var(--text-ink);
  border: 1.5px dashed var(--line-bright);
  border-radius: 8px;
  padding: 5px 28px 5px 10px;
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  color-scheme: dark;
  appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none' stroke='%23aeb8c8' stroke-width='1.5'%3E%3Cpath d='m2 4 4 4 4-4'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 9px center;
  cursor: pointer;
}
.page-size-select:focus-visible {
  outline: 2px solid var(--sky);
  outline-offset: 2px;
}
@media (max-width: 640px) {
  .pagination-row {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
  }
  .page-size-box,
  .page-nav {
    width: 100%;
    justify-content: space-between;
  }
  .page-size-select {
    min-height: 44px;
    font-size: 16px;
    min-width: 112px;
  }
  .page-nav .act-btn {
    min-height: 44px;
    min-width: 84px;
  }
}
</style>
