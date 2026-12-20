<script setup lang="ts">
defineProps<{ text: string }>();
</script>

<template>
  <span class="v2-motion-track" aria-hidden="true">
    <span v-for="copy in 2" :key="copy" class="v2-motion-track-lap">
      <span>{{ text }}</span><span>{{ text }}</span>
    </span>
  </span>
</template>
