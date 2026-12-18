<script setup lang="ts">
defineProps<{kicker:string;title:string;description:string}>();
</script>
<template>
  <header class="purchase-heading commerce218-page-heading">
    <div class="commerce218-heading-copy">
      <p class="purchase-kicker">{{kicker}}</p>
      <h1 class="commerce-page-title">{{title}}</h1>
      <p>{{description}}</p>
    </div>
    <div v-if="$slots.action" class="commerce218-heading-actions"><slot name="action"/></div>
  </header>
</template>
