<script setup lang="ts">
defineProps<{kicker?:string;title:string;description?:string}>();
</script>
<template>
  <header class="purchase-heading commerce218-page-heading">
    <div class="commerce218-heading-copy">
      <p v-if="kicker" class="purchase-kicker">{{kicker}}</p>
      <h1>{{title}}</h1>
      <p v-if="description">{{description}}</p>
    </div>
    <div v-if="$slots.action" class="commerce218-heading-actions"><slot name="action"/></div>
  </header>
</template>
