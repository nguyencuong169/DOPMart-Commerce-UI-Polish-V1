<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
defineProps<{ count:number }>()
const desktop=matchMedia('(min-width:901px) and (min-height:640px)')
const wide=ref(desktop.matches)
const expanded=ref(false)
const resize=(event:MediaQueryListEvent)=>{wide.value=event.matches}
desktop.addEventListener('change',resize)
onUnmounted(()=>desktop.removeEventListener('change',resize))
</script>

<template>
  <section class="order-summary" aria-label="Chi tiết đơn">
    <button v-if="!wide" class="order-toggle" type="button" aria-controls="purchase-summary"
      :aria-expanded="expanded" @click="expanded=!expanded">
      {{ expanded ? 'Ẩn chi tiết' : 'Xem '+count+' món' }}
      <span aria-hidden="true">{{ expanded ? '−' : '+' }}</span>
    </button>
    <div id="purchase-summary" class="stack order-detail" :hidden="!wide&&!expanded"><slot /></div>
  </section>
</template>
