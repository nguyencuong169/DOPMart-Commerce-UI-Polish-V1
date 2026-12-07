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

