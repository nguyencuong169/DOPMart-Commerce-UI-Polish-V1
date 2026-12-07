<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    lines?: number;
    blocks?: number;
  }>(),
  {
    lines: 3,
    blocks: 1,
  }
);

function skeletonWidth(i: number): string {
  const widths = ['48%', '32%', '60%', '44%', '28%', '52%'];
  return widths[(i - 1) % widths.length];
}

function skeletonHeight(i: number): string {
  const heights = ['88px', '120px', '56px'];
  return heights[(i - 1) % heights.length];
}
</script>

<template>
  <div class="pos-skeleton" role="status" aria-live="polite" aria-label="Đang tải dữ liệu">
    <div
      v-for="i in lines"
      :key="i"
      class="skeleton-line"
      :style="{ width: skeletonWidth(i) }"
    ></div>
    <div
      v-for="i in blocks"
      :key="`b-${i}`"
      class="skeleton-block"
      :style="{ height: skeletonHeight(i) }"
    ></div>
  </div>
</template>

<style scoped>
.pos-skeleton {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 0;
}
.skeleton-line {
  height: 10px;
  border-radius: 5px;
  background: var(--surface-elev);
  border: 1px dashed var(--line-bright);
}
.skeleton-block {
  border-radius: 10px;
  background: var(--surface-elev);
  border: 1px dashed var(--line-bright);
}
</style>
