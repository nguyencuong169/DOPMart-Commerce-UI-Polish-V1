<script setup lang="ts">
const props=withDefaults(defineProps<{modelValue:number; min?:number; max?:number}>(),{min:1,max:Infinity});
const emit=defineEmits<{ 'update:modelValue':[value:number] }>();
function change(delta:number){const next=Math.min(props.max,Math.max(props.min,props.modelValue+delta));if(next!==props.modelValue)emit('update:modelValue',next);}
</script>
<template><div><button type="button" aria-label="Giảm số lượng" @click="change(-1)">−</button><span>{{ modelValue }}</span><button type="button" aria-label="Tăng số lượng" @click="change(1)">+</button></div></template>
