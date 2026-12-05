<script setup lang="ts">
defineProps<{
  checked: boolean;
  label?: string;
}>()
const emit = defineEmits<{
  toggle: []
}>()
</script>
<template>
  <button
    class="dop-checkbox"
    :class="{ checked }"
    :aria-label="label"
    @click="emit('toggle')"
  >
    {{ checked ? '✓' : '' }}
  </button>
</template>

<style scoped>
.dop-checkbox {
  width: 20px;
  height: 20px;
  border-radius: 6px;
  border: 1.5px solid #cfc8ba;
  background-color: var(--bg-surface);
  color: var(--bg-surface);
  font-size: 12px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  background: none;
  border-color: var(--border-hairline);
  color: var(--text-main);
  padding: 0;
}
.dop-checkbox.checked {
  background-color: var(--primary);
  border-color: var(--primary);
}
</style>
