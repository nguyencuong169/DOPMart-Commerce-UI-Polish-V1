<script setup lang="ts">
defineProps<{
  tone?: 'primary' | 'amber' | 'coral' | 'sky' | 'ghost';
  disabled?: boolean;
}>();

const emit = defineEmits<{
  (e: 'click'): void;
}>();
</script>

<template>
  <button
    class="pos-btn"
    :class="[
      tone === 'primary' ? 'pos-btn--primary' : '',
      tone === 'amber' ? 'pos-btn--amber' : '',
      tone === 'coral' ? 'pos-btn--coral' : '',
      tone === 'sky' ? 'pos-btn--sky' : '',
      tone === 'ghost' ? 'pos-btn--ghost' : '',
      disabled ? 'disabled' : ''
    ]"
    @click="emit('click')"
    :disabled="disabled"
  >
    <slot />
  </button>
</template>

<style scoped>
.pos-btn {
  height: 36px;
  padding: 0 13px;
  border-radius: 8px;
  border: 1.5px solid var(--line-bright);
  border-top-style: dashed;
  border-right-style: dashed;
  border-bottom-style: dashed;
  background: var(--surface-elev);
  color: var(--text-ink);
  font-family: var(--font-sans);
  font-size: var(--fs-xs);
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
  white-space: nowrap;
  transition: transform 0.12s ease, border-color 0.14s ease, background-color 0.14s ease;
}
.pos-btn:hover {
  border-color: var(--neon);
  transform: translateY(-1px);
}
.pos-btn--primary {
  background: var(--neon);
  color: #07110A;
  border-style: solid;
  border-color: var(--neon);
  font-weight: 800;
}
.pos-btn--primary:hover {
  background: #6EE79B;
  border-color: #6EE79B;
}
.pos-btn--amber {
  background: var(--amber-soft);
  color: var(--amber);
  border-color: var(--line-amber-border);
}
.pos-btn--coral {
  background: var(--coral-soft);
  color: var(--coral);
  border-color: var(--line-coral-border);
}
.pos-btn--sky {
  background: var(--sky-soft);
  color: var(--sky);
  border-color: var(--line-sky-border);
}
.pos-btn--ghost {
  background: transparent;
  color: var(--text-sub);
}
.pos-btn--ghost:hover {
  background: var(--surface-elev);
}
.pos-btn:disabled {
  opacity: .55;
  cursor: not-allowed;
}
</style>