<script setup lang="ts">
import { computed } from 'vue';
import { ArrowRight, Check, KeyRound, LoaderCircle, RotateCw } from '@lucide/vue';

const props=withDefaults(defineProps<{
  label: string;
  phase?: 'idle'|'pending'|'waiting'|'success'|'retry'|'recovery';
  variant?: 'primary'|'outline';
  type?: 'submit'|'button'|'reset';
  disabled?: boolean;
  icon?: 'arrow'|'key'|'none';
  describedBy?: string;
}>(), { phase:'idle', variant:'primary', type:'button', icon:'arrow' });
const locked=computed(()=>props.disabled||['pending','waiting','success'].includes(props.phase));
const iconComponent=computed(()=>props.phase==='pending'?LoaderCircle:props.phase==='success'?Check:props.phase==='waiting'?KeyRound:
  props.phase==='retry'&&props.icon!=='key'?RotateCw:props.icon==='key'?KeyRound:props.icon==='arrow'?ArrowRight:null);
</script>

<template>
  <button class="dop-async-button" :class="'dop-action-'+variant"
    :type="type" :disabled="locked" :data-phase="phase" :aria-busy="phase==='pending'||phase==='waiting'||undefined"
    :aria-describedby="describedBy">
    <span :key="phase+label" class="dop-action-copy">
      <component v-if="icon==='key' && iconComponent" :is="iconComponent" :size="18" aria-hidden="true" class="dop-action-icon" />
      <span>{{ label }}</span>
      <component v-if="icon!=='key' && iconComponent" :is="iconComponent" :size="18" aria-hidden="true" class="dop-action-icon" />
    </span>
  </button>
</template>
