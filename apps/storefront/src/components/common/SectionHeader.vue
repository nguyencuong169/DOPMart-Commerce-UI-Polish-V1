<script setup lang="ts">
defineProps<{kicker?:string;title:string;description?:string;actionLabel?:string;headingId?:string}>();
const emit=defineEmits<{action:[]}>();
</script>
<template>
  <div class="section-head commerce218-section-head">
    <div class="commerce218-heading-copy">
      <p v-if="kicker" class="section-kicker">{{kicker}}</p>
      <h2 :class="['section-heading',{'section-heading--icon':$slots.icon}]" :id="headingId"><slot name="icon"/>{{title}}</h2>
      <p v-if="description" class="section-eyebrow shelf-description">{{description}}</p>
      <div v-else-if="$slots.eyebrow" class="section-eyebrow"><slot name="eyebrow"/></div>
    </div>
    <button v-if="actionLabel" type="button" class="inline-link commerce218-section-action" @click="emit('action')">{{actionLabel}}</button>
  </div>
</template>
