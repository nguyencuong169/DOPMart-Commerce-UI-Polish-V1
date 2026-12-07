<script setup lang="ts">
import type {PeriodKey} from '../../composables/periodFilter';
defineProps<{modelValue:PeriodKey}>();
const emit=defineEmits<{(e:'update:modelValue',v:PeriodKey):void}>();
const options:{value:PeriodKey;label:string}[]=[{value:'today',label:'Hôm nay'},{value:'week',label:'7 ngày'},{value:'month',label:'Tháng này'}];
</script>
<template><div class="pos-period-group" role="group" aria-label="Khoảng thời gian"><button v-for="o in options" :key="o.value" type="button" class="pos-period-btn" :class="{active:modelValue===o.value}" :aria-pressed="modelValue===o.value" @click="emit('update:modelValue',o.value)">{{o.label}}</button></div></template>
<style scoped>.pos-period-group {
    display: inline-flex;
    background: var(--surface-pos);
    border: 1.5px dashed var(--line-bright);
    border-radius: 9px;
    padding: 3px;
    gap: 3px;
  }

  .pos-period-btn {
    border: none;
    background: transparent;
    color: var(--text-sub);
    font-family: var(--font-mono);
    font-size: var(--fs-2xs);
    font-weight: 700;
    padding: 6px 11px;
    border-radius: 6px;
    cursor: pointer;
  }

  .pos-period-btn.active {
    background: var(--neon);
    color: #07100A;
    font-weight: 800;
  }
.pos-period-group{max-width:100%;overflow-x:auto}.pos-period-btn{white-space:nowrap;min-height:32px}@media(max-width:640px){.pos-period-btn{min-height:44px}}</style>
