<script setup lang="ts">
const props=withDefaults(defineProps<{modelValue:number; min?:number; max?:number; disabled?:boolean; label?:string}>(),{min:1,max:Infinity,label:'Số lượng'});
const emit=defineEmits<{ 'update:modelValue':[value:number] }>();
function change(delta:number){
  if(props.disabled)return;
  const next=delta<0
    ? Math.max(props.min,props.modelValue+delta)
    : Math.min(props.max,Math.max(props.min,props.modelValue+delta));
  if(next!==props.modelValue && next>=props.min)emit('update:modelValue',next);
}
</script>
<template>
  <div class="purchase-quantity" role="group" :aria-label="label">
    <button type="button" :disabled="disabled || modelValue<=min" :aria-label="'Giảm '+label.toLowerCase()" @click="change(-1)">−</button>
    <output aria-live="polite">{{ modelValue }}</output>
    <button type="button" :disabled="disabled || modelValue>=max" :aria-label="'Tăng '+label.toLowerCase()" @click="change(1)">+</button>
  </div>
</template>
