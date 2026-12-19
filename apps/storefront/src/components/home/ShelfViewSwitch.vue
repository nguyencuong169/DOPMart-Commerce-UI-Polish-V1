<script setup lang="ts">
import { LayoutGrid, Rows3 } from '@lucide/vue';

export type ShelfView = 'list' | 'grid';

defineProps<{ modelValue: ShelfView; label: string }>();
const emit = defineEmits<{ 'update:modelValue': [value: ShelfView] }>();

const options: { value: ShelfView; text: string }[] = [
  { value: 'list', text: 'Xem dạng danh sách' },
  { value: 'grid', text: 'Xem dạng lưới' },
];
</script>
<template>
  <div class="shelf-view-switch" role="group" :aria-label="label">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      class="shelf-view-switch-button"
      :class="{ 'is-active': modelValue === option.value }"
      :aria-pressed="modelValue === option.value"
      :aria-label="option.text"
      :title="option.text"
      @click="emit('update:modelValue', option.value)"
    >
      <Rows3 v-if="option.value === 'list'" :size="18" aria-hidden="true" />
      <LayoutGrid v-else :size="18" aria-hidden="true" />
    </button>
  </div>
</template>
