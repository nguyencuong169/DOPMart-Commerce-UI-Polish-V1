<script setup lang="ts">
import { parseSellerSource, sellerSourceChoices, type SellerSource } from '../domain/seller'
defineProps<{ value:SellerSource; controls?:string }>()
const shortLabel={all:'Bên bán',dop:'DOP Mart',partner:'Liên kết'}
const emit=defineEmits<{change:[value:SellerSource]}>()
function pick(event:Event){
 emit('change',parseSellerSource((event.target as HTMLSelectElement).value))
}
</script>

<template>
 <label class="seller-source-filter">
  <span class="sr">Bên bán</span>
  <span class="seller-source-trigger" aria-hidden="true">{{ shortLabel[value] }} <span>▾</span></span>
  <select :value="value" :aria-controls="controls" @change="pick">
   <option v-for="[key,label] of sellerSourceChoices" :key="key" :value="key">{{ key==='all'?'Tất cả bên bán':label }}</option>
  </select>
 </label>
</template>

<style scoped>
.seller-source-filter{position:relative;display:inline-grid;min-width:0;flex:none;cursor:pointer}
.seller-source-trigger{
 display:inline-flex;align-items:center;justify-content:space-between;gap:var(--space-2);
 min-block-size:var(--hit);padding-inline:var(--space-3);border:1px solid var(--divider);
 border-radius:12px;background:var(--control-fill);color:inherit;
 font:650 clamp(.72rem,2.6vw,.82rem)/1 Be,Arial,sans-serif
}
.seller-source-filter select{
 position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer;color-scheme:dark
}
.seller-source-filter:focus-within .seller-source-trigger{outline:2px solid currentColor;outline-offset:2px}
</style>
