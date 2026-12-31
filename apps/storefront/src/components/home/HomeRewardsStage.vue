<script setup lang="ts">
import { ArrowRight, Gift, Sparkles, TicketPercent } from '@lucide/vue';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import DopAsyncButton from '../common/DopAsyncButton.vue';
import VoucherActionButton from '../deals/VoucherActionButton.vue';
import { useVoucherCardAction } from '../../composables/useVoucherCardAction';
import { dealsState, voucherIssue } from '../../stores/deals';
import { shoppingForGroup } from '../../stores/groupShopping';
import { connected, request } from '../../services/customer';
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
const fanPlans=computed(()=>{
  const index=Math.max(0,plans.value.findIndex(p=>p.id===choice.value));
  const start=Math.max(0,Math.min(index-1,plans.value.length-4));
  return plans.value.slice(start,start+4);
});
function denomination(face:number) {
  return face>=1_000_000&&face%1_000_000===0 ? face/1_000_000+'M' : face%1000===0?face/1000+'K':formatMoney(face);
}
function choose(id:string) {
  if(giftStatus.value==='ready'&&plans.value.some(plan=>plan.id===id))choice.value=id;
}
function cardStyle(plan:PrepaidPlan,index:number) {
  const offset=index-(fanPlans.value.length-1)/2;
  return {'--fan-x':offset*25+'%','--fan-y':Math.abs(offset)*9+'px','--fan-tilt':offset*7+'deg','--fan-order':plan.id===choice.value?10:index+1};
}
let alive=true, giftQueued=false, giftRequest:AbortController|undefined;
let refreshTimer:ReturnType<typeof setInterval>|undefined;
const stage=ref<HTMLElement|null>(null), visible=ref(false);
let observer:IntersectionObserver|undefined;
function readPlans(rows:unknown):PrepaidPlan[] {
  if(!Array.isArray(rows))throw Error('Invalid Gift catalogue');
  const ids=new Set<string>();
  for(const p of rows) {
    if(!p||typeof p.id!=='string'||!p.id.trim()||ids.has(p.id)||typeof p.name!=='string'||typeof p.active!=='boolean'||
       !Number.isSafeInteger(p.faceValue)||p.faceValue<=0||!Number.isSafeInteger(p.price)||p.price<=0||p.price>p.faceValue)
       throw Error('Invalid Gift plan');
    ids.add(p.id);
  }
  return rows.filter(p=>p.active).sort((a,b)=>a.faceValue-b.faceValue||a.id.localeCompare(b.id));
}
async function refreshPlans() {
  if(!alive||document.hidden)return;
  giftQueued=true;
  if(giftRequest)return;
  giftQueued=false;
  const controller=new AbortController();giftRequest=controller;
  giftStatus.value='loading';
  try {
    const rows=await request<PrepaidPlan[]>('/commerce/prepaid/plans','GET',undefined,controller.signal);
    if(!alive||controller.signal.aborted||giftQueued)return;
    const active=readPlans(rows);
    plans.value=active;
    if(!active.some(p=>p.id===choice.value))choice.value=active.find(p=>p.faceValue===300000)?.id??active[0]?.id??'';
    giftStatus.value=active.length?'ready':'empty';
  }catch{
    if(alive&&!controller.signal.aborted){plans.value=[];giftStatus.value='error';}
  }finally{
    giftRequest=undefined;
    if(giftQueued&&alive)void refreshPlans();
  }
}
function onVisible(){
  if(!document.hidden)void refreshPlans();
}
function onOffline(){
  giftQueued=false;giftRequest?.abort();plans.value=[];giftStatus.value='error';
}
onMounted(()=>{
  void refreshPlans();
  window.addEventListener('focus',onVisible);
  window.addEventListener('online',onVisible);
  window.addEventListener('offline',onOffline);
  document.addEventListener('visibilitychange',onVisible);
  refreshTimer=setInterval(onVisible,25000);
  if(stage.value&&typeof IntersectionObserver!=='undefined'){
    observer=new IntersectionObserver(entries=>{visible.value=entries.some(e=>e.isIntersecting);});
    observer.observe(stage.value);
  }else visible.value=true;
});
onBeforeUnmount(()=>{
  alive=false;giftQueued=false;giftRequest?.abort();clearInterval(refreshTimer);observer?.disconnect();
  window.removeEventListener('focus',onVisible);window.removeEventListener('online',onVisible);window.removeEventListener('offline',onOffline);
  document.removeEventListener('visibilitychange',onVisible);
});
</script>

<template>
  <div class="container home-reward-rail">
    <div ref="stage" class="reward-stage" :data-visible="visible">
      <div class="reward-voucher">
        <header class="reward-voucher-heading">
          <div class="reward-heading-copy">
            <p class="reward-kicker"><TicketPercent :size="16" aria-hidden="true"/> DOP Voucher</p>
            <h2 class="reward-title">Săn vé hời, tặng niềm vui</h2>
          </div>
          <RouterLink v-if="offer||status==='error'" :to="dealPath" class="reward-all" aria-label="Kho mã ưu đãi"><span class="reward-all-label">Kho mã ưu đãi</span><span class="reward-all-short" aria-hidden="true">Kho mã</span> <ArrowRight :size="16" aria-hidden="true"/></RouterLink>
        </header>
        <div class="reward-foil">
          <div class="deals-voucher-ticket reward-stub">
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
            <h3 id="deals-voucher-heading" aria-live="polite">{{ offer?'Ưu đãi món nguyên giá':statusHeading }}</h3>
            <p v-if="offer">Giảm {{offer.value}}% cho món lẻ nguyên giá từ {{formatMoney(offer.minimum)}}. Mỗi đơn 1 mã DOP, không giảm trên combo hoặc món đã giảm.</p>
            <p v-else>{{status==='empty'?'Ghé kho mã để khám phá ưu đãi tiếp theo.':status==='error'?'Kết nối chưa xác nhận được mã hiện hành.':status==='available'?'Xem các mã giảm giá đang có tại DOP Mart.':'Đang xác minh ưu đãi hiện hành.'}}</p>
            <VoucherActionButton v-if="offer" :target="target" :is-saved="saved" :for-group="shoppingForGroup"
              class-name="reward-save deals-voucher-action" :busy="walletBusy||busy" :disabled="!!issue"
              :saving="voucherAction.active.value===voucherAction.key(target)" :checking="voucherAction.checking.value===voucherAction.key(target)"
              :problem="problem" @save="voucherAction.save(target)" @check="voucherAction.check(target)" @use="voucherAction.use(target)"/>
            <p v-if="issue" class="reward-voucher-issue" role="status">{{issue}}</p>
            <DopAsyncButton v-if="status==='error'" class="reward-retry" variant="outline" icon="refresh" label="Thử lại" :disabled="busy" @click="emit('retry')"/>
            <RouterLink v-else-if="!offer" :to="dealPath" class="reward-cta deals-voucher-action">Kho mã ưu đãi <ArrowRight :size="16" aria-hidden="true"/></RouterLink>
          </div>
          <span class="reward-sheen" aria-hidden="true"/>
        </div>
      </div>

      <div class="reward-gift" :data-gift-status="giftStatus">
        <h2 class="reward-kicker reward-gift-title"><Gift :size="16" aria-hidden="true"/> DOP Gift</h2>
        <div v-if="fanPlans.length" class="reward-fan" aria-label="Thẻ DOP Gift">
          <button v-for="(plan,index) in fanPlans" :key="plan.id" type="button" class="reward-gift-card"
            :data-denomination="v1GiftDenomination(plan.faceValue)" :data-selected="choice===plan.id"
            :style="cardStyle(plan,index)" :aria-label="'Chọn thẻ '+formatMoney(plan.faceValue)" tabindex="-1" :aria-pressed="choice===plan.id"
            :disabled="giftStatus!=='ready'" @click="choose(plan.id)">
            <span class="reward-gift-face">
              <strong>{{denomination(plan.faceValue)}}</strong>
              <span v-if="giftStatus==='ready'" class="reward-card-price">Giá bán {{formatMoney(plan.price)}}</span>
              <span class="reward-card-brand"><Gift :size="16" aria-hidden="true"/> DOP Gift</span>
              <i class="reward-sheen" aria-hidden="true"/>
            </span>
          </button>
        </div>
        <div v-else class="reward-gift-placeholder" aria-hidden="true">
          <span><Gift :size="40"/> DOP Gift</span>
        </div>
        <div v-if="plans.length" class="reward-plan-options" :style="{'--plan-columns':Math.min(plans.length,5)}" role="group" aria-label="Chọn mệnh giá DOP Gift">
          <button v-for="plan in plans" :key="plan.id" type="button" :aria-pressed="choice===plan.id"
            :aria-label="'Mệnh giá '+formatMoney(plan.faceValue)+ ' · '+plan.name" :disabled="giftStatus!=='ready'"
            @click="choose(plan.id)">{{denomination(plan.faceValue)}}</button>
        </div>
        <div class="reward-gift-footer">
          <div v-if="confirmedPlan" class="reward-gift-price" aria-live="polite">
            <strong v-if="confirmedPlan.faceValue>confirmedPlan.price">Tiết kiệm {{formatMoney(confirmedPlan.faceValue-confirmedPlan.price)}}</strong>
          </div>
          <div v-else class="reward-gift-price" role="status">
            <strong>{{giftStatus==='error'?'Chưa tải được gói thẻ':giftStatus==='empty'?'Chưa có gói thẻ đang mở':'Đang kiểm tra mệnh giá…'}}</strong>
            <p>Chọn thẻ trả trước để sử dụng hoặc tặng đồng nghiệp.</p>
            <button v-if="giftStatus==='error'" class="reward-gift-retry" type="button" @click="refreshPlans">Thử lại gói thẻ</button>
          </div>
          <RouterLink class="reward-cta reward-buy" :to="{name:'prepaid',...(confirmedPlan?{query:{plan:confirmedPlan.id}}:{})}">
            {{confirmedPlan?'Mua DOP Gift '+denomination(confirmedPlan.faceValue):'Xem DOP Gift'}} <ArrowRight :size="16" aria-hidden="true"/>
          </RouterLink>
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
  display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:var(--space-8);
  border-radius:var(--radius-lg);background:var(--reward-red);padding:var(--space-5) var(--space-8);
  color:var(--text-on-brand);font:var(--font-regular) var(--text-sm)/var(--leading-normal) var(--font-heading);
}
.reward-voucher,.reward-gift {display:flex;flex-direction:column;gap:var(--space-3);min-width:0;justify-content:center;}
.reward-voucher-heading {display:flex;align-items:center;justify-content:space-between;gap:var(--space-2);}
.reward-title {margin:0;text-wrap:balance;color:var(--text-on-brand);font:var(--font-bold) var(--text-2xl)/var(--leading-snug) var(--font-heading);}
.reward-heading-copy {display:grid;gap:var(--space-1);min-width:0;}
.reward-kicker {display:flex;align-items:center;gap:var(--space-1);margin:0;color:var(--reward-gold);font:var(--font-bold) var(--text-kicker)/var(--leading-normal) var(--font-body);letter-spacing:var(--tracking-kicker);text-transform:uppercase;}
.reward-gift-title {grid-area:title;}
.reward-foil {position:relative;display:grid;grid-template-columns:minmax(0,.9fr) minmax(0,1.7fr);min-height:0;overflow:hidden;border-radius:var(--radius-md);color:var(--reward-ink);background:linear-gradient(115deg,var(--v1-gift-gold-deep),var(--reward-gold) 22%,var(--v1-gift-gold-deep) 40%,var(--badge-promo-bg) 54%,var(--reward-gold) 73%,var(--v1-gift-gold-deep));transform:rotate(-1deg);isolation:isolate;margin-inline:var(--space-2);box-shadow:0 var(--space-3) var(--space-5) color-mix(in srgb,var(--v1-logo-ink) 28%,transparent);}
.reward-stage .reward-stub {position:relative;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:var(--space-2);padding:var(--space-4);min-width:0;border:0;border-inline-end:2px dashed var(--reward-ink);color:var(--reward-ink);}
.reward-stub::before,.reward-stub::after {content:'';position:absolute;inset-inline-end:calc(-1 * var(--space-3));width:var(--space-6);aspect-ratio:1;background:var(--reward-red);border-radius:50%;top:calc(-1 * var(--space-3));z-index:2;}
.reward-stub::after {top:auto;bottom:calc(-1 * var(--space-3));}
.reward-stage .reward-stub strong {font:var(--font-bold) clamp(var(--text-2xl),3.6vw,var(--text-hero))/1 var(--font-heading);color:var(--reward-ink);letter-spacing:var(--tracking-tight);}
.reward-stage .reward-stub span {font:var(--font-semibold) var(--text-label)/var(--leading-snug) var(--font-heading);color:var(--reward-ink);overflow-wrap:anywhere;max-width:100%;}
.reward-stage .reward-voucher-copy {min-width:0;display:flex;flex-direction:column;justify-content:center;align-items:start;gap:var(--space-2);padding:var(--space-4);}
.reward-voucher-copy h3 {margin:0;font:var(--font-bold) var(--text-lg)/var(--leading-snug) var(--font-heading);color:var(--reward-ink);}
.reward-stage .reward-voucher-copy p {margin:0;color:var(--reward-ink);font:var(--font-regular) var(--text-sm)/var(--leading-normal) var(--font-heading);}
.reward-stage :is(.reward-cta,.reward-retry,.reward-save) {display:inline-flex;align-items:center;justify-content:center;gap:var(--space-2);min-height:var(--btn-height-md);padding-inline:var(--space-4);border-radius:var(--radius-pill);font:var(--font-semibold) var(--text-sm)/var(--leading-snug) var(--font-heading);text-decoration:none;white-space:normal;}
.reward-stage .reward-cta {background:var(--reward-ink);color:var(--reward-gold);border:1px solid var(--reward-ink);}
.reward-stage :deep(.reward-save) {max-width:100%;border-radius:var(--radius-pill);min-height:var(--btn-height-md);}
/* Only idle save inherits the foil ink. Confirmed/pending/recovery retain the
   common component's semantic states, not an invented colour. */
.reward-stage :deep(.reward-save[data-phase=idle]) {background:var(--reward-ink);color:var(--reward-gold);border-color:var(--reward-ink);}
.reward-stage .reward-cta:hover,.reward-stage :deep(.reward-save[data-phase=idle]:hover) {filter:brightness(1.08);}
.reward-stage .reward-buy {background:var(--bg-surface);color:var(--cta-secondary-text);border-color:var(--bg-surface);}
.reward-all {display:inline-flex;align-items:center;gap:var(--space-2);flex:none;min-height:var(--btn-height-md);color:var(--reward-gold);font-weight:var(--font-semibold);text-decoration:none;}
.reward-all-short {display:none;}
.reward-all:hover {text-decoration:underline;}
.reward-fan {grid-area:fan;position:relative;min-height:calc(var(--space-12)*3.1);perspective:1000px;isolation:isolate;}
.reward-gift-card {
  --gift-deep:var(--status-info-text);--gift-light:var(--status-info-text);--gift-on:var(--text-on-brand);
  position:absolute;inset-inline-start:50%;top:50%;width:min(52%,16rem);aspect-ratio:1.6;border:0;padding:0;border-radius:var(--radius-md);background:transparent;cursor:pointer;
  transform:translate(-50%,-50%) translate(var(--fan-x),var(--fan-y)) rotate(var(--fan-tilt));z-index:var(--fan-order);transition:transform .45s cubic-bezier(.2,.8,.3,1);
}
.reward-gift-card[data-denomination=jade] {--gift-deep:var(--v1-gift-jade-deep);--gift-light:var(--v1-gift-jade-light);}
.reward-gift-card[data-denomination=sapphire] {--gift-deep:var(--v1-gift-sapphire-deep);--gift-light:var(--v1-gift-sapphire-light);}
.reward-gift-card[data-denomination=ruby] {--gift-deep:var(--v1-gift-ruby-deep);--gift-light:var(--v1-gift-ruby-light);}
.reward-gift-card[data-denomination=gold] {--gift-deep:var(--v1-gift-gold-deep);--gift-light:var(--v1-gift-gold-light);--gift-on:var(--v1-gift-gold-ink);}
.reward-gift-card[data-denomination=amethyst] {--gift-deep:var(--v1-gift-amethyst-deep);--gift-light:var(--v1-gift-amethyst-light);}
.reward-gift-card[data-selected=true] {transform:translate(-50%,-50%) translate(var(--fan-x),calc(-1 * var(--space-3))) scale(1.06);}
.reward-gift-face {position:absolute;inset:0;display:flex;flex-direction:column;align-items:start;justify-content:space-between;gap:var(--space-1);padding:var(--space-3);border:1px solid color-mix(in srgb,var(--bg-surface) 60%,transparent);border-radius:var(--radius-md);overflow:hidden;isolation:isolate;color:var(--gift-on);background:linear-gradient(135deg,var(--gift-deep),var(--gift-light));box-shadow:0 var(--space-3) var(--space-6) color-mix(in srgb,var(--v1-logo-ink) 45%,transparent);}
.reward-gift-face::before,.reward-gift-face::after {content:'';position:absolute;right:-12%;top:-35%;width:58%;aspect-ratio:1;border-radius:50%;border:var(--space-4) solid color-mix(in srgb,var(--bg-surface) 18%,transparent);z-index:-1;}
.reward-gift-face::after {right:9%;top:auto;bottom:-63%;}
.reward-gift-card[data-selected=true] .reward-gift-face {box-shadow:0 0 var(--space-6) color-mix(in srgb,var(--gift-light) 72%,var(--bg-surface)),0 var(--space-3) var(--space-6) color-mix(in srgb,var(--v1-logo-ink) 45%,transparent);animation:reward-flip .65s ease-out;}
.reward-gift-face strong {font:var(--font-bold) clamp(var(--text-2xl),3vw,var(--text-hero))/1 var(--font-heading);color:var(--gift-on);overflow-wrap:anywhere;}
.reward-gift-face span {display:flex;align-items:center;gap:var(--space-1);font-weight:var(--font-semibold);}
.reward-gift-face .reward-card-price {font:var(--font-medium) var(--text-label)/var(--leading-snug) var(--font-body);color:var(--gift-on);text-align:start;overflow-wrap:anywhere;}
.reward-gift-face .reward-card-brand {font:var(--font-semibold) var(--text-xs)/var(--leading-snug) var(--font-body);}
.reward-gift-placeholder {grid-area:fan;min-height:calc(var(--space-12)*3);display:grid;place-items:center;}
.reward-gift-placeholder span {display:flex;align-items:center;gap:var(--space-3);color:var(--text-on-brand);border:1px dashed var(--reward-gold);padding:var(--space-6);border-radius:var(--radius-md);background:color-mix(in srgb,var(--reward-red) 82%,var(--bg-surface));font-weight:var(--font-bold);}
.reward-plan-options {grid-area:options;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,68px),1fr));gap:var(--space-2);}
.reward-plan-options button {min-height:var(--btn-height-md);border:1px solid color-mix(in srgb,var(--reward-red) 35%,var(--bg-surface));border-radius:var(--radius-pill);background:transparent;color:var(--text-on-brand);font:var(--font-semibold) var(--text-sm)/var(--leading-snug) var(--font-heading);cursor:pointer;overflow-wrap:anywhere;}
.reward-plan-options button[aria-pressed=true] {background:var(--reward-gold);color:var(--reward-ink);border-color:var(--reward-gold);}
.reward-plan-options button:disabled,.reward-gift-card:disabled {cursor:default;opacity:.75;}
.reward-gift-footer {grid-area:footer;display:flex;justify-content:space-between;align-items:center;gap:var(--space-3);flex-wrap:wrap;}
.reward-gift-price {flex:1 1 12rem;}
.reward-gift-price strong {font:var(--font-semibold) var(--text-base)/var(--leading-snug) var(--font-heading);color:var(--reward-gold);}
.reward-gift-price p {margin:var(--space-1) 0 0;color:var(--text-on-brand);}
.reward-gift-retry {display:inline-flex;align-items:center;min-height:var(--btn-height-md);background:transparent;border:0;color:var(--reward-gold);text-decoration:underline;font:inherit;cursor:pointer;}
.reward-sheen {position:absolute;inset-block:-60%;left:-35%;width:16%;background:color-mix(in srgb,var(--bg-surface) 72%,transparent);filter:blur(10px);transform:translateX(0) rotate(20deg);pointer-events:none;animation:reward-glint 6s ease-in-out infinite;animation-play-state:paused;z-index:-1;}
.reward-stage[data-visible=true] .reward-sheen {animation-play-state:running;}
.reward-gift-card:not([data-selected=true]) .reward-sheen {display:none;}
@keyframes reward-glint {0%,40%{transform:translateX(0) rotate(20deg);}75%,100%{transform:translateX(1062.5%) rotate(20deg);}}
@keyframes reward-flip {from{transform:rotateY(-360deg) scale(.85);}}
.reward-stage :is(a,button):focus-visible {outline:3px solid var(--reward-gold);outline-offset:3px;}
.reward-foil :is(a,button):focus-visible {outline-color:var(--reward-ink);}
@media(min-width:1001px) {
  /* Keep a safe strip above the red stage for the raised selected Gift.
     The right-hand heading sits below the fan, so the art never masks it. */
  .reward-stage:has(.reward-fan) {margin-block-start:var(--space-8);}
  .reward-gift {display:grid;grid-template-columns:minmax(0,1fr);grid-template-areas:"fan" "title" "options" "footer";align-content:start;gap:var(--space-2);}
  .reward-fan {min-height:clamp(calc(var(--space-12)*3.25),15vw,calc(var(--space-12)*3.85));margin-block-start:calc(-1 * var(--space-7));}
  .reward-gift-card {width:min(50%,15rem);}
  .reward-gift-card[data-selected=true] {transform:translate(-50%,-50%) translate(var(--fan-x),calc(-1 * var(--space-6))) scale(1.06);}
}
@media(max-width:1000px) { .reward-title {font-size:var(--text-xl);} .reward-stage {padding:var(--space-4);gap:var(--space-5);} .reward-gift-footer {align-items:start;} .reward-stage .reward-voucher-copy {padding:var(--space-3);} }
@media(max-width:767px) {
  .reward-stage {grid-template-columns:minmax(0,1fr);padding:var(--space-4);gap:var(--space-4);}
  .reward-title {font-size:var(--text-xl);}
  .reward-voucher,.reward-gift {gap:var(--space-2);}
  .reward-voucher-heading .reward-title {text-wrap:pretty;}
  .reward-voucher-heading .reward-all {font-size:var(--text-xs);gap:var(--space-1);}
  .reward-voucher-heading .reward-all-label {display:none;}
  .reward-voucher-heading .reward-all-short {display:inline;}
  .reward-foil {grid-template-columns:minmax(0,.82fr) minmax(0,1.65fr);min-height:0;transform:none;margin-inline:var(--space-1);}
  .reward-stage .reward-stub {padding:var(--space-2);}
  .reward-stage .reward-voucher-copy {padding:var(--space-3);gap:var(--space-2);}
  .reward-stage .reward-voucher-copy p {font-size:var(--text-label);}
  .reward-voucher-copy h3 {font-size:var(--text-base);}
  .reward-fan {min-height:clamp(calc(var(--space-12)*2.8),37vw,calc(var(--space-12)*4));margin-block-end:var(--space-2);}
  .reward-gift-card {width:min(54%,15rem);}
  .reward-plan-options {grid-template-columns:repeat(var(--plan-columns),minmax(0,1fr));gap:var(--space-2);}
  .reward-gift-face {padding:var(--space-3);}
  .reward-gift-price {flex:1 1 auto;}
  .reward-gift-footer {gap:var(--space-2);}
  .reward-gift-footer .reward-buy {align-self:start;}
}
@media(max-width:359px){.reward-gift-face .reward-card-price {font-size:var(--text-xs);}.reward-gift-face .reward-card-brand svg {display:none;}.reward-plan-options button {font-size:var(--text-label);}.reward-stage .reward-cta,.reward-stage .reward-save {padding-inline:var(--space-2);}}
@media(hover:hover) and (min-width:768px) and (prefers-reduced-motion:no-preference){.reward-foil {transition:transform .3s ease;}.reward-foil:hover {transform:rotate(0deg) scale(1.01);}}
@media(prefers-reduced-motion:reduce){.reward-sheen {display:none;animation:none;}.reward-gift-card,.reward-gift-face {transition:none;animation:none!important;}}
</style>
