<script setup lang="ts">
defineProps<{ message: string; actionLabel?: string }>();
const emit = defineEmits<{ action: [] }>();
</script>
<template>
  <div class="empty-state">
    <p role="status">{{ message }}</p>
    <button
      v-if="actionLabel"
      class="empty-action"
      type="button"
      @click="emit('action')"
    >
      {{ actionLabel }}
    </button>
  </div>
</template>

<style scoped>
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-6) var(--space-4);
  text-align: center;
  color: var(--text-secondary);
}
.empty-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--primary);
  color: #fff;
  border: none;
  border-radius: var(--radius-pill);
  font-weight: 700;
  font-size: var(--text-sm);
  padding: var(--space-1-5) var(--space-5);
  min-height: var(--control-height-sm);
  cursor: pointer;
  transition: background-color var(--motion-fast) var(--ease-out);
}
.empty-action:hover {
  background: var(--primary-hover);
}
</style>
