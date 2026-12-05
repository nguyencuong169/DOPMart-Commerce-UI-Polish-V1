<script setup lang="ts">
defineProps<{
  subtitle?: string;
}>()
</script>
<template>
  <div class="commerce-hero-col">
    <div>
      <slot name="title">
        <h1 class="commerce-page-title">
          <slot />
        </h1>
      </slot>
      <slot name="subtitle">
        <p v-if="subtitle" class="commerce-page-sub">{{ subtitle }}</p>
      </slot>
    </div>
    <div class="commerce-mascot-wrap">
      <slot name="mascot" />
    </div>
  </div>
</template>

<style scoped>
.commerce-hero-col {
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
  align-items: flex-start;
}
.commerce-page-title {
  margin: 0;
  font-size: 26px;
  font-weight: 800;
  line-height: 1.2;
  color: var(--text-main);
}
.commerce-page-title span {
  color: var(--primary);
}
.commerce-page-sub {
  font-size: 14px;
  color: var(--text-muted);
  margin: 0;
}
.commerce-mascot-wrap {
  display: flex;
  justify-content: center;
  flex-shrink: 0;
}
</style>
