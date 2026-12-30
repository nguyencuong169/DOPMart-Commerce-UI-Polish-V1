<script setup lang="ts">
import { ArrowRight } from "@lucide/vue";
defineProps<{kicker?:string;title:string;description?:string;actionLabel?:string;headingId?:string;compact?:boolean}>();
const emit=defineEmits<{action:[]}>();
</script>
<template>
  <div class="section-head commerce218-section-head" :class="{ 'section-head--compact': compact }">
    <div class="commerce218-heading-copy">
      <p v-if="kicker && !compact" class="section-kicker">{{kicker}}</p>
      <slot name="before-title" />
      <h2 :class="['section-heading',{'section-heading--icon':$slots.icon}]" :id="headingId"><slot name="icon"/>{{title}}</h2>
      <p v-if="description && !compact" class="section-eyebrow shelf-description">{{description}}</p>
      <div v-else-if="$slots.eyebrow && !compact" class="section-eyebrow"><slot name="eyebrow"/></div>
    </div>
    <slot name="before-action" />
    <button v-if="actionLabel" type="button" class="btn-ghost inline-link commerce218-section-action" :aria-label="compact ? actionLabel + ' · ' + title : undefined" @click="emit('action')"><span>{{actionLabel}}</span><ArrowRight v-if="compact" :size="18" aria-hidden="true" /></button>
  </div>
</template>

<style scoped>
.section-head--compact { display:flex; align-items:center; justify-content:space-between; gap:var(--space-2); margin-block-end:var(--space-3); }
.section-head--compact .commerce218-heading-copy { min-width:0; }
.section-head--compact .section-heading { margin:0; font-size:var(--text-xl); line-height:var(--leading-tight); overflow-wrap:anywhere; }
.section-head--compact .commerce218-section-action { display:inline-flex; align-items:center; justify-content:center; gap:var(--space-1); min-width:var(--btn-height-md); min-height:var(--btn-height-md); padding:0 var(--space-2); flex-shrink:0; }
.section-head--compact .commerce218-section-action:focus-visible { outline:var(--focus-outline); outline-offset:2px; }
/* The label stays visible on phones: every shelf says "Xem tất cả", never a bare arrow. */
</style>
