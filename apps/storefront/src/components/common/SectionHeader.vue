<script setup lang="ts">
defineProps<{
  kicker?: string;
  title: string;
  actionLabel?: string;
  headingId?: string;
}>()
const emit = defineEmits<{
  action: []
}>()
</script>
<template>
  <div class="section-head">
    <div v-if="kicker" class="section-kicker">{{ kicker }}</div>
    <h2 :class="['section-heading', { 'section-heading--icon': $slots.icon }]" :id="headingId">
      <slot name="icon" />
      {{ title }}
    </h2>
    <div v-if="$slots.eyebrow" class="section-eyebrow">
      <slot name="eyebrow" />
    </div>
    <button v-if="actionLabel" class="inline-link" @click="emit('action')">{{ actionLabel }}</button>
  </div>
</template>

<style scoped>
.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  flex-wrap: wrap;
}
.section-kicker {
  font-size: var(--text-xs);
  font-weight: 800;
  letter-spacing: 0.045em;
  color: var(--primary);
  background: var(--primary-soft);
  padding: var(--space-1-5) var(--space-4-5) var(--space-1-5) var(--space-3);
  clip-path: polygon(0 0, 100% 0, 94% 100%, 0 100%);
}
.section-heading {
  margin: 0;
  font-family: var(--font-heading);
  font-size: var(--text-xl);
  font-weight: 800;
  line-height: 1.25;
  color: var(--text-main);
  letter-spacing: -0.02em;
}
.section-eyebrow {
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--text-secondary);
  margin-top: var(--space-1);
}
.inline-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--primary);
  text-decoration: none;
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
}
.inline-link:hover {
  text-decoration: underline;
}
</style>
