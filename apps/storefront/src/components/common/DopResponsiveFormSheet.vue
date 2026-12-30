<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { trapTab } from '../../utils/modalFocus';

const props=defineProps<{ enabled:boolean; titleId:string; busy?:boolean }>();
const emit=defineEmits<{ cancel:[] }>();
const mobile=ref(props.enabled && typeof window!=='undefined' && window.matchMedia('(max-width: 767px)').matches);
const host=ref<HTMLElement|null>(null);
let media:MediaQueryList|undefined;
let viewport:VisualViewport|undefined;
function updateViewport(){
  const el=host.value;
  if(!(el instanceof HTMLDialogElement)||!viewport)return;
  el.style.setProperty('--dop-sheet-viewport-height', viewport.height+'px');
  el.style.setProperty('--dop-sheet-bottom-offset',Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop)+'px');
}
async function openSheet(){
  await nextTick();
  const el=host.value;
  if(mobile.value&&el instanceof HTMLDialogElement){
    updateViewport();
    if(!el.open)el.showModal();
  }
  const title=document.getElementById(props.titleId);
  title?.focus({preventScroll:true});
  if(!mobile.value)title?.scrollIntoView({block:'start',behavior:'instant'});
}
function resize(){
  if(!media||mobile.value===media.matches)return;
  if(host.value instanceof HTMLDialogElement&&host.value.open)host.value.close();
  mobile.value=media.matches;
  void openSheet();
}
function cancel(event:Event){
  event.preventDefault();
  if(!props.busy)emit('cancel');
}
function keydown(event:KeyboardEvent){
  if(!mobile.value||!host.value)return;
  if(event.key==='Escape')event.stopPropagation();
  trapTab(event,host.value);
}
onMounted(()=>{
  if(!props.enabled)return;
  media=window.matchMedia('(max-width: 767px)');
  media.addEventListener('change',resize);
  viewport=window.visualViewport??undefined;
  viewport?.addEventListener('resize',updateViewport);
  viewport?.addEventListener('scroll',updateViewport);
  void openSheet();
});
onBeforeUnmount(()=>{
  media?.removeEventListener('change',resize);
  viewport?.removeEventListener('resize',updateViewport);
  viewport?.removeEventListener('scroll',updateViewport);
  if(host.value instanceof HTMLDialogElement&&host.value.open)host.value.close();
});
</script>
<template>
  <component :is="mobile?'dialog':'div'" ref="host"
    :class="mobile?'dop-responsive-form-sheet':'dop-responsive-form-host'"
    :aria-labelledby="mobile?titleId:undefined"
    :aria-modal="mobile||undefined" @cancel="cancel" @keydown="keydown">
    <slot />
  </component>
</template>
