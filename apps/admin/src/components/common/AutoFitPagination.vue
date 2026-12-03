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
        class="btn-row mono"
        :disabled="props.currentPage <= 1"
        @click="goPrev"
      >
        ‹ Trước
      </button>
      <span class="mono">Trang {{ props.currentPage }} / {{ props.totalPages }}</span>
      <button
        type="button"
        class="btn-row mono"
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
}
.page-size-box,
.page-nav {
  display: flex;
  align-items: center;
  gap: 8px;
}
</style>
