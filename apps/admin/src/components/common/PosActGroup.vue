<script setup lang="ts">
interface ActionButton {
  label: string;
  tone?: 'primary' | 'neon' | 'amber' | 'coral' | 'sky' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  title?: string;
  [key: string]: unknown;
}
withDefaults(defineProps<{ buttons?: ActionButton[] }>(), { buttons: () => [] });
const emit = defineEmits<{ (e: 'click', btn: ActionButton): void }>();
</script>
<template>
  <div class="act-group">
    <slot name="before" />
    <button v-for="(btn, idx) in buttons" :key="idx" type="button" class="act-btn"
      :class="[btn.tone ? `act-btn--${btn.tone === 'neon' ? 'primary' : btn.tone}` : '', { 'is-loading': btn.loading }]"
      :disabled="btn.disabled || btn.loading" :aria-busy="btn.loading ? 'true' : undefined" :title="btn.title"
      @click="emit('click', btn)">
      <span v-if="btn.loading" class="act-btn__loading" aria-hidden="true"></span>{{ btn.label }}
    </button>
    <slot name="after" />
  </div>
</template>
<style scoped>
.act-btn__loading{display:inline-block;width:11px;height:11px;border:1.5px solid currentColor;border-right-color:transparent;border-radius:50%;animation:act-button-spin .7s linear infinite;vertical-align:-1px}
@keyframes act-button-spin{to{transform:rotate(360deg)}}
@media(prefers-reduced-motion:reduce){.act-btn__loading{animation-duration:1.8s}}
</style>