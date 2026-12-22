<script setup lang="ts">
import AppIcon from './AppIcon.vue'

defineProps<{ open:boolean; status:string; attention?:boolean }>()
defineEmits<{ toggle:[open:boolean] }>()
</script>

<template>
  <details class="checkout-offers" :open="open" @toggle="$emit('toggle', ($event.currentTarget as HTMLDetailsElement).open)">
    <summary id="checkout-offers-toggle">
      <AppIcon name="ticket" />
      <strong>Ưu đãi</strong>
      <span id="checkout-offers-status" :data-attention="!!attention">{{ status }}</span>
    </summary>
    <div class="checkout-offers-content"><slot /></div>
  </details>
</template>

<style scoped>
.checkout-offers{min-width:0;border-block:1px solid var(--divider)}
.checkout-offers>summary{
  min-height:var(--hit);display:grid;grid-template-columns:18px minmax(0,1fr) auto 8px;
  align-items:center;gap:var(--space-2);padding:var(--space-2) 1px;list-style:none;cursor:pointer;
}
.checkout-offers>summary::-webkit-details-marker{display:none}
.checkout-offers>summary::after{
  content:'';inline-size:7px;block-size:7px;border:solid currentColor;border-width:0 1px 1px 0;
  transform:translateY(-2px) rotate(45deg);
}
.checkout-offers[open]>summary::after{transform:translateY(2px) rotate(225deg)}
.checkout-offers>summary :deep(.ico){inline-size:18px;block-size:18px}
.checkout-offers>summary strong{font-size:var(--body);font-weight:650}
.checkout-offers>summary span{font-size:var(--label);color:var(--secondary);text-align:end;overflow-wrap:anywhere}
.checkout-offers>summary span[data-attention=true]{color:var(--on-brand);font-weight:650}
.checkout-offers-content{display:grid;gap:var(--space-3);padding-bottom:var(--space-3);min-width:0}
.checkout-offers-content :deep(.payment-voucher){
  border:0;border-radius:0;background:transparent;padding:0 0 var(--space-1);
}
</style>
