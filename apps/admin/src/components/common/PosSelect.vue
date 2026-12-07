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
  disabled?: boolean;
  invalid?: boolean;
  required?: boolean;
  id?: string;
  name?: string;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', val: string): void;
}>();
</script>

<template>
  <select
    class="pos-select"
    :class="{ 'pos-select--compact': compact, 'is-error': invalid }"
    :id="id"
    :name="name"
    :value="modelValue"
    :aria-label="ariaLabel"
    :aria-invalid="invalid ? 'true' : undefined"
    :required="required"
    :disabled="disabled"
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
  min-height: 40px;
}
.pos-select:focus-visible {
  border-color: var(--neon);
  box-shadow: 0 0 0 2px var(--neon-soft);
}
.pos-select:disabled {
  opacity: .55;
  cursor: not-allowed;
}
.pos-select.is-error,
.pos-select[aria-invalid="true"] {
  border-color: var(--coral);
}
.pos-select--compact {
  min-height: 31px;
  padding: 4px 28px 4px 10px;
}
@media (max-width: 640px) {
  .pos-select { min-height: 44px; font-size: 16px; }
  .pos-select--compact { min-height: 40px; }
}
.pos-select option {
  background-color: #10151D;
  color: #FFFFFF;
}
</style>