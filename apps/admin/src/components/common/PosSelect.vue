<script setup lang="ts">
export interface SelectOption {
  label: string;
  value: string | number;
}

defineProps<{
  modelValue: string | number;
  options: SelectOption[];
  ariaLabel?: string;
  compact?: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', val: string): void;
}>();
</script>

<template>
  <select
    class="pos-select"
    :class="{ 'pos-select--compact': compact }"
    :value="modelValue"
    :aria-label="ariaLabel"
    @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)"
  >
    <option v-for="opt in options" :key="String(opt.value)" :value="opt.value">
      {{ opt.label }}
    </option>
  </select>
</template>

<style scoped>
.pos-select {
  appearance: none;
  -webkit-appearance: none;
  color-scheme: dark;
  background-color: var(--surface-pos);
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%239AA7BD' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 10px center;
  background-size: 14px 14px;
  border: 1.5px solid var(--line-crisp);
  border-radius: 8px;
  padding: 8px 32px 8px 12px;
  color: var(--text-ink);
  font-family: var(--font-sans);
  font-size: var(--fs-xs);
  font-weight: 700;
  cursor: pointer;
  outline: none;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
  min-height: 36px;
}
.pos-select:focus {
  border-color: var(--neon);
}
.pos-select--compact {
  min-height: 32px;
  padding: 4px 28px 4px 10px;
}
.pos-select option {
  background-color: #10151D;
  color: #FFFFFF;
}
@media (max-width: 860px) {
  .pos-select,
  .pos-select--compact {
    min-height: 44px;
    font-size: 16px;
    padding: 8px 34px 8px 12px;
  }
}
</style>