<script setup lang="ts">
import { ArrowRight, Gift, TicketPercent } from '@lucide/vue';
import { computed, onBeforeUnmount, onMounted, onUnmounted, ref, watch } from 'vue';
import type { gsap } from 'gsap';
import type { ScrollTrigger as ScrollTriggerInstance } from 'gsap/ScrollTrigger';
import { RouterLink } from 'vue-router';
import DopAsyncButton from '../common/DopAsyncButton.vue';
import VoucherActionButton from '../deals/VoucherActionButton.vue';
import { useVoucherCardAction } from '../../composables/useVoucherCardAction';
import { dealsState, voucherIssue } from '../../stores/deals';
import { shoppingForGroup } from '../../stores/groupShopping';
import { usePrepaidCatalogue } from '../../composables/usePrepaidCatalogue';
import { connected } from '../../services/customer';
import { formatMoney } from '../../utils/formatMoney';
import { v1GiftDenomination, type PrepaidPlan } from '../../utils/prepaidCards';
import type { Promotion } from '../../utils/promoSpotlight';

const props=defineProps<{offer?:Promotion;status:'loading'|'available'|'empty'|'error';statusHeading:string;busy:boolean}>();
const emit=defineEmits<{retry:[]}>();
const voucherAction=useVoucherCardAction();
const target=computed(()=>({code:props.offer?.code??''}));
const issue=computed(()=>props.offer && connected.value ? voucherIssue(props.offer.code) : '');
const problem=computed(()=>voucherAction.problem(target.value)??(connected.value&&dealsState.walletError?{message:'Chưa kiểm tra được kho mã. Kiểm tra lại.',uncertain:true}:undefined));
const saved=computed(()=>connected.value&&dealsState.saved.includes(target.value.code));
const walletBusy=computed(()=>dealsState.walletBusy||!!voucherAction.active.value||!!voucherAction.checking.value||(connected.value&&dealsState.walletLoading));
const dealPath='/deals#deals-vouchers';

const plans=ref<PrepaidPlan[]>([]), choice=ref('');
const giftStatus=ref<'loading'|'ready'|'empty'|'error'>('loading');
const selected=computed(()=>plans.value.find(plan=>plan.id===choice.value));
const confirmedPlan=computed(()=>giftStatus.value==='ready'?selected.value:undefined);
const fanPlans=computed(()=>plans.value.slice(0,5));
const selectedFanIndex=computed(()=>{
  const idx=fanPlans.value.findIndex(p=>p.id===choice.value);
  return idx===-1?Math.floor(fanPlans.value.length/2):idx;
});

function denomination(face:number) {
  return face>=1_000_000&&face%1_000_000===0 ? face/1_000_000+'M' : face%1000===0?face/1000+'K':formatMoney(face);
}
function choose(id:string) {
  if(giftStatus.value==='ready'&&plans.value.some(plan=>plan.id===id))choice.value=id;
}
function relativeSlot(index:number) {
  const count=fanPlans.value.length;
  if(!count)return 0;
  const half=Math.floor(count/2);
  let d=(index-selectedFanIndex.value+count)%count;
  if(d>half)d-=count;
  return d;
}
function cardSide(index:number) {
  const rel=relativeSlot(index);
  if(rel===0)return 'center';
  return rel>0?'right':'left';
}
function cardStyle(plan:PrepaidPlan,index:number) {
  const rel=relativeSlot(index);
  const abs=Math.abs(rel);
  const arc=abs*abs;
  const order=plan.id===choice.value?10:Math.max(4,9-abs*2);
  return {'--fan-offset':String(rel),'--fan-abs':String(abs),'--fan-arc-mul':String(arc),'--fan-order':order};
}

let alive=true, giftReading=false, offlineGeneration=0;
const catalogue=usePrepaidCatalogue(()=>void refreshPlans());
const stage=ref<HTMLElement|null>(null), visible=ref(false), paused=ref(false);
let observer:IntersectionObserver|undefined;
let rotateTimer:ReturnType<typeof setInterval>|undefined;
let motionContext:gsap.Context|undefined;
let preference:MediaQueryList|undefined;
const motionState=ref<'idle'|'armed'|'playing'|'settled'>('idle');
function clearRewardMotionPaint(root:HTMLElement) {
  // Publish the terminal DOM state synchronously, before reverting paint.
  // Vue's reactive patch and Chromium's media restyle can occur in different frames.
  root.dataset.rewardMotion='settled';
  // GSAP can revert a MatchMedia context mid-frame. Remove only inline
  // properties owned by the entrance; do not touch fan/card CSS variables.
  for(const el of root.querySelectorAll<HTMLElement>('[data-reward-reveal],[data-reward-accent]')){
    el.style.removeProperty('transform');
    el.style.removeProperty('opacity');
    el.style.removeProperty('visibility');
    if(!el.getAttribute('style'))el.removeAttribute('style');
  }
}

// Separate scroll entrance from the approved card-fan selection transforms.
// No animation changes the plan, voucher eligibility, prices or API controls.
function settleRewardMotion() {
  const context=motionContext;
  if(!context&&motionState.value==='settled')return;
  motionContext=undefined;
  // The nested MatchMedia is owned by this GSAP context; do not revert twice.
  context?.revert();
  // Normally the scope cleanup below already restores these targets.
  if(context&&motionState.value!=='settled'&&stage.value)clearRewardMotionPaint(stage.value);
  motionState.value='settled';
}

async function prepareRewardMotion() {
  const root=stage.value;
  if(!root||motionState.value!=='idle')return;
  // Never hide already-visible or restored-scroll content, or delay content
  // on a missing animation chunk. Reduced motion stays fully static.
  if(preference?.matches||root.getBoundingClientRect().top<=window.innerHeight){
    settleRewardMotion();return;
  }
  try {
    const [{gsap:core},{ScrollTrigger}]=await Promise.all([import('gsap'),import('gsap/ScrollTrigger')]);
    if(!alive||!root.isConnected||motionState.value!=='idle')return;
    if(preference?.matches||root.getBoundingClientRect().top<=window.innerHeight){settleRewardMotion();return;}
    core.registerPlugin(ScrollTrigger);
    motionContext=core.context(()=>{},root);
    motionContext.add(()=>{
      const media=core.matchMedia();
      media.add('(prefers-reduced-motion: no-preference)',scope=>{
        if(motionState.value!=='idle')return;
        motionState.value='armed';
        let refreshFrame=0;
        let resizeObserver:ResizeObserver|undefined;
        const settle=()=>settleRewardMotion();
        const stopIfHidden=()=>{if(document.hidden&&motionState.value==='playing')settle();};
        // Snapshot only current, real DOM when entering. Future catalogue
        // refreshes render immediately without replaying the entrance.
        const requestRefresh=(trigger:ScrollTriggerInstance)=>{
          if(motionState.value!=='armed'||refreshFrame)return;
          refreshFrame=requestAnimationFrame(()=>{
            refreshFrame=0;
            if(motionState.value==='armed')trigger.refresh();
          });
        };
        const enter=(trigger:ScrollTriggerInstance)=>{
            if(motionState.value!=='armed'||!alive)return;
            // ScrollTrigger caches document offsets. An upstream section can
            // move the stage before the observer's coalesced refresh executes.
            // Never consume the one-shot until the live 80% boundary is crossed.
            if(root.getBoundingClientRect().top>window.innerHeight*.8+1){
              requestRefresh(trigger);return;
            }
            motionState.value='playing';
            resizeObserver?.disconnect();
            if(refreshFrame){cancelAnimationFrame(refreshFrame);refreshFrame=0;}
            if(document.hidden||root.getBoundingClientRect().bottom<=0){queueMicrotask(settle);return;}
            scope.add(()=>{
              // Do not initialize delayed cards/glints on the first scroll frame.
              // CSS keeps each reveal transparent until its own tween starts.
              const timeline=core.timeline({defaults:{lazy:false,immediateRender:false},onComplete:()=>queueMicrotask(settle)});
              const headers=root.querySelectorAll('[data-reward-reveal=heading]');
              const ticket=root.querySelectorAll('[data-reward-reveal=ticket]');
              const cards=root.querySelectorAll('[data-reward-reveal=gift]');
              // Opacity (not visibility:hidden) keeps headings/live text and
              // keyboard targets in the accessibility tree throughout.
              timeline.fromTo(headers,{y:18,opacity:0},{y:0,opacity:1,duration:.45,ease:'power3.out'},0);
              timeline.fromTo(ticket,{y:12,opacity:0},{y:0,opacity:1,duration:.45,ease:'power2.out'},.25);
              if(cards.length)timeline.fromTo(cards,{y:20,opacity:0},{y:0,opacity:1,duration:.45,stagger:.06,ease:'power3.out'},.30);
              // A finite glint for an actual current offer or real savings,
              // not invented loyalty points/claimable rewards. Never loop.
              const glints:Element[]=[];
              // A large moving gradient is expensive on compact/mobile
              // devices. Keep the meaningful badge pulse there instead.
              const compact=window.matchMedia('(max-width: 767px)').matches;
              const voucherSheen=root.querySelector('.reward-foil > .reward-sheen');
              if(!compact&&props.offer&&voucherSheen)glints.push(voucherSheen);
              const activeGift=root.querySelector('.reward-gift-card[data-selected=true]');
              if(confirmedPlan.value&&confirmedPlan.value.price<confirmedPlan.value.faceValue&&activeGift){
                const sheen=activeGift.querySelector('.reward-sheen');
                if(!compact&&sheen)glints.push(sheen);
                const badge=activeGift.querySelector('.reward-card-save');
                if(badge)timeline.fromTo(badge,{scale:.96},{scale:1,duration:.30,ease:'back.out(1.3)'},.79);
                const star=activeGift.querySelector('.reward-sparkle');
                if(!compact&&star)timeline.fromTo(star,{scale:.3,opacity:0},{keyframes:[{scale:1,opacity:.85,duration:.15},{scale:.7,opacity:0,duration:.19}],ease:'power2.out'},.79);
              }
              if(glints.length){
                timeline.fromTo(glints,{xPercent:0,rotation:22},{xPercent:620,rotation:22,duration:.50,ease:'power2.out'},.76);
                timeline.fromTo(glints,{opacity:0},{opacity:.85,duration:.20,ease:'power2.out'},.76);
                timeline.to(glints,{opacity:0,duration:.30,ease:'power2.out'},.96);
              }
            });
            // One validated entrance, even if a previous cached crossing was
            // rejected. The GSAP scope also owns the trigger on route exit.
            trigger.kill(false);
        };
        const trigger=ScrollTrigger.create({
          id:'home-rewards-stage',trigger:root,start:'top 80%',
          toggleActions:'play none none none',onEnter:enter,onUpdate:self=>{
            if(self.progress>0)enter(self);
          },
        });
        // Resize/async catalog above the stage can move its scroll anchor.
        // Refresh only this armed trigger, at most once per animation frame.
        resizeObserver=typeof ResizeObserver==='undefined'?undefined:new ResizeObserver(()=>requestRefresh(trigger));
        resizeObserver?.observe(root);
        const pageRoot=root.closest('main');
        if(pageRoot)resizeObserver?.observe(pageRoot);
        root.addEventListener('focusin',settle);
        root.addEventListener('pointerdown',settle,{passive:true});
        document.addEventListener('visibilitychange',stopIfHidden);
        return ()=>{
          resizeObserver?.disconnect();if(refreshFrame)cancelAnimationFrame(refreshFrame);
          root.removeEventListener('focusin',settle);root.removeEventListener('pointerdown',settle);
          document.removeEventListener('visibilitychange',stopIfHidden);
          // A live preference change must not hide or replay visible content.
          clearRewardMotionPaint(root);motionState.value='settled';
        };
      });
    });
  }catch {settleRewardMotion();}
}
function onMotionPreferenceChange() {
  if(preference?.matches){stopAutoRotate();settleRewardMotion();}
  else startAutoRotate();
}

function stopAutoRotate() {
  if(rotateTimer){clearInterval(rotateTimer);rotateTimer=undefined;}
}
function startAutoRotate() {
  stopAutoRotate();
  if(!alive||!visible.value||paused.value||giftStatus.value!=='ready'||fanPlans.value.length<2)return;
  if(preference?.matches||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
  rotateTimer=setInterval(()=>{
    if(!alive||document.hidden||paused.value||!visible.value||fanPlans.value.length<2||preference?.matches)return;
    const next=(selectedFanIndex.value+1)%fanPlans.value.length;
    const nextPlan=fanPlans.value[next];
    if(nextPlan)choice.value=nextPlan.id;
  },4200);
}

watch([visible,paused,giftStatus,()=>fanPlans.value.length],()=>{
  if(visible.value&&!paused.value&&giftStatus.value==='ready'&&fanPlans.value.length>=2)startAutoRotate();
  else stopAutoRotate();
});

async function refreshPlans() {
  if(!alive||document.hidden||giftReading)return;
  giftReading=true;
  const generation=offlineGeneration;
  if(!plans.value.length)giftStatus.value='loading';
  try {
    const active=(await catalogue.read()).filter(p=>p.active).sort((a,b)=>a.faceValue-b.faceValue||a.id.localeCompare(b.id));
    if(!alive||generation!==offlineGeneration)return;
    plans.value=active;
    if(!active.some(p=>p.id===choice.value))choice.value=active.find(p=>p.faceValue===300000)?.id??active[Math.floor(active.length/2)]?.id??active[0]?.id??'';
    giftStatus.value=active.length?'ready':'empty';
  }catch{
    if(alive&&generation===offlineGeneration){plans.value=[];giftStatus.value='error';}
  }finally{
    giftReading=false;
    if(alive&&generation!==offlineGeneration&&navigator.onLine)void refreshPlans();
  }
}
function onOffline(){
  offlineGeneration++;plans.value=[];giftStatus.value='error';
}
onMounted(()=>{
  void refreshPlans();
  preference=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  preference?.addEventListener('change',onMotionPreferenceChange);
  void prepareRewardMotion();
  window.addEventListener('offline',onOffline);
  if(stage.value&&typeof IntersectionObserver!=='undefined'){
    observer=new IntersectionObserver(entries=>{
      visible.value=entries.some(e=>e.isIntersecting);
      if(!visible.value&&motionState.value==='playing')settleRewardMotion();
    });
    observer.observe(stage.value);
  }else visible.value=true;
});
onBeforeUnmount(()=>{
  alive=false;stopAutoRotate();observer?.disconnect();observer=undefined;
  preference?.removeEventListener('change',onMotionPreferenceChange);preference=undefined;
  window.removeEventListener('offline',onOffline);
});
onUnmounted(settleRewardMotion);
</script>

<template>
  <div class="container home-reward-rail">
    <div ref="stage" class="reward-stage" :data-reward-motion="motionState">
      <div class="reward-voucher">
        <header class="reward-voucher-heading">
          <div class="reward-heading-copy" data-reward-reveal="heading">
            <p class="reward-kicker dop-kicker"><TicketPercent :size="15" aria-hidden="true"/> DOP Voucher</p>
            <h2 class="reward-title">Săn vé hời, tặng niềm vui</h2>
          </div>
          <RouterLink v-if="offer||status==='error'" :to="dealPath" class="reward-all" aria-label="Kho mã ưu đãi"><span class="reward-all-label">Kho mã ưu đãi</span><span class="reward-all-short" aria-hidden="true">Kho mã</span> <ArrowRight :size="18" aria-hidden="true"/></RouterLink>
        </header>
        <div class="reward-foil">
          <div class="deals-voucher-ticket reward-stub" data-reward-reveal="ticket">
            <template v-if="offer">
              <strong>−{{ offer.value }}%</strong>
              <span>{{ offer.code }}</span>
            </template>
            <template v-else>
              <TicketPercent :size="36" aria-hidden="true"/>
              <small>{{status==='empty'?'Kho mã':'DOP Voucher'}}</small>
            </template>
          </div>
          <div class="deals-voucher-copy reward-voucher-copy">
            <div class="reward-voucher-summary" data-reward-reveal="ticket">
            <h3 id="deals-voucher-heading" aria-live="polite">{{ offer?'Ưu đãi món nguyên giá':statusHeading }}</h3>
            <p v-if="offer" class="reward-voucher-description">Giảm {{offer.value}}% cho món lẻ nguyên giá từ {{formatMoney(offer.minimum)}}. Mỗi đơn 1 mã DOP, không giảm trên combo hoặc món đã giảm.</p>
            <p v-else class="reward-voucher-description">{{status==='empty'?'Ghé kho mã để khám phá ưu đãi tiếp theo.':status==='error'?'Kết nối chưa xác nhận được mã hiện hành.':status==='available'?'Xem các mã giảm giá đang có tại DOP Mart.':'Đang xác minh ưu đãi hiện hành.'}}</p>
            </div>
            <VoucherActionButton v-if="offer" :target="target" :is-saved="saved" :for-group="shoppingForGroup"
              class-name="reward-save deals-voucher-action" :busy="walletBusy||busy" :disabled="!!issue"
              :saving="voucherAction.active.value===voucherAction.key(target)" :checking="voucherAction.checking.value===voucherAction.key(target)"
              :problem="problem" @save="voucherAction.save(target)" @check="voucherAction.check(target)" @use="voucherAction.use(target)"/>
            <p v-if="issue" class="reward-voucher-issue" role="status">{{issue}}</p>
            <DopAsyncButton v-if="status==='error'" class="reward-retry" variant="outline" icon="refresh" label="Thử lại" :disabled="busy" @click="emit('retry')"/>
            <RouterLink v-else-if="!offer" :to="dealPath" class="reward-cta deals-voucher-action">Kho mã ưu đãi <ArrowRight :size="16" aria-hidden="true"/></RouterLink>
          </div>
          <span v-if="motionState!=='settled'&&offer" class="reward-sheen" data-reward-accent aria-hidden="true"/>
        </div>
      </div>

      <div class="reward-gift" :data-gift-status="giftStatus"
        @mouseenter="paused=true" @mouseleave="paused=false" @focusin="paused=true" @focusout="paused=false">
        <header class="reward-gift-heading">
          <div class="reward-gift-copy" data-reward-reveal="heading">
            <p class="reward-kicker dop-kicker"><Gift :size="15" aria-hidden="true"/> DOP Gift</p>
            <h2 class="reward-gift-title">Thẻ quà trả trước</h2>
            <p v-if="confirmedPlan" class="reward-gift-benefit">Thanh toán nhanh hoặc tặng đồng nghiệp.</p>
            <p v-else class="reward-gift-benefit" role="status">
              {{giftStatus==='error'?'Chưa tải được gói thẻ.':giftStatus==='empty'?'Chưa có gói thẻ đang mở.':'Đang kiểm tra mệnh giá…'}}
              <button v-if="giftStatus==='error'" class="reward-gift-retry" type="button" @click="refreshPlans">Thử lại</button>
            </p>
          </div>
          <RouterLink class="reward-all reward-buy-link" :to="{name:'prepaid',...(confirmedPlan?{query:{plan:confirmedPlan.id}}:{})}">
            Khám phá <ArrowRight :size="18" aria-hidden="true"/>
          </RouterLink>
        </header>

        <div v-if="fanPlans.length" class="reward-fan" aria-label="Thẻ DOP Gift">
          <button v-for="(plan,index) in fanPlans" :key="plan.id" type="button" class="reward-gift-card"
            :data-denomination="v1GiftDenomination(plan.faceValue)" :data-selected="choice===plan.id"
            :data-side="cardSide(index)" :data-slot="relativeSlot(index)"
            :style="cardStyle(plan,index)" :aria-label="'Chọn thẻ '+formatMoney(plan.faceValue)"
            :aria-pressed="choice===plan.id" :disabled="giftStatus!=='ready'" @click="choose(plan.id)">
            <span class="reward-gift-reveal" data-reward-reveal="gift"><span class="reward-gift-face">
              <span class="reward-card-head">
                <strong class="reward-card-value">{{denomination(plan.faceValue)}}</strong>
                <span v-if="giftStatus==='ready'&&plan.faceValue>plan.price" class="reward-card-save" data-reward-accent>Tiết kiệm {{formatMoney(plan.faceValue-plan.price)}}</span>
              </span>
              <span v-if="giftStatus==='ready'" class="reward-card-price">
                <span class="reward-card-price-label">Giá bán</span>
                <b class="reward-card-price-num">{{formatMoney(plan.price)}}</b>
              </span>
              <span class="reward-card-brand"><Gift :size="15" aria-hidden="true"/> DOP Gift</span>
              <template v-if="motionState!=='settled'&&choice===plan.id&&plan.faceValue>plan.price">
                <i class="reward-sheen" data-reward-accent aria-hidden="true"/>
                <i class="reward-sparkle" data-reward-accent aria-hidden="true"/>
              </template>
            </span></span>
          </button>
        </div>
        <div v-else class="reward-gift-placeholder" data-reward-reveal="gift" aria-hidden="true">
          <span><Gift :size="40"/> DOP Gift</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* The approved gold foil and red stage are local expressions of current
   commerce and Gift tokens, not a new brand palette. */
.reward-stage {
  --reward-red:var(--commerce-action);
  --reward-gold:var(--v1-gift-gold-light);
  --reward-ink:var(--v1-gift-gold-ink);
  display:grid;grid-template-columns:minmax(20rem,26rem) minmax(0,1fr);gap:var(--space-6);align-items:stretch;
  border-radius:var(--radius-lg);background:var(--reward-red);padding:var(--space-5) var(--space-6);
  color:var(--text-on-brand);font:var(--font-regular) var(--text-sm)/var(--leading-normal) var(--font-body);font-variant-numeric:tabular-nums;
  clip-path:inset(-190px 0px 0px 0px round 0 0 var(--radius-lg) var(--radius-lg));
}
.reward-voucher,.reward-gift {display:flex;flex-direction:column;gap:var(--space-3);min-width:0;}
.reward-voucher {width:100%;justify-content:center;padding-inline-end:var(--space-6);border-inline-end:1px solid color-mix(in srgb,var(--bg-surface) 18%,transparent);}
.reward-voucher-heading,.reward-gift-heading {display:flex;align-items:flex-start;justify-content:space-between;gap:var(--space-3);width:100%;position:relative;z-index:2;}
.reward-gift-heading {align-items:flex-end;z-index:4;}
.reward-title {margin:0;text-wrap:balance;color:var(--text-on-brand);font:var(--font-semibold) var(--text-sm)/var(--leading-normal) var(--font-body);}
.reward-heading-copy,.reward-gift-copy {display:grid;gap:var(--space-1);min-width:0;}
.reward-gift-copy {max-width:13.5rem;}
.reward-kicker {--kicker-accent:var(--reward-gold);--kicker-ink:var(--reward-gold);}
.reward-gift .reward-kicker {--kicker-accent:var(--reward-gold);--kicker-ink:var(--text-on-brand);}
.reward-gift-title {margin:0;color:var(--text-on-brand);font:var(--font-semibold) var(--text-sm)/var(--leading-normal) var(--font-body);}
.reward-gift-benefit {margin:0;color:color-mix(in srgb,var(--text-on-brand) 90%,transparent);font:var(--font-regular) var(--text-label)/var(--leading-normal) var(--font-body);text-wrap:balance;}
.reward-foil {position:relative;display:grid;grid-template-columns:minmax(5.25rem,.54fr) minmax(0,1.46fr);width:100%;min-height:0;overflow:hidden;border-radius:var(--radius-md);color:var(--reward-ink);background:linear-gradient(115deg,var(--v1-gift-gold-deep),var(--reward-gold) 22%,color-mix(in srgb,var(--v1-gift-gold-deep) 55%,var(--reward-gold)) 40%,var(--badge-promo-bg) 56%,var(--reward-gold) 78%,color-mix(in srgb,var(--v1-gift-gold-deep) 72%,var(--reward-gold)));outline:1px solid color-mix(in srgb,var(--reward-ink) 16%,transparent);outline-offset:-5px;transform:rotate(-1deg);isolation:isolate;margin-inline:0;box-shadow:0 var(--space-3) var(--space-5) color-mix(in srgb,var(--v1-logo-ink) 32%,transparent);}
.reward-stage .reward-stub {position:relative;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:var(--space-1);padding:var(--space-3) var(--space-2);min-width:0;border:0;border-inline-end:2px dashed var(--reward-ink);color:var(--reward-ink);}
.reward-stub::before,.reward-stub::after {content:'';position:absolute;inset-inline-end:calc(-1 * var(--space-2) - 2px);width:var(--space-5);aspect-ratio:1;background:var(--reward-red);border-radius:50%;top:calc(-1 * var(--space-2) - 2px);z-index:2;}
.reward-stub::after {top:auto;bottom:calc(-1 * var(--space-2) - 2px);}
.reward-stage .reward-stub strong {font:var(--font-bold) clamp(var(--text-xl),2.1vw,var(--text-2xl))/1.1 var(--font-heading);font-variant-numeric:tabular-nums;color:var(--reward-ink);letter-spacing:var(--tracking-tight);}
.reward-stage .reward-stub span {font:var(--font-semibold) var(--text-xs)/var(--leading-snug) var(--font-heading);letter-spacing:0.03em;color:var(--reward-ink);overflow-wrap:anywhere;max-width:100%;}
.reward-stage .reward-voucher-copy {min-width:0;display:flex;flex-direction:column;justify-content:center;align-items:start;gap:var(--space-2);padding:var(--space-3);}
.reward-voucher-summary {display:grid;gap:var(--space-2);min-width:0;width:100%;}
.reward-voucher-copy h3 {margin:0;font:var(--font-bold) var(--text-sm)/var(--leading-snug) var(--font-heading);color:var(--reward-ink);}
.reward-stage .reward-voucher-copy p {margin:0;color:var(--reward-ink);font:var(--font-medium) var(--text-label)/var(--leading-normal) var(--font-body);font-variant-numeric:tabular-nums;}
.reward-stage :is(.reward-cta,.reward-retry,.reward-save) {display:inline-flex;align-items:center;justify-content:center;gap:var(--space-2);min-height:var(--btn-height-md);padding-inline:var(--space-4);border-radius:var(--radius-pill);font:var(--font-semibold) var(--text-sm)/var(--leading-snug) var(--font-body);text-decoration:none;white-space:normal;}
.reward-stage .reward-cta {background:var(--reward-ink);color:var(--reward-gold);border:1px solid var(--reward-ink);}
.reward-stage :deep(.reward-save) {max-width:100%;border-radius:var(--radius-pill);min-height:var(--btn-height-md);}
/* Only idle save inherits the foil ink. Confirmed/pending/recovery retain the
   common component's semantic states, not an invented colour. */
.reward-stage :deep(.reward-save[data-phase=idle]) {background:var(--reward-ink);color:var(--reward-gold);border-color:var(--reward-ink);}
.reward-stage .reward-cta:hover,.reward-stage :deep(.reward-save[data-phase=idle]:hover) {filter:brightness(1.08);}
.reward-all {display:inline-flex;align-items:center;gap:var(--space-1);flex:none;min-height:var(--btn-height-md);color:var(--reward-gold);font-size:var(--text-sm);font-weight:var(--font-bold);line-height:var(--leading-snug);text-decoration:none;white-space:nowrap;}
.reward-all-short {display:none;}
.reward-all:hover {text-decoration:underline;text-underline-offset:3px;}
.reward-all:hover svg {transform:translateX(2px);}
.reward-all svg {transition:transform var(--motion-fast,160ms) ease;}
.reward-gift-retry {display:inline-flex;align-items:center;min-height:var(--btn-height-md);margin-inline-start:var(--space-2);background:transparent;border:0;color:var(--reward-gold);text-decoration:underline;font:inherit;cursor:pointer;}
.reward-gift {position:relative;justify-content:space-between;}
.reward-fan {--fan-step:50%;--fan-arc:13px;--fan-tilt-step:9deg;position:relative;z-index:3;flex:1 1 auto;min-height:10.5rem;perspective:1200px;isolation:isolate;}
.reward-gift-card {
  --gift-deep:var(--status-info-text);--gift-light:var(--status-info-text);--gift-on:var(--text-on-brand);
  position:absolute;inset-inline-start:50%;top:50%;width:clamp(9rem,33%,17.5rem);aspect-ratio:1.6;border:0;padding:0;border-radius:var(--radius-md);background:transparent;cursor:pointer;
  transform:translate(-50%,-50%) translate(calc(var(--fan-offset) * var(--fan-step)),calc(var(--fan-arc-mul) * var(--fan-arc) - var(--space-3))) rotate(calc(var(--fan-offset) * var(--fan-tilt-step))) scale(calc(1 - var(--fan-abs) * .065));
  z-index:var(--fan-order);transition:transform .72s var(--ease-out);
}
.reward-gift-card[data-denomination=jade] {--gift-deep:var(--v1-gift-jade-deep);--gift-light:var(--v1-gift-jade-light);--gift-save-bg:var(--reward-gold);--gift-save-ink:var(--reward-ink);}
.reward-gift-card[data-denomination=sapphire] {--gift-deep:var(--v1-gift-sapphire-deep);--gift-light:var(--v1-gift-sapphire-light);--gift-save-bg:var(--reward-gold);--gift-save-ink:var(--reward-ink);}
.reward-gift-card[data-denomination=ruby] {--gift-deep:var(--v1-gift-ruby-deep);--gift-light:var(--v1-gift-ruby-light);--gift-save-bg:var(--reward-gold);--gift-save-ink:var(--reward-ink);}
.reward-gift-card[data-denomination=gold] {--gift-deep:var(--v1-gift-gold-deep);--gift-light:var(--v1-gift-gold-light);--gift-on:var(--v1-gift-gold-ink);--gift-save-bg:var(--v1-gift-gold-ink);--gift-save-ink:var(--v1-gift-gold-light);}
.reward-gift-card[data-denomination=amethyst] {--gift-deep:var(--v1-gift-amethyst-deep);--gift-light:var(--v1-gift-amethyst-light);--gift-save-bg:var(--reward-gold);--gift-save-ink:var(--reward-ink);}
.reward-gift-card[data-selected=true] {min-block-size:7.5rem;transform:translate(-50%,-50%) translate(0,calc(-1 * var(--space-10))) scale(1.2);}
.reward-gift-reveal {position:absolute;inset:0;}
.reward-gift-face {position:absolute;inset:0;display:flex;flex-direction:column;align-items:start;justify-content:space-between;gap:var(--space-1);padding:var(--space-3) var(--space-4);border:1px solid color-mix(in srgb,var(--bg-surface) 60%,transparent);border-radius:var(--radius-md);overflow:hidden;isolation:isolate;color:var(--gift-on);background:linear-gradient(135deg,var(--gift-deep),var(--gift-light));box-shadow:0 var(--space-3) var(--space-6) color-mix(in srgb,var(--v1-logo-ink) 45%,transparent);transition:box-shadow var(--motion-page) var(--ease-out),border-color var(--motion-page) var(--ease-out);}
.reward-gift-card[data-selected=true] .reward-gift-face {padding:var(--space-4) var(--space-5);border-color:color-mix(in srgb,var(--reward-gold) 78%,var(--bg-surface));box-shadow:0 32px 54px -10px color-mix(in srgb,var(--v1-logo-ink) 68%,transparent),0 0 var(--space-7) color-mix(in srgb,var(--reward-gold) 52%,var(--bg-surface));}
.reward-gift-card[data-side=right] .reward-gift-face {align-items:flex-end;text-align:end;}
.reward-gift-card[data-side=right] .reward-card-head,.reward-gift-card[data-side=right] .reward-card-price {align-items:flex-end;text-align:end;}
.reward-gift-face::before,.reward-gift-face::after {content:'';position:absolute;right:-12%;top:-35%;width:58%;aspect-ratio:1;border-radius:50%;border:var(--space-4) solid color-mix(in srgb,var(--bg-surface) 18%,transparent);z-index:-1;}
.reward-gift-face::after {right:9%;top:auto;bottom:-63%;}
.reward-card-head {display:flex;flex-direction:column;align-items:flex-start;gap:var(--space-1-5);max-width:100%;}
.reward-gift-face .reward-card-value {font:var(--font-extrabold) clamp(var(--text-xl),2.5vw,var(--text-3xl))/1.05 var(--font-heading);font-variant-numeric:tabular-nums;letter-spacing:var(--tracking-tight);color:var(--gift-on);overflow-wrap:anywhere;}
.reward-card-save {display:inline-flex;align-items:center;padding:var(--space-0-5) var(--space-2);border-radius:var(--radius-pill);background:var(--gift-save-bg,var(--reward-gold));color:var(--gift-save-ink,var(--reward-ink));font:var(--font-bold) var(--text-xs)/var(--leading-snug) var(--font-body);font-variant-numeric:tabular-nums;letter-spacing:0.01em;white-space:nowrap;box-shadow:0 2px 6px color-mix(in srgb,var(--v1-logo-ink) 24%,transparent);}
.reward-card-price {display:flex;flex-direction:column;align-items:flex-start;gap:var(--space-0-5);color:var(--gift-on);text-align:start;overflow-wrap:anywhere;}
.reward-card-price-label {font:var(--font-medium) var(--text-xs)/var(--leading-snug) var(--font-body);opacity:.9;}
.reward-card-price-num {font:var(--font-bold) clamp(var(--text-sm),1.15vw,var(--text-md))/var(--leading-tight) var(--font-heading);font-variant-numeric:tabular-nums;color:var(--gift-on);}
.reward-gift-card[data-selected=true] .reward-card-price-num {font-size:clamp(var(--text-base),1.3vw,var(--text-lg));}
.reward-gift-face .reward-card-brand {display:inline-flex;align-items:center;gap:var(--space-1);font:var(--font-semibold) var(--text-xs)/var(--leading-snug) var(--font-body);opacity:.92;}
.reward-gift-placeholder {min-height:11rem;display:grid;place-items:center;}
.reward-gift-placeholder span {display:flex;align-items:center;gap:var(--space-3);color:var(--text-on-brand);border:1px dashed var(--reward-gold);padding:var(--space-6);border-radius:var(--radius-md);background:color-mix(in srgb,var(--reward-red) 82%,var(--bg-surface));font-weight:var(--font-bold);}
.reward-gift-card:disabled {cursor:default;opacity:.75;}
.reward-sheen {position:absolute;inset-block:-60%;left:-45%;width:28%;background:linear-gradient(90deg,transparent,color-mix(in srgb,var(--reward-gold) 44%,transparent) 28%,color-mix(in srgb,var(--bg-surface) 92%,transparent) 50%,color-mix(in srgb,var(--reward-gold) 44%,transparent) 72%,transparent);transform:translateX(0) rotate(22deg);pointer-events:none;opacity:0;z-index:1;}
.reward-sparkle {position:absolute;top:14%;right:14%;width:16px;height:16px;background:var(--bg-surface);clip-path:polygon(50% 0%,62% 38%,100% 50%,62% 62%,50% 100%,38% 62%,0% 50%,38% 38%);opacity:0;transform:scale(.3);pointer-events:none;z-index:2;}
/* Only pre-arm offscreen content after the motion chunk is ready. The
   outer card fan and all action hit targets keep their approved CSS geometry. */
@media(prefers-reduced-motion:no-preference){
  .reward-stage:is([data-reward-motion=armed],[data-reward-motion=playing]) [data-reward-reveal] {opacity:0;}
}
/* Do not depend on a media style refresh to restore the first settled frame. */
.reward-stage[data-reward-motion=settled] :is([data-reward-reveal],[data-reward-accent]) {opacity:1!important;transform:none!important;transition:none;}
.reward-stage :is(a,button):focus-visible {outline:3px solid var(--reward-gold);outline-offset:3px;}
.reward-foil :is(a,button):focus-visible {outline-color:var(--reward-ink);}
@media(min-width:1001px) {
  /* Keep stage height compact & unchanged while the +20% spotlight card
     soars boldly above the top rim in 3D and the 5-card rainbow arc sweeps corner-to-corner. */
  .reward-stage:has(.reward-fan) {margin-block-start:clamp(6.5rem,8.5vw,9.5rem);}
  /* The floating spotlight occupies the upper rail; keep the heading and
     exact-plan CTA outside that overlapping stack. */
  .reward-gift:has(.reward-fan) .reward-gift-heading {order:1;display:grid;grid-template-columns:1fr auto 1fr;align-items:end;}
  .reward-gift:has(.reward-fan) .reward-gift-copy {grid-column:2;justify-items:center;text-align:center;max-width:22rem;gap:var(--space-0-5);}
  .reward-gift:has(.reward-fan) .reward-buy-link {grid-column:3;justify-self:end;}
  .reward-fan {--fan-step:56%;--fan-arc:13px;--fan-tilt-step:9deg;min-height:10.5rem;margin-block-start:calc(-1 * var(--space-6));}
  .reward-gift-card {top:45%;width:clamp(10.5rem,30.5%,20.5rem);}
  .reward-gift-card[data-selected=true] {transform:translate(-50%,-50%) translate(0,calc(-1 * (var(--space-12) + var(--space-6)))) scale(1.26);}
}
@media(max-width:1000px) {
  .reward-stage {grid-template-columns:minmax(0,.84fr) minmax(0,1.16fr);padding:var(--space-4) var(--space-5);gap:var(--space-5);}
  .reward-voucher {padding-inline-end:0;border-inline-end:0;}
  .reward-stage .reward-voucher-copy {padding:var(--space-3);}
  .reward-fan {--fan-step:42%;--fan-arc:13px;--fan-tilt-step:8.5deg;min-height:11rem;}
  .reward-gift-card {width:clamp(8.5rem,36%,13rem);}
  .reward-gift-card[data-selected=true] {width:clamp(10.5rem,40%,13rem);}
  .reward-gift-card[data-selected=true] .reward-gift-face {padding:var(--space-2) var(--space-3);gap:var(--space-0-5);}
}
@media(max-width:767px) {
  .reward-sheen,.reward-sparkle {display:none;}
  .reward-stage {grid-template-columns:minmax(0,1fr);padding:var(--space-3-5,0.875rem) var(--space-4);gap:var(--space-3);}
  .reward-voucher,.reward-gift {gap:var(--space-2);}
  .reward-voucher-heading {align-items:center;}
  .reward-voucher-heading .reward-title {text-wrap:pretty;font-size:var(--text-xs);}
  .reward-voucher-heading .reward-all,.reward-gift-heading .reward-all {font-size:var(--text-sm);gap:var(--space-1);min-height:2rem;}
  .reward-voucher-heading .reward-all-label {display:none;}
  .reward-voucher-heading .reward-all-short {display:inline;}
  /* 1. Compact mobile voucher proportions (~2.6:1 horizontal ticket) */
  .reward-foil {grid-template-columns:minmax(4.75rem,.56fr) minmax(0,1.84fr);min-height:0;transform:none;margin-inline:0;}
  .reward-stage .reward-stub {padding:var(--space-2) var(--space-1-5);gap:2px;}
  .reward-stage .reward-stub strong {font-size:var(--text-lg);line-height:1.05;}
  .reward-stage .reward-stub span {font-size:0.6875rem;}
  .reward-stage .reward-voucher-copy {padding:var(--space-2) var(--space-3);gap:var(--space-1);}
  .reward-voucher-copy h3 {font-size:var(--text-sm);line-height:var(--leading-snug);}
  .reward-stage .reward-voucher-copy p {font-size:var(--text-xs);line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;}
  .reward-stage :is(.reward-cta,.reward-retry,.reward-save),.reward-stage :deep(.reward-save) {min-height:2rem;padding:0.25rem var(--space-3-5,0.875rem);font-size:var(--text-xs);}
  /* 3. Keep master kicker style, sync gold ink & 1-line subtitle with DOP Voucher */
  .reward-gift-heading {align-items:center;}
  .reward-gift-copy {gap:var(--space-1);max-width:none;}
  .reward-gift-title {text-wrap:pretty;font-size:var(--text-xs);}
  .reward-gift-benefit:not([role="status"]) {display:none;}
  .reward-gift .reward-kicker {--kicker-ink:var(--reward-gold);}
  /* 2. Show 3-card fan only + larger spotlight gift card balanced with voucher */
  .reward-fan {--fan-step:48%;--fan-arc:14px;--fan-tilt-step:11deg;min-height:clamp(11rem,42vw,13rem);margin-block-start:var(--space-1);}
  .reward-gift-card {top:55%;width:min(50%,11rem);}
  .reward-gift-card:not([data-slot="-1"]):not([data-slot="0"]):not([data-slot="1"]) {opacity:0;pointer-events:none;visibility:hidden;}
  .reward-gift-card[data-selected=true] {width:min(66%,14.25rem);min-block-size:8.25rem;transform:translate(-50%,-50%) translate(0,calc(-1 * var(--space-2))) scale(1.04);}
  .reward-gift-face {padding:var(--space-2) var(--space-2-5,0.625rem);}
  .reward-gift-card[data-selected=true] .reward-gift-face {padding:var(--space-2-5,0.625rem) var(--space-3);gap:var(--space-1);}
  .reward-gift-card[data-selected=true] .reward-card-value {font-size:clamp(1.375rem,5.8vw,1.65rem);}
  .reward-gift-card[data-selected=true] .reward-card-price-num {font-size:clamp(1rem,4.2vw,1.2rem);}
}
@media(max-width:359px){.reward-gift-face .reward-card-price {font-size:var(--text-xs);}.reward-gift-face .reward-card-brand svg {display:none;}.reward-stage .reward-cta,.reward-stage .reward-save {padding-inline:var(--space-2);}}
@media(hover:hover) and (min-width:768px) and (prefers-reduced-motion:no-preference){
  .reward-foil {transition:transform var(--motion-slow) var(--ease-out),box-shadow var(--motion-slow) var(--ease-out);}
  .reward-foil:hover {transform:rotate(0deg) scale(1.015);box-shadow:0 var(--space-4) var(--space-6) color-mix(in srgb,var(--v1-logo-ink) 38%,transparent);}
  .reward-gift-card:not([data-selected=true]):not(:disabled):hover {transform:translate(-50%,-50%) translate(calc(var(--fan-offset) * var(--fan-step)),calc(var(--fan-arc-mul) * var(--fan-arc) - var(--space-10))) rotate(calc(var(--fan-offset) * 4deg)) scale(1.06);z-index:9;}
  .reward-gift-card:not([data-selected=true]):not(:disabled):hover .reward-gift-face {box-shadow:0 26px 40px -6px color-mix(in srgb,var(--v1-logo-ink) 60%,transparent),0 0 var(--space-5) color-mix(in srgb,var(--gift-light) 62%,var(--bg-surface));}
}
@media(prefers-reduced-motion:reduce){
  .reward-sheen,.reward-sparkle {display:none;}
  .reward-gift-card,.reward-gift-face {transition:none;}
  .reward-stage :is([data-reward-reveal],[data-reward-accent]) {opacity:1!important;transform:none!important;}
}
</style>
