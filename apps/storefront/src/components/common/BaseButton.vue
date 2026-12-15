<script setup lang="ts">
withDefaults(defineProps<{
  type?: 'button' | 'submit' | 'reset';
  variant?: 'primary' | 'outline' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  loading?: boolean;
}>(), { type: 'button', variant: 'primary', size: 'md', loading: false });
</script>
<template>
  <button
    :type="type"
    :disabled="disabled || loading"
    :aria-busy="loading || undefined"
    class="purchase-btn"
    :class="[variant === 'ghost' ? 'purchase-text-link' : 'purchase-btn-' + variant, 'ui-btn-' + size]"
  ><slot /></button>
</template>
<style scoped>
.ui-btn-sm { min-height: 36px; }
.ui-btn-md { min-height: 44px; }
.ui-btn-lg { min-height: 48px; }
button:focus-visible { outline: 2px solid var(--commerce-focus, var(--primary)); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { button { transition: none; } }
</style>
