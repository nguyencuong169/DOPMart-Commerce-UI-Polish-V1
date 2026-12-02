<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';

withDefaults(
  defineProps<{
    containerRef: any; // HTMLElement ref
    defaultSize?: number;
  }>(),
  {
    defaultSize: 5
  }
);

const isAutoFit = ref<boolean>(true);
const pageSize = ref<number>(computeInitialSize());

function computeInitialSize(): number {
  const el = containerRef.value;
  if (!el) return 5;
  const mobile = window.innerWidth <= 860;
  const rowHeight = mobile ? 168 : 94;
  const bottomReserve = mobile ? 84 : 28;
  const usableHeight = Math.max(rowHeight, window.innerHeight - el.getBoundingClientRect().top - bottomReserve - 135);
  return Math.max(3, Math.min(20, Math.floor(usableHeight / rowHeight)));
}

function recalculate() {
  if (!isAutoFit.value) return;
  const el = containerRef.value;
  if (!el) return;
  pageSize.value = computeInitialSize();
}

function setManualPageSize(size: number) {
  isAutoFit.value = false;
  pageSize.value = Math.max(1, size);
}

function enableAutoFit() {
  isAutoFit.value = true;
  recalculate();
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
        v-model="pageSize"
        aria-label="Số SKU mỗi trang"
        @change="setManualPageSize(Number($event.target.value))"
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
        :disabled="currentPage <= 1"
        @click="currentPage = Math.max(1, currentPage - 1)"
      >
        ‹ Trước
      </button>
      <span class="mono">Trang {{ currentPage }} / {{ totalPages }}</span>
      <button
        type="button"
        class="btn-row mono"
        :disabled="currentPage >= totalPages"
        @click="currentPage = Math.min(totalPages, currentPage + 1)"
      >
        Sau ›
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps<{
  currentPage: number;
  totalPages: number;
}>();
</script>