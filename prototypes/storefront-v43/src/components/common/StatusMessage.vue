<script setup lang="ts">
defineProps<{ tone?: 'error' | 'success' | 'info' }>()
</script>

<template>
  <p class="common-message" :class="tone ?? 'info'" :role="tone === 'error' ? 'alert' : 'status'"><slot /></p>
</template>
