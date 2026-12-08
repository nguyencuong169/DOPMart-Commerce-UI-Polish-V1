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
<style scoped>
.commerce218-heading-copy{min-width:0;overflow-wrap:anywhere}
.section-heading--icon{display:flex;align-items:center;gap:var(--space-2)}
.section-heading--icon :deep(svg){flex:none}
.commerce218-section-action{min-height:var(--commerce-touch);overflow-wrap:anywhere;max-inline-size:100%}
.commerce218-section-action:focus-visible{outline:2px solid var(--commerce-focus);outline-offset:2px}
</style>
