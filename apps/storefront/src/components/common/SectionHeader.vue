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
    <button v-if="actionLabel" type="button" class="inline-link commerce218-section-action" :aria-label="compact ? actionLabel + ' · ' + title : undefined" @click="emit('action')"><span>{{actionLabel}}</span><ArrowRight v-if="compact" :size="18" aria-hidden="true" /></button>
  </div>
</template>

<style scoped>
.section-head--compact { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-block-end:12px; }
.section-head--compact .commerce218-heading-copy { min-width:0; }
.section-head--compact .section-heading { margin:0; font-size:clamp(18px,2vw,30px); line-height:1.2; overflow-wrap:anywhere; }
.section-head--compact .commerce218-section-action { display:inline-flex; align-items:center; justify-content:center; gap:5px; min-width:44px; min-height:44px; padding:0 6px; flex-shrink:0; }
.section-head--compact .commerce218-section-action:focus-visible { outline:2px solid var(--commerce-focus); outline-offset:2px; }
@media (max-width:767px) {
  .section-head--compact .commerce218-section-action > span { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }
}
</style>
