<script setup lang="ts">
import { computed, ref } from 'vue';
import { ArrowRight, Check, KeyRound, LoaderCircle, RotateCw, Search, ShoppingCart, Plus, Trash2, Copy } from '@lucide/vue';

const props=withDefaults(defineProps<{
  label: string;
  /** Reserve intrinsic space for alternate labels, including their status icon. */
  phaseLabels?: readonly string[];
  mobileLabel?:string;
  phase?: 'idle'|'pending'|'waiting'|'checking'|'success'|'next'|'retry'|'recovery';
  variant?: 'primary'|'outline'|'danger'|'ghost';
  type?: 'submit'|'button'|'reset';
  disabled?: boolean;
  icon?: 'arrow'|'key'|'none'|'search'|'cart'|'plus'|'trash'|'copy'|'refresh';
  iconOnly?: boolean;
  describedBy?: string;
}>(), { phase:'idle', variant:'primary', type:'button', icon:'arrow' });
const v1 = __STOREFRONT_DESIGN__ === 'v1';
const button=ref<HTMLButtonElement>();
defineExpose({focus:(options?:FocusOptions)=>button.value?.focus(options)});
const locked=computed(()=>props.disabled||['pending','waiting','checking','success'].includes(props.phase));
const iconComponent=computed(()=>(props.phase==='pending'||props.phase==='checking')?LoaderCircle:props.phase==='success'?Check:props.phase==='waiting'?KeyRound:
  props.phase==='retry'&&props.icon!=='key'?RotateCw:props.phase==='recovery'||props.icon==='search'?Search:props.icon==='key'?KeyRound:props.icon==='arrow'?ArrowRight:props.icon==='cart'?ShoppingCart:props.icon==='plus'?Plus:props.icon==='trash'?Trash2:props.icon==='copy'?Copy:props.icon==='refresh'?RotateCw:null);
</script>

<template>
  <button ref="button" class="dop-async-button" :class="['dop-action-'+variant, {'dop-action-icon-only':iconOnly, 'dop-action-stack':v1 && !iconOnly && phaseLabels?.length}]"
    :type="type" :disabled="locked" :data-phase="phase" :aria-busy="phase==='pending'||phase==='waiting'||phase==='checking'||undefined"
    :aria-describedby="describedBy" :aria-label="iconOnly ? label : undefined">
    <template v-if="v1 && !iconOnly && phaseLabels?.length">
      <span v-for="text in phaseLabels" :key="text" class="dop-action-measure" aria-hidden="true" :data-label="text" />
    </template>
    <span :key="v1 ? undefined : phase+label" class="dop-action-copy">
      <component v-if="(icon==='key'||icon==='cart') && iconComponent" :is="iconComponent" :size="18" aria-hidden="true" class="dop-action-icon" />
      <span :class="{ 'dop-action-desktop-copy': mobileLabel, 'dop-field-sr-only': iconOnly }">{{ label }}</span>
      <span v-if="mobileLabel&&!iconOnly" class="dop-action-mobile-copy">{{ mobileLabel }}</span>
      <component v-if="icon!=='key' && icon!=='cart' && iconComponent" :is="iconComponent" :size="18" aria-hidden="true" class="dop-action-icon" />
      <slot />
    </span>
  </button>
</template>
