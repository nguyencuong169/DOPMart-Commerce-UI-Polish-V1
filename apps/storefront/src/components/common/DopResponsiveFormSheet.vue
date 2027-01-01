<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onUnmounted, ref, watch } from 'vue';
import type { gsap } from 'gsap';
import { trapTab } from '../../utils/modalFocus';

defineOptions({ inheritAttrs:false });
const v1=typeof __STOREFRONT_DESIGN__==='undefined'||__STOREFRONT_DESIGN__==='v1';
const props=withDefaults(defineProps<{ enabled:boolean; titleId:string; busy?:boolean; open?:boolean; inline?:boolean; modalPlacement?:'responsive'|'center'|'bottom'|'side'; initialFocus?:string; dismissOnBackdrop?:boolean }>(),{open:true,modalPlacement:'responsive'});
const emit=defineEmits<{ cancel:[]; closed:[] }>();
const mobile=ref(props.enabled && !props.inline && typeof window!=='undefined' && window.matchMedia('(max-width: 767px)').matches);
const nativeModal=computed(()=>props.enabled&&!props.inline&&(mobile.value||props.modalPlacement!=='responsive'));
const host=ref<HTMLElement|null>(null);
let media:MediaQueryList|undefined;
let viewport:VisualViewport|undefined;
let disposed=false;
function updateViewport(){
  const el=host.value;
  if(!(el instanceof HTMLDialogElement)||!viewport)return;
  el.style.setProperty('--dop-sheet-viewport-height', viewport.height+'px');
  el.style.setProperty('--dop-sheet-bottom-offset',Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop)+'px');
}
async function openSheet(el:HTMLElement){
  await nextTick();
  if(disposed || !props.open || host.value!==el)return;
  if(el instanceof HTMLDialogElement){
    updateViewport();
    if(!el.open)el.showModal();
  }
  const title=document.getElementById(props.titleId);
  const focusTarget=props.initialFocus?el.querySelector<HTMLElement>(props.initialFocus)??title:title;
  focusTarget?.focus({preventScroll:true});
  if(!(el instanceof HTMLDialogElement))title?.scrollIntoView({block:props.inline?'nearest':'start',behavior:'instant'});
}
function resize(){
  if(props.inline||!media||mobile.value===media.matches)return;
  if(props.modalPlacement==='responsive'&&host.value instanceof HTMLDialogElement&&host.value.open)host.value.close();
  mobile.value=media.matches;updateViewport();
}
function cancel(event:Event){
  event.preventDefault();
  if(props.open&&!props.busy)emit('cancel');
}
function keydown(event:KeyboardEvent){
  if(props.inline){
    if(event.key==='Escape'&&props.open){event.preventDefault();event.stopPropagation();if(!props.busy)emit('cancel');}
    return;
  }
  if(!nativeModal.value||!host.value)return;
  if(event.key==='Escape')event.stopPropagation();
  trapTab(event,host.value);
}
function backdropClick(event:MouseEvent){
  if(!props.dismissOnBackdrop||!nativeModal.value||event.target!==host.value||!host.value)return;
  const rect=host.value.getBoundingClientRect();
  if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)cancel(event);
}
function stopViewport(){
  media?.removeEventListener('change',resize);
  viewport?.removeEventListener('resize',updateViewport);
  viewport?.removeEventListener('scroll',updateViewport);
  media=undefined;viewport=undefined;
}
// The list of closed order editors must not each subscribe to window events.
watch([()=>props.open,()=>props.enabled,()=>props.inline,()=>props.modalPlacement],([open,enabled,inline])=>{
  stopViewport();
  if(!open||typeof window==='undefined')return;
  mobile.value=enabled&&!inline&&window.matchMedia('(max-width: 767px)').matches;
  if(!enabled||inline)return;
  media=window.matchMedia('(max-width: 767px)');
  media.addEventListener('change',resize);
  viewport=window.visualViewport??undefined;
  viewport?.addEventListener('resize',updateViewport);
  viewport?.addEventListener('scroll',updateViewport);
},{immediate:true,flush:'sync'});

type Motion = { cancel:(preservePaint?:boolean)=>void };
const motions=new Map<HTMLElement,Motion>();
const animatedHosts=new WeakSet<HTMLElement>();
const panel=(el:HTMLElement)=>el instanceof HTMLDialogElement?el:el.firstElementChild as HTMLElement|null;
function cancelMotion(el:Element){
  motions.get(el as HTMLElement)?.cancel();
}
function cancelEnter(el:Element){
  // If closing during enter, keep the currently painted pose for the leave
  // tween rather than reverting to the final position for one frame.
  motions.get(el as HTMLElement)?.cancel(!props.open);
}
function beforeEnter(el:Element){
  if(!v1||!props.enabled)return;
  animatedHosts.add(el as HTMLElement);
  (el as HTMLElement).dataset.sheetPreparing='true';
}
function contentParts(el:HTMLElement){
  const content=el instanceof HTMLDialogElement?el.firstElementChild:panel(el);
  if(!content)return [];
  const header=content.querySelector<HTMLElement>(':scope > .dop-task-heading, :scope > .customer216-rebuy-head');
  const body=content.querySelector<HTMLElement>(':scope > .dop-sheet-body');
  const fields=body?.querySelectorAll<HTMLElement>('.dop-field');
  const footer=content.querySelector<HTMLElement>(':scope > .dop-sheet-actions, :scope > .customer216-rebuy-total');
  // Stagger field groups, not every product in a long rebuy list.
  const rows=fields?.length?Array.from(fields):Array.from(body?.children??[]) as HTMLElement[];
  return [header,...rows,footer].filter((part):part is HTMLElement=>!!part);
}
function runMotion(el:HTMLElement,entering:boolean,done:()=>void){
  if(!v1){done();return;}
  cancelMotion(el);
  const target=panel(el);
  const native=el instanceof HTMLDialogElement;
  let ctx:gsap.Context|undefined, mm:gsap.MatchMedia|undefined;
  let finished=false;
  let timer:ReturnType<typeof setTimeout>|undefined;
  const cleanup=(preservePaint=false)=>{
    if(timer!==undefined)clearTimeout(timer);
    if(preservePaint){mm?.kill(false);ctx?.kill(false);}
    else{mm?.revert();ctx?.revert();}
    delete el.dataset.sheetPreparing;
    delete el.dataset.sheetMotion;
    if(!preservePaint)el.style.removeProperty('--dop-sheet-backdrop-alpha');
    motions.delete(el);
  };
  const finish=()=>{
    if(finished)return;
    finished=true;
    cleanup();
    if(!entering&&native&&el.open)el.close();
    done();
  };
  motions.set(el,{cancel:(preservePaint=false)=>{
    if(finished)return;
    finished=true;
    cleanup(preservePaint);
    el.inert=false;
  }});
  if(!target){finish();return;}
  // Share the installed lazy Core chunk. Network delay must not hold the form
  // hidden or keep a closing modal locked indefinitely.
  timer=setTimeout(finish,100);
  void import('gsap').then(({gsap:core})=>{
    if(finished||disposed)return;
    if(timer!==undefined)clearTimeout(timer);
    ctx=core.context(()=>{
      mm=core.matchMedia();
      mm.add({mobile:'(max-width: 767px)',desktop:'(min-width: 768px)',reduce:'(prefers-reduced-motion: reduce)'},context=>{
        if(finished)return;
        if(!entering&&native&&!context.conditions?.mobile&&props.modalPlacement==='responsive'){queueMicrotask(finish);return;}
        const reduce=!!context.conditions?.reduce;
        const isMobile=native&&(!!context.conditions?.mobile||props.modalPlacement==='bottom');
        const isSide=native&&props.modalPlacement==='side'&&!context.conditions?.mobile;
        const duration=reduce ? .12 : props.inline ? (entering ? .22 : .16) : entering ? (isMobile ? .34 : .28) : .2;
        const ease=entering?(reduce?'power2.out':'power3.out'):'power2.in';
        const tl=core.timeline({onComplete:()=>queueMicrotask(finish)});
        el.dataset.sheetMotion=entering?'enter':'leave';
        if(entering){
          // Opacity rather than hiding visibility on interactive descendants:
          // Tab and native initial focus remain available during the stagger.
          if(reduce)tl.fromTo(target,{opacity:0},{opacity:1,duration,ease},0);
          else if(props.inline)tl.fromTo(target,{y:8,opacity:0},{y:0,opacity:1,duration,ease},0);
          else if(isMobile)tl.fromTo(target,{yPercent:100},{yPercent:0,duration,ease},0);
          else if(isSide)tl.fromTo(target,{xPercent:100},{xPercent:0,duration,ease},0);
          else tl.fromTo(target,{scale:.96,y:12,opacity:0},{scale:1,y:0,opacity:1,duration,ease},0);
          if(native)tl.fromTo(el,{'--dop-sheet-backdrop-alpha':0},{'--dop-sheet-backdrop-alpha':1,duration:reduce ? .12 : .24,ease:'power2.out'},0);
          if(!reduce&&!props.inline){
            const parts=contentParts(el);
            if(parts.length)tl.fromTo(parts,{y:8,opacity:0},{y:0,opacity:1,duration:.2,stagger:.04,ease:'power2.out'},duration-.18);
          }
          delete el.dataset.sheetPreparing;
        }else{
          if(reduce)tl.to(target,{opacity:0,duration,ease},0);
          else if(props.inline)tl.to(target,{y:4,opacity:0,duration,ease},0);
          else if(isMobile)tl.to(target,{yPercent:100,duration,ease},0);
          else if(isSide)tl.to(target,{xPercent:100,duration,ease},0);
          else tl.to(target,{scale:.96,y:12,opacity:0,duration,ease},0);
          if(native)tl.to(el,{'--dop-sheet-backdrop-alpha':0,duration,ease},0);
        }
      });
    },el);
  },finish);
}
function onEnter(node:Element,done:()=>void){
  const el=node as HTMLElement;
  if(!props.enabled){delete el.dataset.sheetPreparing;done();return;}
  if(!v1){void openSheet(el);done();return;}
  void openSheet(el);
  runMotion(el,true,done);
}
function onLeave(node:Element,done:()=>void){
  const el=node as HTMLElement;
  // A breakpoint switch replaces the old host, not the underlying draft.
  // No old top-layer dialog or delayed focus may survive that switch.
  if(!v1||props.open||disposed||!animatedHosts.has(el)){
    cancelMotion(el);
    if(el instanceof HTMLDialogElement&&el.open)el.close();
    done();return;
  }
  el.inert=true;
  runMotion(el,false,done);
  el.inert=true;
}
function afterLeave(node:Element){
  // Vue can force-complete an old leave when a new editor opens immediately.
  cancelMotion(node);
  if(node instanceof HTMLDialogElement&&node.open)node.close();
  if(!disposed&&!props.open)emit('closed');
}
onBeforeUnmount(()=>{
  disposed=true;
  stopViewport();
  for(const el of motions.keys())cancelMotion(el);
  if(host.value instanceof HTMLDialogElement&&host.value.open)host.value.close();
});
onUnmounted(()=>{
  for(const el of motions.keys())cancelMotion(el);
});
</script>
<template>
  <Transition :css="false" appear @before-enter="beforeEnter" @enter="onEnter" @leave="onLeave"
    @enter-cancelled="cancelEnter" @leave-cancelled="cancelMotion" @after-leave="afterLeave">
    <component v-if="open" :is="nativeModal?'dialog':'div'" ref="host" v-bind="$attrs"
      :class="nativeModal?'dop-responsive-form-sheet':'dop-responsive-form-host'"
      :aria-labelledby="nativeModal?titleId:undefined"
      :aria-modal="nativeModal||undefined" :data-sheet-placement="nativeModal?modalPlacement:undefined" @cancel="cancel" @keydown="keydown" @click.self="backdropClick">
      <slot />
    </component>
  </Transition>
</template>
