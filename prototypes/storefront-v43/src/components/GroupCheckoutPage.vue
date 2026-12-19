<script setup lang="ts">
import TaskBrand from './TaskBrand.vue'

defineProps<{ title:string; groupName?:string; room?:boolean; backLabel:string; busy?:boolean }>()
defineEmits<{ back:[] }>()
</script>

<template>
 <main id="v43-group-checkout-page" :data-stage="room ? 'room' : 'checkout'" aria-labelledby="group-page-title">
  <header class="dialog-head group-page-head">
   <div class="group-page-wrap group-page-header">
    <button type="button" class="icon-btn" :aria-label="backLabel" :disabled="busy" @click="$emit('back')">
     <span class="line-mark" aria-hidden="true"></span>
    </button>
    <div>
     <p v-if="groupName" class="group-page-eyebrow">{{ groupName }}</p>
     <h1 class="signature-title signature-display" id="group-page-title" tabindex="-1">{{ title }}</h1>
    </div>
    <TaskBrand />
   </div>
  </header>
  <div class="dialog-content group-page-body">
   <div class="group-page-wrap"><slot /></div>
  </div>
  <footer v-if="$slots.footer" class="dialog-foot group-page-footer">
   <div class="group-page-wrap group-page-actions"><slot name="footer" /></div>
  </footer>
 </main>
</template>
