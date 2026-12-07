<script setup lang="ts">
withDefaults(defineProps<{
  tone?: 'primary' | 'neon' | 'amber' | 'coral' | 'sky' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  type?: 'button' | 'submit' | 'reset';
}>(), { tone: 'ghost', disabled: false, loading: false, type: 'button' });

const emit = defineEmits<{ (e: 'click'): void }>();
</script>

<template>
  <button
    class="pos-btn"
    :class="[
      tone === 'primary' || tone === 'neon' ? 'pos-btn--primary' : '',
      tone === 'amber' ? 'pos-btn--amber' : '',
      tone === 'coral' ? 'pos-btn--coral' : '',
      tone === 'sky' ? 'pos-btn--sky' : '',
      tone === 'ghost' ? 'pos-btn--ghost' : ''
    ]"
    :type="type"
    :disabled="disabled || loading"
    :aria-busy="loading ? 'true' : undefined"
    @click="emit('click')"
  >
    <span v-if="loading" class="pos-btn__loading" aria-hidden="true"></span>
    <slot />
  </button>
</template>
