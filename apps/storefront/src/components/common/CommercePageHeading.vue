<script setup lang="ts">
defineProps<{kicker:string;title:string;description:string}>();
</script>
<template>
  <header class="studio-page-heading">
    <div class="studio-page-copy">
      <p class="studio-page-kicker">{{kicker}}</p>
      <h1>{{title}}</h1>
      <p>{{description}}</p>
    </div>
    <div v-if="$slots.action" class="studio-page-actions"><slot name="action"/></div>
  </header>
</template>
