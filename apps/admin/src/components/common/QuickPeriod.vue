<script setup lang="ts">
import type {PeriodKey} from '../../composables/periodFilter';
defineProps<{modelValue:PeriodKey}>();
const emit=defineEmits<{(e:'update:modelValue',v:PeriodKey):void}>();
const options:{value:PeriodKey;label:string}[]=[{value:'today',label:'Hôm nay'},{value:'week',label:'7 ngày'},{value:'month',label:'Tháng này'}];
</script>
<template><div class="quick-period" role="group" aria-label="Khoảng thời gian"><button v-for="o in options" :key="o.value" type="button" class="pos-btn" :class="{'pos-btn--neon':modelValue===o.value}" :aria-pressed="modelValue===o.value" @click="emit('update:modelValue',o.value)">{{o.label}}</button></div></template>
<style scoped>.quick-period{display:flex;flex-wrap:wrap;gap:4px;max-width:100%;min-width:0}.quick-period button{white-space:nowrap;min-height:36px}@media(max-width:640px){.quick-period button{min-height:44px}}</style>
