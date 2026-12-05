<script setup lang="ts">
defineProps<{
  stepperSlot?: boolean;
}>()
</script>
<template>
  <section class="commerce-view active">
    <div class="container">
      <slot name="stepper" v-if="stepperSlot" />
      <div class="commerce-layout-3col">
        <slot name="hero" />
        <slot name="center" />
        <slot name="summary" />
      </div>
    </div>
  </section>
</template>
