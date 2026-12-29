<script setup lang="ts">
import { computed, ref } from 'vue';
import { ArrowRight, Check, KeyRound, LoaderCircle, RotateCw, Search } from '@lucide/vue';

const props=withDefaults(defineProps<{
  label: string;
  mobileLabel?:string;
  phase?: 'idle'|'pending'|'waiting'|'checking'|'success'|'next'|'retry'|'recovery';
  variant?: 'primary'|'outline';
  type?: 'submit'|'button'|'reset';
  disabled?: boolean;
  icon?: 'arrow'|'key'|'none'|'search';
  describedBy?: string;
}>(), { phase:'idle', variant:'primary', type:'button', icon:'arrow' });
const button=ref<HTMLButtonElement>();
defineExpose({focus:()=>button.value?.focus()});
const locked=computed(()=>props.disabled||['pending','waiting','checking','success'].includes(props.phase));
const iconComponent=computed(()=>(props.phase==='pending'||props.phase==='checking')?LoaderCircle:props.phase==='success'?Check:props.phase==='waiting'?KeyRound:
  props.phase==='retry'&&props.icon!=='key'?RotateCw:props.phase==='recovery'||props.icon==='search'?Search:props.icon==='key'?KeyRound:props.icon==='arrow'?ArrowRight:null);
</script>

<template>
  <button ref="button" class="dop-async-button" :class="'dop-action-'+variant"
    :type="type" :disabled="locked" :data-phase="phase" :aria-busy="phase==='pending'||phase==='waiting'||phase==='checking'||undefined"
    :aria-describedby="describedBy">
    <span :key="phase+label" class="dop-action-copy">
      <component v-if="icon==='key' && iconComponent" :is="iconComponent" :size="18" aria-hidden="true" class="dop-action-icon" />
      <span :class="{ 'dop-action-desktop-copy': mobileLabel }">{{ label }}</span>
      <span v-if="mobileLabel" class="dop-action-mobile-copy">{{ mobileLabel }}</span>
      <component v-if="icon!=='key' && iconComponent" :is="iconComponent" :size="18" aria-hidden="true" class="dop-action-icon" />
    </span>
  </button>
</template>
