<script setup lang="ts">
defineProps<{
  buttons?: any;
}>();

const emit = defineEmits<{
  (e: 'click', btn: any): void;
}>();
</script>

<template>
  <div class="act-group">
    <slot name="before" />
    <button
      v-for="(btn, idx) in buttons"
      :key="idx"
      type="button"
      class="act-btn"
      :class="[
        btn.tone ? `act-btn--${btn.tone}` : '',
        btn.disabled ? 'disabled' : '',
      ]"
      :disabled="btn.disabled"
      @click="emit('click', btn)"
    >
      {{ btn.label }}
    </button>
    <slot name="after" />
  </div>
</template>

<style scoped>
.act-group {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.act-btn {
  padding: 5px 9px;
  border-radius: var(--radius-sm);
  border: 1.5px solid var(--line-bright);
  background: var(--surface-elev);
  color: var(--text-ink);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  cursor: pointer;
  transition: all 0.14s ease;
  white-space: nowrap;
}
.act-btn:hover:not(:disabled) {
  border-color: var(--neon);
  color: var(--neon);
}
.act-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.act-btn--primary {
  background: var(--neon);
  color: #07110A;
  border-style: solid;
  border-color: var(--neon);
  font-weight: 800;
}
.act-btn--primary:hover:not(:disabled) {
  background: #6EE79B;
  color: #07110A;
}
.act-btn--amber {
  border-color: var(--line-coral-border);
  color: var(--coral);
  background: var(--coral-soft);
}
.act-btn--amber:hover:not(:disabled) {
  background: var(--coral);
  color: #ffffff;
}
.act-btn--coral {
  border-color: var(--line-coral-border);
  color: var(--coral);
  background: var(--coral-soft);
}
.act-btn--coral:hover:not(:disabled) {
  background: var(--coral);
  color: #ffffff;
}
.act-btn--sky {
  background: var(--sky-soft);
  color: var(--sky);
  border-color: var(--line-sky-border);
}
.act-btn--sky:hover:not(:disabled) {
  background: var(--sky);
  color: #07110A;
}
.act-btn--ghost {
  background: transparent;
  color: var(--text-sub);
}
.act-btn--ghost:hover:not(:disabled) {
  background: var(--surface-elev);
}
</style>
