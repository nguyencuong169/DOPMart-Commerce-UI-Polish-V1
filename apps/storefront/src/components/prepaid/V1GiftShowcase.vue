<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight, RotateCcw } from '@lucide/vue'
import { formatMoney } from '../../utils/formatMoney'
import { v1GiftDenomination, v1GiftUsage, type PrepaidPlan, type V1GiftConcept } from '../../utils/prepaidCards'
import V1GiftTicket from './V1GiftTicket.vue'
import V1GiftBreakArtwork from './V1GiftBreakArtwork.vue'
import mint from '../../assets/images/gift/DOP-mint.webp'
import fizz from '../../assets/images/gift/DOP-fizz.webp'
import boost from '../../assets/images/gift/DOP-boost.webp'
import crunch from '../../assets/images/gift/DOP-crunch.webp'
import nova from '../../assets/images/gift/DOP-nova.webp'

const props=defineProps<{plans:PrepaidPlan[];modelValue:string;disabled:boolean;concept:V1GiftConcept}>()
const emit=defineEmits<{'update:modelValue':[id:string];'exchange-busy':[busy:boolean]}>()
const heroByValue:Record<number,{name:string;src:string}> = {
  100000:{name:'MINT',src:mint},200000:{name:'FIZZ',src:fizz},300000:{name:'BOOST',src:boost},
  500000:{name:'CRUNCH',src:crunch},1000000:{name:'NOVA',src:nova},
}
const selected=computed(()=>props.plans.find(p=>p.id===props.modelValue))
const index=computed(()=>props.plans.findIndex(p=>p.id===props.modelValue))
const hero=computed(()=>props.concept==='hero-arena'&&selected.value?heroByValue[selected.value.faceValue]:undefined)
const amountLabel=(p:PrepaidPlan)=>p.faceValue%1000000===0?p.faceValue/1000000+'M':p.faceValue%1000===0?p.faceValue/1000+'K':formatMoney(p.faceValue)
const cardLabel=(p:PrepaidPlan)=>p.name+' · Giá mua '+formatMoney(p.price)
const root=ref<HTMLElement>(),fan=ref<HTMLElement>(),gauge=ref<HTMLElement>(),stage=ref<HTMLButtonElement>(),controls=ref<HTMLElement>()
const flipped=ref(false),phase=ref<'idle'|'returning'|'arriving'>('idle'),landed=ref(false)
const departingId=ref(''),incomingId=ref('')
const busy=computed(()=>phase.value!=='idle')
let epoch=0,queued:string|undefined,expected:string|undefined,requested:string|undefined
let motion:Animation|undefined,rotation:Animation|undefined,poseMotion:Animation|undefined,flight:HTMLElement|undefined
let observer:ResizeObserver|undefined,lastSize=''
let motionPreference:MediaQueryList|undefined
const preloaded=new Map<string,HTMLImageElement>()
let startX:number|null=null,startY=0,swipeConsumed=0
let mounted=false
const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches
const findThumb=(id:string)=>Array.from(root.value?.querySelectorAll<HTMLElement>('.prepaid-v1-mini-window')??[]).find(el=>el.dataset.plan===id)
const exists=(id:string)=>props.plans.some(p=>p.id===id)
function preloadHeroes(){
  if(props.concept !== 'hero-arena')return
  // Only the featured offers are prefetched; the active image stays the highest priority.
  for(const p of props.plans){
    const src=heroByValue[p.faceValue]?.src
    if(!src||preloaded.has(src)||p.id===props.modelValue)continue
    const image=new Image()
    image.fetchPriority='low';image.src=src
    preloaded.set(src,image)
  }
}

function syncThumbs(){
  const el=gauge.value
  if(!el||!root.value||!el.offsetWidth)return
  root.value.style.setProperty('--ticket-width',el.offsetWidth+'px')
  root.value.style.setProperty('--ticket-height',el.offsetHeight+'px')
  if(controls.value)root.value.style.setProperty('--actor-floor',Math.max(0,root.value.clientHeight-controls.value.offsetTop)+'px')
  root.value.querySelectorAll<HTMLElement>('.prepaid-v1-mini-window').forEach(mini=>{
    mini.style.setProperty('--mini-scale',String(mini.clientWidth/el.offsetWidth))
  })
}
function clearFlight(){
  motion?.cancel();rotation?.cancel();poseMotion?.cancel();motion=rotation=poseMotion=undefined
  flight?.remove();flight=undefined
}
function stopExchange(){
  epoch++;clearFlight();queued=expected=requested=undefined;departingId.value=incomingId.value=''
  if(busy.value){phase.value='idle';emit('exchange-busy',false)}
}
function chooseNow(id:string){
  if(!exists(id)||props.disabled)return
  flipped.value=false;landed.value=false
  emit('update:modelValue',id)
}
function interruptGeometry(){
  if(busy.value){
    const target=queued??requested
    stopExchange()
    if(target&&exists(target)&&!props.disabled)chooseNow(target)
  }
  syncThumbs()
}
function resizeStage(){
  if(!gauge.value||!root.value)return
  const nextSize=[gauge.value.offsetWidth,gauge.value.offsetHeight,root.value.clientWidth,root.value.clientHeight,controls.value?.offsetTop].join(':')
  if(lastSize&&nextSize!==lastSize)interruptGeometry()
  lastSize=nextSize;syncThumbs()
}
function visualFlight(source:HTMLElement,box:DOMRect,back=false,pose?:{transform:string;scale:string}){
  if(!root.value)return
  const element=source.cloneNode(true) as HTMLElement
  element.removeAttribute('data-current');element.removeAttribute('data-flipped')
  element.classList.remove('prepaid-v1-stage-ticket');element.classList.add('prepaid-v1-hero-flight')
  element.setAttribute('aria-hidden','true');element.tabIndex=-1
  element.removeAttribute('disabled');element.removeAttribute('aria-label')
  Object.assign(element.style,{left:box.left+'px',top:box.top+'px',width:box.width+'px',height:box.height+'px',transform:'none'})
  if(back)element.querySelector<HTMLElement>('.prepaid-v1-hero-inner')?.style.setProperty('transform','rotateY(180deg)')
  // Freeze only the decorative pose, while the stage rectangle remains stable
  // for the existing shared-element flight.
  root.value.append(element)
  if(pose){
    const cloned=element.querySelector<HTMLElement>('.prepaid-v1-spotlight-float')
    if(cloned)poseMotion=cloned.animate([pose,{transform:'none',scale:'1'}],{duration:220,easing:'ease-in-out',fill:'both'})
  }
  return element
}
const toTransform=(a:DOMRect,b:DOMRect)=>'translate('+(a.left-b.left)+'px,'+(a.top-b.top)+'px) scale('+a.width/b.width+','+a.height/b.height+')'
async function exchange(id:string){
  const oldId=props.modelValue,old=stage.value,oldSlot=findThumb(oldId),oldBox=old?.getBoundingClientRect()
  const oldDest=oldSlot?.getBoundingClientRect()
  const poseEl=old?.querySelector<HTMLElement>('.prepaid-v1-spotlight-float')
  const poseStyle=poseEl?getComputedStyle(poseEl):undefined
  const pose=poseStyle?{transform:poseStyle.transform,scale:poseStyle.scale}:undefined
  const myEpoch=++epoch
  requested=id;queued=undefined;landed.value=false
  phase.value=old&&oldDest?.width&&oldBox?.width?'returning':'arriving'
  emit('exchange-busy',true)
  try{
    if(old&&oldBox&&oldDest?.width&&phase.value==='returning'){
      syncThumbs()
      const wasBack=flipped.value
      flight=visualFlight(old,oldBox,wasBack,pose)
      if(!flight)throw new Error('stage unavailable')
      departingId.value=oldId
      if(wasBack){
        const inner=flight.querySelector<HTMLElement>('.prepaid-v1-hero-inner')
        if(inner)rotation=inner.animate([{transform:'rotateY(180deg)'},{transform:'rotateY(0deg)'}],{duration:220,easing:'ease-in-out',fill:'both'})
      }
      motion=flight.animate([{transform:'translate(0,0) scale(1)'},{transform:toTransform(oldDest,oldBox)}],{duration:220,easing:'cubic-bezier(.42,0,.65,1)',fill:'both'})
      await motion.finished
      if(myEpoch!==epoch)return
      clearFlight()
    }
    const next=queued??id;queued=undefined;requested=next
    if(!exists(next)||props.disabled||myEpoch!==epoch){stopExchange();return}
    // If a later click selected the outgoing card, just return to its last committed state.
    if(next===oldId){stopExchange();flipped.value=false;return}
    const source=findThumb(next)?.getBoundingClientRect()
    phase.value='arriving';incomingId.value=next;departingId.value=''
    flipped.value=false;expected=next
    emit('update:modelValue',next)
    await nextTick()
    if(myEpoch!==epoch)return
    expected=undefined
    // A refresh or competing external selection may invalidate the chosen offer.
    if(props.modelValue!==next||!exists(next)){stopExchange();return}
    syncThumbs()
    const target=stage.value?.getBoundingClientRect()
    if(stage.value&&target?.width&&source?.width){
      flight=visualFlight(stage.value,target)
      if(flight){
        const from=toTransform(source,target);flight.style.transform=from
        motion=flight.animate([{transform:from},{transform:'translate(0,0) scale(1)'}],{duration:400,easing:'cubic-bezier(.16,.78,.2,1)',fill:'both'})
        await motion.finished
        if(myEpoch!==epoch)return
      }
    }
    clearFlight()
    const later=queued
    departingId.value=incomingId.value='';queued=requested=undefined
    phase.value='idle';landed.value=true
    if(later&&later!==props.modelValue&&exists(later)&&!props.disabled){void exchange(later);return}
    emit('exchange-busy',false)
  }catch{
    if(myEpoch===epoch)stopExchange()
  }
}
function select(id:string){
  if(props.disabled||!exists(id))return
  if(busy.value){queued=id;return}
  if(id===props.modelValue)return
  if(reduced()){chooseNow(id);return}
  void exchange(id)
}
function turn(){if(selected.value&&!props.disabled&&!busy.value)flipped.value=!flipped.value}
function step(delta:number){
  if(!props.plans.length)return
  const base=queued??requested??props.modelValue
  const i=props.plans.findIndex(p=>p.id===base)
  select(props.plans[(Math.max(0,i)+delta+props.plans.length)%props.plans.length].id)
}
function pointerDown(event:PointerEvent){if(event.pointerType==='touch'){startX=event.clientX;startY=event.clientY}}
function pointerUp(event:PointerEvent){
  if(startX==null)return
  const dx=event.clientX-startX,dy=event.clientY-startY;startX=null
  if(Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)*1.5){swipeConsumed=Date.now();step(dx>0?-1:1)}
}
function cardClick(){if(Date.now()-swipeConsumed>=350)turn()}
function handleKeys(e:KeyboardEvent){
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1)}
}
watch(()=>props.modelValue,id=>{
  flipped.value=false;landed.value=false
  if(busy.value&&id!==expected)stopExchange()
  void nextTick(syncThumbs)
})
// The plan snapshot is authoritative. No animation is allowed to reselect stale prices or a retired plan.
watch(()=>JSON.stringify(props.plans.map(p=>[p.id,p.name,p.faceValue,p.price])),()=>{
  if(busy.value&&(!expected||!exists(expected)||!exists(requested??'')))stopExchange()
  flipped.value=false;void nextTick(syncThumbs);if(mounted)preloadHeroes()
})
watch(()=>props.concept,()=>{void nextTick(resizeStage);preloadHeroes()})
watch(()=>props.disabled,disabled=>{if(disabled&&busy.value)stopExchange()})
onMounted(async()=>{
  mounted=true;await nextTick();if(!mounted)return
  resizeStage();preloadHeroes();observer=new ResizeObserver(resizeStage)
  if(root.value)observer.observe(root.value)
  if(gauge.value)observer.observe(gauge.value)
  if(controls.value)observer.observe(controls.value)
  motionPreference=window.matchMedia('(prefers-reduced-motion: reduce)');motionPreference.addEventListener('change',interruptGeometry)
  window.addEventListener('resize',interruptGeometry)
  window.addEventListener('scroll',interruptGeometry,{passive:true})
})
onBeforeUnmount(()=>{
  mounted=false;observer?.disconnect();motionPreference?.removeEventListener('change',interruptGeometry);preloaded.clear();stopExchange()
  window.removeEventListener('resize',interruptGeometry)
  window.removeEventListener('scroll',interruptGeometry)
})
</script>
<template>
  <section ref="root" class="prepaid-v1-showcase" aria-label="Bộ thẻ DOP Gift" :data-denomination="selected?v1GiftDenomination(selected.faceValue):'neutral'" :data-phase="phase" :data-reading="flipped" :data-landed="landed" @keydown="handleKeys">
    <svg width="0" height="0" class="prepaid-v1-rim-def" aria-hidden="true"><defs><filter id="prepaid-v1-hero-rim" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB"><feMorphology in="SourceAlpha" operator="dilate" radius="2" result="d"/><feComposite in="d" in2="SourceAlpha" operator="out" result="edge"/><feFlood flood-color="white" result="shine"/><feComposite in="shine" in2="edge" operator="in" result="lit"/><feGaussianBlur in="lit" stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="lit"/></feMerge></filter></defs></svg>
    <div class="prepaid-v1-arena-scene" aria-hidden="true">
      <Transition name="prepaid-v1-arena">
        <div :key="concept+':'+(selected?.id??'empty')" class="prepaid-v1-arena-layer" :data-denomination="selected?v1GiftDenomination(selected.faceValue):'neutral'">
          <V1GiftBreakArtwork v-if="concept==='break-club'" :face-value="selected?.faceValue??0" stage/>
          <div v-if="hero" class="prepaid-v1-actor-portal"></div>
          <div v-if="hero" class="prepaid-v1-actor-shell">
            <div class="prepaid-v1-actor-float">
              <img :src="hero.src" alt="" class="prepaid-v1-actor" draggable="false"/>
              <img :src="hero.src" alt="" class="prepaid-v1-actor-rim" draggable="false"/>
            </div>
          </div>
        </div>
      </Transition>
    </div>
    <div class="prepaid-v1-showcase-head"><span>{{concept==='break-club'?'DOP BREAK CLUB':'HERO COLLECTION'}}</span><span aria-live="polite">{{ index<0?'—':String(index+1).padStart(2,'0') }} / {{ String(plans.length).padStart(2,'0') }}</span></div>
    <div ref="fan" class="prepaid-v1-fan" @pointerdown="pointerDown" @pointerup="pointerUp" @pointercancel="startX=null">
      <span ref="gauge" class="prepaid-v1-stage-gauge" aria-hidden="true"></span>
      <div v-if="hero" class="prepaid-v1-hero-class" aria-hidden="true"><small>DOP HERO CLASS</small><b>{{hero.name}}</b></div>
      <button v-if="selected" ref="stage" type="button" class="prepaid-v1-hero-ticket prepaid-v1-stage-ticket" data-current="true" :data-denomination="v1GiftDenomination(selected.faceValue)" :data-flipped="flipped" :disabled="disabled||busy" :aria-label="(flipped?'Lật về mặt trước ':'Lật thẻ ')+selected.name" @click="cardClick">
        <span class="prepaid-v1-spotlight-float"><V1GiftTicket :plan="selected" :concept="concept" :flipped="flipped"/></span>
      </button>
      <p v-else class="prepaid-v1-hero-unselected" role="status">Chọn mệnh giá để tiếp tục</p>
      <button type="button" class="prepaid-v1-flip purchase-text-link" :disabled="disabled||!selected||busy" :aria-pressed="flipped" :aria-label="flipped?'Lật về mặt trước':'Lật thẻ · Cách sử dụng'" :title="flipped?'Lật về mặt trước':'Lật thẻ · Cách sử dụng'" @click="turn"><RotateCcw :size="16" aria-hidden="true"/><span class="prepaid-v1-flip-label">{{flipped?'Lật về mặt trước':'Lật thẻ · Xem cách sử dụng'}}</span><span class="prepaid-v1-flip-compact" aria-hidden="true">{{flipped?'Mặt trước':'Lật thẻ'}}</span></button>
    </div>
    <div ref="controls" class="prepaid-v1-hero-controls">
      <button type="button" class="prepaid-v1-hero-arrow" aria-label="Mệnh giá trước" :disabled="disabled||plans.length<2" @click="step(-1)"><ChevronLeft :size="18" aria-hidden="true"/></button>
      <div class="prepaid-v1-hero-chips" role="group" aria-label="Chọn mệnh giá thẻ">
        <button v-for="plan in plans" :key="plan.id" type="button" :aria-label="cardLabel(plan)" :aria-pressed="plan.id===modelValue" :data-denomination="v1GiftDenomination(plan.faceValue)" :data-vacant="plan.id===modelValue||plan.id===departingId||plan.id===incomingId" :disabled="disabled" @click="select(plan.id)">
          <span class="prepaid-v1-mini-window" :data-plan="plan.id" aria-hidden="true"><span class="prepaid-v1-hero-ticket prepaid-v1-mini-ticket" :data-denomination="v1GiftDenomination(plan.faceValue)"><V1GiftTicket :plan="plan" :concept="concept" front-only/></span></span>
          <span class="prepaid-v1-mini-empty" aria-hidden="true"><strong>{{amountLabel(plan)}}</strong><small>Đang chọn</small></span>
          <span v-if="plans.filter(p=>p.faceValue===plan.faceValue).length>1" class="prepaid-v1-legacy-price">{{formatMoney(plan.price)}}</span>
        </button>
      </div>
      <button type="button" class="prepaid-v1-hero-arrow" aria-label="Mệnh giá tiếp theo" :disabled="disabled||plans.length<2" @click="step(1)"><ChevronRight :size="18" aria-hidden="true"/></button>
    </div>
  </section>
  <section v-if="flipped && selected" class="prepaid-v1-readable-terms" aria-labelledby="prepaid-v1-usage-title">
    <h3 id="prepaid-v1-usage-title">Cách sử dụng thẻ</h3>
    <dl>
      <div><dt>Sử dụng</dt><dd>{{ v1GiftUsage(selected).use }}</dd></div>
      <div><dt>Lưu ý</dt><dd>{{ v1GiftUsage(selected).notice }}</dd></div>
    </dl>
  </section>
</template>
