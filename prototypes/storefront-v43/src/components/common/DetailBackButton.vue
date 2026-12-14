<script setup lang="ts">
defineProps<{ label: string; destination: string }>()
</script>

<template>
  <button type="button" class="return-list" data-act="back" :aria-label="'Quay lại ' + destination">
    <span class="line-mark" aria-hidden="true"></span>{{ label }}
  </button>
</template>
