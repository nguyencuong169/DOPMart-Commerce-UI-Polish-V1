<script setup lang="ts">
defineProps<{ title: string; description?: string }>()
</script>
<template>
  <div class="empty" role="status"><i class="spin" aria-hidden="true"></i><h3>{{ title }}</h3><p v-if="description">{{ description }}</p></div>
</template>
