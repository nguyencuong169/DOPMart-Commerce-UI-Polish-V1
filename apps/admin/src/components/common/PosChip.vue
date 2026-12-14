<script setup lang="ts">
defineProps<{
  modelValue: string;
  options: { label: string; value: string }[];
  ariaLabel?: string;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', val: string): void;
}>();
</script>

<template>
  <div class="pos-chip">
    <button
      v-for="opt in options"
      :key="opt.value"
      type="button"
      class="pos-chip-btn"
      :class="{ active: modelValue === opt.value }"
      @click="emit('update:modelValue', opt.value)"
      :aria-label="ariaLabel"
    >
      {{ opt.label }}
    </button>
  </div>
</template>

<style scoped>
.pos-chip {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-width: 100%;
  min-width: 0;
}
.pos-chip-btn {
  min-height: 36px;
  padding: 6px 12px;
  border-radius: 20px;
  border: 1px solid var(--line-crisp);
  background: var(--surface-pos);
  color: var(--text-sub);
  font-size: var(--fs-xs);
  font-weight: 700;
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}
.pos-chip-btn:hover {
  border-color: var(--line-bright);
  color: var(--text-ink);
}
.pos-chip-btn.active {
  background: var(--neon);
  color: #07110A;
  border-color: var(--neon);
}
@media (max-width: 640px) { .pos-chip-btn { min-height: 44px; } }
</style>