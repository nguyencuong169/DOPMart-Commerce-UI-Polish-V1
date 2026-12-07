<script setup lang="ts">
import type { TicketTone } from '../../types/admin';

withDefaults(
  defineProps<{
    label?: string;
    tone?: TicketTone;
    size?: 'sm' | 'md';
    small?: boolean;
  }>(),
  {
    label: '',
    tone: 'neon',
    size: 'md',
    small: false,
  }
);
</script>

<template>
  <span
    class="tag-pos"
    :class="[
      `tag-pos--${tone}`,
      size === 'sm' || small ? 'tag-pos-small' : '',
    ]"
  >
    {{ label }}
  </span>
</template>

<style scoped>
.tag-pos {
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 800;
  padding: 2px 8px;
  border-radius: 5px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}
.tag-pos--neon {
  background: var(--neon-soft);
  color: var(--neon);
  border: 1px dashed var(--line-neon);
}
.tag-pos--amber {
  background: var(--amber-soft);
  color: var(--amber);
  border: 1px dashed var(--line-amber);
}
.tag-pos--coral {
  background: var(--coral-soft);
  color: var(--coral);
  border: 1px dashed var(--line-coral);
}
.tag-pos--sky {
  background: var(--sky-soft);
  color: var(--sky);
  border: 1px dashed rgba(56, 189, 248, 0.45);
}
.tag-pos-small {
  font-size: var(--fs-2xs);
  padding: 2px 6px;
}
</style>
