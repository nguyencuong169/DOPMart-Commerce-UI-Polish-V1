<script setup lang="ts">
import { ref } from 'vue';
defineProps<{ label: string; disabled?: boolean }>();
const emit = defineEmits<{ select: [event: Event] }>();
const input = ref<HTMLInputElement>();
</script>

<template>
  <span class="seller-image-picker">
    <button type="button" :aria-label="label" :disabled="disabled" @click="input?.click()"><slot>Đổi ảnh</slot></button>
    <input ref="input" type="file" hidden accept="image/jpeg,image/png,image/webp" :disabled="disabled" @change="emit('select', $event)" />
  </span>
</template>
