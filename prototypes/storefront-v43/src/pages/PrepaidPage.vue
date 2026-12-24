<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import ContentPageTemplate from '../templates/ContentPageTemplate.vue'
import ValidatedForm from '../templates/ValidatedForm.vue'
import type { FormFieldSpec, FormValues } from '../forms/validation'
import BaseButton from '../components/common/BaseButton.vue'
import StatusMessage from '../components/common/StatusMessage.vue'
import PrepaidRequestRecord from '../components/PrepaidRequestRecord.vue'
import {giftInput as parsePrepaidCode,giftStates} from '../../../../apps/prepaid-commerce'
import { type PrepaidCard, type PrepaidMode, type PrepaidPlan,
 type PrepaidPurchase, type PrepaidSelection, type PrepaidWallet } from '../domain/prepaid'
import { money } from '../domain/format'
import type { PrepaidFocus } from '../domain/notificationTarget'
import { liveSessionEvent, liveWalletEvent } from '../services/liveCommerce'

const props=defineProps<{
  authenticated:boolean
  sessionIdentity:()=>string|null
  focus?:PrepaidFocus|null
  claimPage?:boolean
  initialCode?:string | null
  selection?:PrepaidSelection
  loadPlans:()=>Promise<PrepaidPlan[]>
  loadWallet:()=>Promise<PrepaidWallet>
  manageGift:(id:string,code?:string)=>Promise<unknown>
  buy:(request:PrepaidSelection&{key:string})=>Promise<PrepaidPurchase>
  previewClaim:(code:string)=>Promise<{faceValue:number}>
  claim:(code:string)=>Promise<PrepaidCard>
  makeId:()=>string
  copy:(value:string)=>void|Promise<void>
}>()
const emit=defineEmits<{
  login:[mode:'login'|'register',code:string|null,selection?:PrepaidSelection]
  claimDone:[]
  claimResolved:[]
  openClaim:[]
  openWallet:[]
  openShop:[]
  openOrder:[id:string]
}>()

const owner=props.sessionIdentity()
const authenticated=ref(props.authenticated&&!!owner)
const currentOwner=()=>mounted&&authenticated.value&&props.sessionIdentity()===owner

const recipient=ref(''),confirming=ref(''),managing=ref(false),manageError=ref('')
async function manage(row:PrepaidPurchase){
  if(!currentOwner()||managing.value)return
  manageError.value=''
  if(confirming.value!==row.id){confirming.value=row.id;return}
  managing.value=true
  try{
    await props.manageGift(row.id,row.claimCode); if(!currentOwner())return
    // Cancel is confirmed by the write; preserve its latest status even if the
    // follow-up GET is slow. Rotation clears the old claim link until refreshed.
    const update=(item:PrepaidPurchase):PrepaidPurchase=>item.id===row.id
      ?{...item,...(row.claimCode?{claimCode:undefined}:{status:'CANCELLED'})}:item
    if(latest.value)latest.value=update(latest.value)
    acknowledged.value=acknowledged.value.map(update)
    if(wallet.value)wallet.value={...wallet.value,purchases:wallet.value.purchases.map(update)}
    confirming.value=''
    await loadWallet()
  }catch{manageError.value='Chưa xác nhận được thay đổi. Tải lại để kiểm tra.'}
  finally{managing.value=false}
}
const emptyWallet=():PrepaidWallet=>({cards:[],purchases:[],entries:[]})
const plans=ref<PrepaidPlan[]|null>(null), wallet=ref<PrepaidWallet|null>(null)
const planError=ref(''),walletError=ref(''), status=ref(''), purchaseError=ref(''), claimError=ref('')
const selectedId=ref(props.selection?.planId??''), mode=ref<PrepaidMode>(props.selection?.mode??'self')
const selected=computed(()=>plans.value?.find(row=>row.id===selectedId.value))
const saving=ref(false), claiming=ref(false), code=ref(props.initialCode??'')
const preview=ref<number|null>(null), checking=ref(false), denied=ref(false)
const planHeading=ref<HTMLElement>()
const claimFields:readonly FormFieldSpec[]=[{name:'code',label:'Mã hoặc liên kết nhận quà',required:true,maxLength:2048,autocomplete:'off',
 placeholder:'Dán mã hoặc liên kết người tặng gửi',
 help:'Mã đối soát và mã yêu cầu mua thẻ không dùng để nhận quà.',
 rules:[value=>parsePrepaidCode(value)?undefined:'Vui lòng dán mã hoặc liên kết nhận quà từ người tặng.']}]
const formKey=ref(0)
function verifyForm(values:FormValues){
 if(values.code!==code.value)setCode(values.code)
 void verifyCode()
}
function trackClaimInput(event:Event){
 if(event.target instanceof HTMLInputElement&&event.target.name==='code')setCode(event.target.value)
}
const pendingBuy=ref<{key:string;hash:string}>()
const latest=ref<PrepaidPurchase>()
const acknowledged=ref<PrepaidPurchase[]>([])
const composingNew=ref(false)
const immediateNotice=ref<HTMLElement>()
const focused=ref(false), focusMissing=ref(false)
const walletLoading=ref(false)
let walletQueued=false
let refreshTimer:number|undefined
const signedInBalance=computed(()=>(wallet.value?.cards??[]).reduce((sum,card)=>sum+(card.status==='ACTIVE'?card.balance:0),0))
const currentPurchases=computed(()=>{
 const rows=wallet.value?.purchases??[]
 return [...acknowledged.value.filter(local=>!rows.some(row=>row.id===local.id)),...rows]
})
const latestRequest=computed(()=>currentPurchases.value.find(row=>row.id===latest.value?.id))
const previousRequests=computed(()=>currentPurchases.value.filter(row=>row.id!==latestRequest.value?.id))
const planTitle=ref<HTMLElement>()
async function newRequest(){
 if(saving.value||managing.value)return
 latest.value=undefined;pendingBuy.value=undefined;composingNew.value=true
 selectedId.value='';mode.value='self';recipient.value='';confirming.value='';manageError.value='';purchaseError.value='';status.value=''
 await nextTick()
 planTitle.value?.focus({preventScroll:true})
 planTitle.value?.scrollIntoView({block:'nearest'})
}
const linkedKey=computed(()=>props.focus?.purchaseId?'v43-purchase-'+props.focus.purchaseId:props.focus?.cardId?'v43-card-'+props.focus.cardId:null)
async function focusLinked(){
 if(focused.value||!linkedKey.value||!wallet.value)return
 await nextTick()
 if(!currentOwner()||focused.value)return
 const row=document.getElementById(linkedKey.value??'')
 if(row){focused.value=true;focusMissing.value=false;row.focus({preventScroll:true});row.scrollIntoView({block:'nearest'})}
 else focusMissing.value=true
}
let mounted=true, planSeq=0, walletSeq=0, claimSeq=0
const errorText=(e:unknown,fallback:string)=>e instanceof Error&&e.message?e.message:fallback
const statusCode=(e:unknown)=>(e as {status?:number}|null)?.status
const shortId=(id:string)=>id.slice(-8).toUpperCase()
const date=new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'})
const timestamp=(s:string)=>Number.isFinite(Date.parse(s))?date.format(Date.parse(s)):''
const entryLabel={REVERSAL:"Đảo phát hành",ISSUE:'Nạp mệnh giá',DEBIT:'Dùng số dư',REFUND:'Hoàn số dư'}
async function loadPlans(){
 const seq=++planSeq; planError.value=''
 try{const next=await props.loadPlans();if(mounted&&seq===planSeq)plans.value=next.filter(row=>row.active)}
 catch{if(mounted&&seq===planSeq)planError.value='Chưa tải được các mệnh giá. Vui lòng thử lại.'}
}
// Queue one follow-up when a notice arrives during a wallet GET. Only the
// authenticated wallet snapshot is authoritative, not the inbox event.
async function loadWallet(){
 if(!currentOwner())return
 if(walletLoading.value){walletQueued=true;return}
 const seq=++walletSeq;walletLoading.value=true;walletError.value=''
 try{
  const next=await props.loadWallet()
  if(currentOwner()&&seq===walletSeq){
   wallet.value=next??emptyWallet()
   acknowledged.value=acknowledged.value.filter(local=>!wallet.value?.purchases.some(row=>row.id===local.id))
   // Returning to a pending request remains safe after reload. Never interrupt
   // a deliberate new purchase, uncertain same-key retry or selected form.
   if(!latest.value&&!composingNew.value&&!pendingBuy.value&&!saving.value&&!selectedId.value&&!props.focus?.cardId){
    latest.value=props.focus?.purchaseId
      ?wallet.value.purchases.find(row=>row.id===props.focus?.purchaseId)
      :wallet.value.purchases.find(row=>row.status==='PENDING')
   }
   void focusLinked()
  }
 }catch{if(currentOwner()&&seq===walletSeq)walletError.value='Chưa tải được thẻ của bạn. Vui lòng thử lại.'}
 finally{
  if(currentOwner()&&seq===walletSeq){
   walletLoading.value=false
   if(walletQueued){walletQueued=false;void loadWallet()}
  }
 }
}
function choose(plan:PrepaidPlan){
 selectedId.value=plan.id;purchaseError.value='';status.value=''
 void nextTick(()=>planHeading.value?.focus({preventScroll:true}))
}
async function buy(){
 const item=selected.value
 if(!item||saving.value||latestRequest.value)return
 const intent={planId:item.id,mode:mode.value,...(mode.value==='gift'&&recipient.value?{recipientEmail:recipient.value}:{})}
 if(!currentOwner()){emit('login','login',null,intent);return}
 const hash=JSON.stringify(intent)
 if(pendingBuy.value&&pendingBuy.value.hash!==hash)return
 const key=pendingBuy.value?.key??props.makeId()
 pendingBuy.value={key,hash}
 saving.value=true;purchaseError.value='';status.value=''
 try{
  const result=await props.buy({...intent,key})
  if(!currentOwner())return
  pendingBuy.value=undefined;latest.value=result;composingNew.value=false
  acknowledged.value=[result,...acknowledged.value.filter(row=>row.id!==result.id)]
  status.value=''
  await nextTick()
  immediateNotice.value?.focus({preventScroll:true})
  immediateNotice.value?.scrollIntoView({block:'nearest'})
  await loadWallet()
 }catch(e){
  if(!currentOwner())return
  if([400,401,403,404,409,422].includes(statusCode(e)??0))pendingBuy.value=undefined
  purchaseError.value=pendingBuy.value?'Chưa xác nhận được yêu cầu. Thử lại sẽ kiểm tra đúng yêu cầu cũ, không tạo thêm.':errorText(e,'Chưa tạo được yêu cầu mua thẻ.')
 }finally{saving.value=false}
}
function setCode(value:string){
 code.value=value;claimError.value='';preview.value=null;denied.value=false;claimSeq++;checking.value=false
}
async function verifyCode(){
 const valid=parsePrepaidCode(code.value)
 if(!valid){claimError.value='Vui lòng dán mã hoặc liên kết nhận quà từ người tặng.';document.getElementById('v43-prepaid-claim-code')?.focus();return false}
 const seq=++claimSeq;checking.value=true;claimError.value='';denied.value=false
 try{
  const result=await props.previewClaim(valid)
  if(!mounted||seq!==claimSeq)return false
  preview.value=result.faceValue
  return true
 }catch(e){
  if(mounted&&seq===claimSeq){
   denied.value=[400,404,409].includes(statusCode(e)??0)
   if(denied.value)emit('claimResolved')
   claimError.value=denied.value?'Không tìm thấy thẻ có thể nhận bằng mã này.':errorText(e,'Chưa kiểm tra được mã thẻ.')
  }
  return false
 }finally{if(seq===claimSeq)checking.value=false}
}
async function signIn(kind:'login'|'register'){
 if(checking.value||claiming.value)return
 if(preview.value===null&&!(await verifyCode()))return
 const valid=parsePrepaidCode(code.value)
 if(valid&&mounted)emit('login',kind,valid)
}
async function claim(){
 if(checking.value||claiming.value)return
 if(preview.value===null&&!(await verifyCode()))return
 const valid=parsePrepaidCode(code.value)
 if(!valid||!currentOwner()||claiming.value)return
 claiming.value=true;claimError.value=''
 try{await props.claim(valid);if(currentOwner())emit('claimDone')}
 catch(e){
  if(mounted){
   denied.value=[400,404,409].includes(statusCode(e)??0)
   if(denied.value)emit('claimResolved')
   claimError.value=denied.value?'Thẻ không còn có thể nhận. Kiểm tra Thẻ của tôi nếu bạn vừa nhận thẻ.':errorText(e,'Chưa nhận được thẻ.')
  }
 }finally{claiming.value=false}
}
function updateVisible(){if(document.visibilityState==='visible'&&!props.claimPage)void loadWallet()}
function sessionChanged(){
 if(props.sessionIdentity()===owner)return
 authenticated.value=false
 ++walletSeq;++claimSeq
 wallet.value=null;latest.value=undefined;pendingBuy.value=undefined;acknowledged.value=[]
 walletLoading.value=false;walletQueued=false;status.value='';walletError.value='';purchaseError.value='';claimError.value='';preview.value=null
}
onMounted(()=>{
 window.addEventListener(liveSessionEvent,sessionChanged)
 window.addEventListener('storage',sessionChanged)
 if(props.claimPage){if(parsePrepaidCode(code.value))void verifyCode()}
 else{
  void loadPlans();void loadWallet()
  window.addEventListener(liveWalletEvent,updateVisible)
  window.addEventListener('online',updateVisible)
  document.addEventListener('visibilitychange',updateVisible)
  refreshTimer=window.setInterval(updateVisible,30_000)
 }
})
onBeforeUnmount(()=>{
 mounted=false;claimSeq++;walletSeq++
 window.removeEventListener(liveSessionEvent,sessionChanged)
 window.removeEventListener('storage',sessionChanged)
 window.removeEventListener(liveWalletEvent,updateVisible)
 window.removeEventListener('online',updateVisible)
 document.removeEventListener('visibilitychange',updateVisible)
 window.clearInterval(refreshTimer)
})
watch(()=>props.initialCode, value=>{if(props.claimPage&&value&&value!==code.value){setCode(value);formKey.value++;void verifyCode()}})
</script>

<template>
  <ContentPageTemplate embedded class="v43-prepaid">
    <section v-if="claimPage" class="v43-prepaid-card v43-prepaid-claim" aria-labelledby="v43-claim-title">
      <div class="v43-claim-intro">
      <small class="v43-prepaid-kicker">DOP MART · THẺ TẶNG</small>
      <h2 id="v43-claim-title">Một thẻ gửi tặng bạn</h2>
      <p v-if="preview!==null && !denied" class="v43-prepaid-amount">{{ money(preview) }}</p>
      <p>Chỉ dùng để mua món do DOP Mart bán. Mỗi thẻ chỉ được nhận một lần.</p>
      </div>
      <div class="v43-claim-actions">
      <ValidatedForm id="v43-prepaid-claim" :key="formKey" class="v43-prepaid-flow" :fields="claimFields" :initial-values="{code}"
        @input="trackClaimInput" @valid="verifyForm">
        <StatusMessage v-if="claimError" id="v43-claim-error" tone="error">{{ claimError }}</StatusMessage>
        <BaseButton v-if="preview===null||denied" type="submit" variant="light" :disabled="checking||claiming">{{ checking?'Đang kiểm tra…':'Kiểm tra mã' }}</BaseButton>
      </ValidatedForm>
      <template v-if="preview!==null&&!denied">
        <p v-if="authenticated">Xác nhận để lưu thẻ vào tài khoản đang đăng nhập.</p>
        <BaseButton v-if="authenticated" :disabled="checking||claiming" @click="claim">{{ claiming?'Đang nhận…':'Nhận thẻ vào tài khoản' }}</BaseButton>
        <div v-else class="v43-prepaid-actions">
          <BaseButton :disabled="checking" @click="signIn('register')">Tạo tài khoản để nhận thẻ</BaseButton>
          <BaseButton variant="light" :disabled="checking" @click="signIn('login')">Đã có tài khoản? Đăng nhập</BaseButton>
        </div>
      </template>
      <BaseButton v-if="authenticated&&denied" variant="light" @click="$emit('openShop')">Xem thẻ của tôi</BaseButton>
      </div>
    </section>
    <template v-else>
      <header class="v43-prepaid-head">
        <div><small class="v43-prepaid-kicker">DOP MART · THẺ DÙNG DẦN</small><h2>Thẻ trả trước</h2><p>Mua một lần, dùng dần cho món do DOP Mart bán.</p></div>
        <div class="v43-prepaid-actions">
          <BaseButton v-if="focus&&!authenticated" @click="$emit('login','login',null)">Đăng nhập để xem thẻ</BaseButton>
          <BaseButton variant="light" @click="$emit('openClaim')">Nhập mã nhận thẻ</BaseButton>
          <BaseButton variant="light" @click="$emit('openWallet')">Mã giảm giá đã lưu</BaseButton>
        </div>
      </header>
      <div class="v43-prepaid-workspace">
      <div class="v43-prepaid-column">
      <section v-if="!authenticated||!latestRequest" class="v43-prepaid-card v43-prepaid-primary" aria-labelledby="v43-prepaid-plan-title">
        <h3 id="v43-prepaid-plan-title" ref="planTitle" tabindex="-1">Chọn mệnh giá</h3>
        <StatusMessage v-if="planError" tone="error">{{ planError }}</StatusMessage>
        <BaseButton v-if="planError" variant="light" @click="loadPlans">Tải lại mệnh giá</BaseButton>
        <p v-else-if="!plans" role="status">Đang tải mệnh giá…</p>
        <p v-else-if="!plans.length">Chưa có gói thẻ đang mở bán.</p>
        <div v-if="plans?.length" class="v43-prepaid-grid">
          <button v-for="plan in plans" :key="plan.id" type="button" class="v43-prepaid-plan"
            :aria-pressed="selectedId===plan.id" :disabled="saving||!!pendingBuy" @click="choose(plan)">
            <small>{{ plan.name }}</small>
            <b>{{ money(plan.faceValue) }}</b>
            <span>Giá mua {{ money(plan.price) }}</span>
            <small v-if="plan.faceValue>plan.price" class="v43-prepaid-benefit">Tiết kiệm {{ money(plan.faceValue-plan.price) }}</small>
          </button>
        </div>
        <form v-if="selected" class="v43-prepaid-flow" @submit.prevent="buy">
          <h4 ref="planHeading" tabindex="-1">Thẻ {{ money(selected.faceValue) }} · Giá mua {{ money(selected.price) }}</h4>
          <fieldset :disabled="saving||!!pendingBuy"><legend>Hình thức nhận thẻ</legend>
            <label><input v-model="mode" type="radio" name="v43-prepaid-mode" value="self"> Mua cho mình</label>
            <label><input v-model="mode" type="radio" name="v43-prepaid-mode" value="gift"> Gửi tặng</label>
          </fieldset>
<label v-if="mode==='gift' && authenticated">Email tài khoản nhận (không bắt buộc)
              <input type="email" maxlength="254" class="checkout-input" v-model.trim="recipient" :disabled="saving||!!pendingBuy" />
              <small>Để trống nếu tặng bằng liên kết. Người mua không thể tự nhận. Bạn cần tự gửi mã hoặc liên kết nhận quà.</small>
            </label>
          <p>Chưa thu tiền khi tạo yêu cầu. Thẻ được cấp sau khi DOP Mart xác nhận đã thu tiền.</p>
          <BaseButton type="submit" :disabled="saving">{{ saving?'Đang gửi…':pendingBuy?'Kiểm tra lại yêu cầu':authenticated?'Gửi yêu cầu mua thẻ':'Đăng nhập để tiếp tục' }}</BaseButton>
          <StatusMessage v-if="purchaseError" tone="error">{{ purchaseError }}</StatusMessage>
        </form>
      </section>
      <section v-else-if="authenticated&&latestRequest" ref="immediateNotice" tabindex="-1" class="v43-prepaid-card v43-prepaid-primary v43-prepaid-request-notice" aria-label="Yêu cầu vừa tạo">
        <PrepaidRequestRecord :item="latestRequest" featured :focused="focus?.purchaseId===latestRequest.id"
          :confirming="confirming===latestRequest.id" :managing="managing" :error="manageError"
          @copy="copy" :can-share="currentOwner" @manage="manage" @back="confirming=''" @new-request="newRequest" />
      </section>
      <StatusMessage v-if="status" tone="info">{{ status }}</StatusMessage>
      <StatusMessage v-if="authenticated&&focusMissing&&!walletError" tone="info">Không tìm thấy yêu cầu hoặc thẻ này trong tài khoản của bạn.</StatusMessage>
      <section v-if="authenticated&&previousRequests.length" class="v43-prepaid-card v43-prepaid-purchases" aria-labelledby="v43-prepaid-purchases-title">
        <div class="v43-prepaid-record"><h3 id="v43-prepaid-purchases-title">Yêu cầu mua thẻ</h3><BaseButton variant="light" :disabled="walletLoading" @click="loadWallet">Cập nhật</BaseButton></div>
        <ul class="v43-prepaid-list">
          <li v-for="item in previousRequests" :key="item.id" class="v43-prepaid-purchase">
            <PrepaidRequestRecord :item="item" :focused="focus?.purchaseId===item.id"
              :confirming="confirming===item.id" :managing="managing" :error="manageError"
              @copy="copy" :can-share="currentOwner" @manage="manage" @back="confirming=''" />
          </li>
        </ul>
      </section>
      </div>
      <div v-if="authenticated" class="v43-prepaid-column v43-prepaid-sidebar">
      <section v-if="authenticated" class="v43-prepaid-card v43-prepaid-balance" aria-labelledby="v43-balance-title">
        <small class="v43-prepaid-kicker">THẺ CỦA TÔI</small>
        <h3 id="v43-balance-title">Số dư khả dụng</h3>
        <p v-if="wallet" class="v43-prepaid-amount">{{ money(signedInBalance) }}</p>
        <StatusMessage v-if="walletError" tone="error">{{ walletError }}</StatusMessage>
        <BaseButton v-if="walletError" variant="light" :disabled="walletLoading" @click="loadWallet">Tải lại thẻ</BaseButton>
        <p v-else-if="!wallet" role="status">Đang tải thẻ…</p>
        <p v-else-if="!wallet.cards.length">Bạn chưa có thẻ đã kích hoạt.</p>
        <ul v-if="wallet?.cards.length" class="v43-prepaid-list">
          <li v-for="card in wallet.cards" :id="'v43-card-'+card.id" :key="card.id" tabindex="-1" :data-focused="focus?.cardId===card.id || undefined" class="v43-prepaid-record">
            <div><strong>{{ card.name }}</strong><small>Thẻ •{{ shortId(card.id) }} · {{ giftStates[card.status]||(card.status==='USED'?'Đã dùng hết':'Đang dùng') }}</small></div>
            <strong>{{ money(card.balance) }}</strong>
          </li>
        </ul>
      </section>
      <section v-if="wallet?.entries.length" class="v43-prepaid-card v43-prepaid-history" aria-labelledby="v43-prepaid-history-title">
        <h3 id="v43-prepaid-history-title">Lịch sử số dư gần đây</h3>
        <ul class="v43-prepaid-list">
          <li v-for="entry in wallet.entries" :key="entry.id" class="v43-prepaid-ledger-row">
            <div class="v43-prepaid-entry-label">
              <strong>{{ entryLabel[entry.kind] }}</strong>
              <a v-if="entry.orderId" class="v43-prepaid-order-link" :href="'#don-hang/'+encodeURIComponent(entry.orderId)"
                :aria-label="'Xem đơn #'+shortId(entry.orderId)" @click.prevent="$emit('openOrder',entry.orderId)">#{{ shortId(entry.orderId) }}</a>
            </div>
            <strong class="v43-prepaid-entry-amount">{{ entry.amount<0?'−':'+' }}{{ money(Math.abs(entry.amount)) }}</strong>
            <small class="v43-prepaid-entry-date">{{ timestamp(entry.createdAt) }} · •{{ shortId(entry.cardId) }}</small>
            <small v-if="typeof entry.balanceAfter==='number'" class="v43-prepaid-entry-balance">Còn {{ money(entry.balanceAfter) }}</small>
          </li>
        </ul>
      </section>
      </div>
      </div>
    </template>
  </ContentPageTemplate>
</template>

<style scoped>
#drawer .v43-prepaid{display:grid;gap:clamp(12px,2vw,24px);width:100%;margin-inline:auto;padding:0;min-width:0;align-items:start}
.v43-prepaid *{min-width:0}
.v43-prepaid :is(h2,h3,h4,p,small){margin:0}
.v43-prepaid h2{font-size:clamp(1.45rem,4vw,2rem);line-height:1.14;letter-spacing:-.035em}
.v43-prepaid h3{font-size:1rem;line-height:1.25}
.v43-prepaid :is(p,small){color:var(--secondary);overflow-wrap:anywhere}
.v43-prepaid-head{display:flex;justify-content:space-between;align-items:end;gap:var(--space-3);flex-wrap:wrap}
.v43-prepaid-head>div:first-child{display:grid;gap:var(--space-1)}
.v43-prepaid-kicker{font-size:.7rem;letter-spacing:.11em;font-weight:780}
.v43-prepaid-card{display:grid;gap:var(--space-3);padding:clamp(12px,3vw,22px);border:1px solid var(--divider);border-radius:18px;background:var(--control-fill)}
.v43-prepaid-balance,.v43-prepaid-claim{background:linear-gradient(130deg,var(--reference-banner-ink),transparent),var(--control-fill)}
.v43-prepaid .v43-prepaid-amount{color:var(--on-brand);font-size:var(--price);line-height:1.15;font-weight:830;font-variant-numeric:tabular-nums}
.v43-prepaid-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr));gap:var(--space-2)}
.v43-prepaid-plan{display:grid;justify-items:start;gap:var(--space-1);padding:var(--space-3);border:1px solid var(--divider);border-radius:13px;background:var(--control-fill);text-align:left;color:var(--on-brand);font:inherit;cursor:pointer}
.v43-prepaid-plan[aria-pressed=true]{border-color:var(--offer-gold);box-shadow:inset 0 0 0 1px var(--offer-gold)}
.v43-prepaid-plan:disabled{cursor:default;opacity:.78}
.v43-prepaid-plan b{font-size:1.45rem;font-variant-numeric:tabular-nums}
.v43-prepaid .v43-prepaid-benefit{color:var(--offer-gold);font-size:var(--label)}
.v43-prepaid-flow{display:grid;gap:var(--space-2)}
.v43-prepaid-flow :is(input:not([type=radio]),fieldset){width:100%;border:1px solid var(--divider);background:var(--control-fill);border-radius:10px;color:var(--on-brand);padding:var(--space-2);font:inherit;margin:0}
.v43-prepaid-flow input:not([type=radio]){min-height:var(--hit)}

.v43-prepaid-flow fieldset{display:flex;flex-wrap:wrap;gap:var(--space-2) var(--space-4)}
.v43-prepaid-flow legend{padding-inline:var(--space-1)}
.v43-prepaid-flow fieldset label{display:flex;align-items:center;gap:var(--space-1);min-height:var(--hit)}
.v43-prepaid-flow input[type=radio]{accent-color:var(--offer-gold)}
.v43-prepaid-actions{display:flex;align-items:center;flex-wrap:wrap;gap:var(--space-2)}
.v43-prepaid .btn{inline-size:fit-content;justify-self:start;min-height:var(--hit);max-width:100%;white-space:normal}
.v43-claim-intro,.v43-claim-actions,.v43-prepaid-column,.v43-prepaid-workspace{display:grid;gap:clamp(12px,1.6vw,24px);align-content:start;align-items:start;min-width:0}
.v43-claim-intro p:last-child{max-width:50ch}
.v43-prepaid-flow label:has(input[type=email]){display:grid;gap:var(--space-1)}
@media(min-width:900px){
 .v43-prepaid-workspace:has(.v43-prepaid-sidebar){grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)}
 .v43-prepaid-claim{grid-template-columns:minmax(0,1fr) minmax(0,1.35fr);gap:clamp(24px,4vw,64px)}
 .v43-claim-intro{padding-inline-end:clamp(12px,2vw,28px)}
 .v43-claim-actions{border-inline-start:1px solid var(--divider);padding-inline-start:clamp(18px,3vw,40px)}
}

.v43-prepaid-list{list-style:none;padding:0;margin:0}
.v43-prepaid-record{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:var(--space-2) var(--space-3);padding:var(--space-2) 0}
li.v43-prepaid-record{border-top:1px solid var(--divider)}
.v43-prepaid-record>div:first-child{display:grid;gap:var(--space-1);overflow-wrap:anywhere}
.v43-prepaid-record[data-focused]{outline:2px solid var(--offer-gold);outline-offset:4px;border-radius:8px}
.v43-prepaid-request-notice{border-color:var(--offer-gold)}
.v43-prepaid-purchase{border-top:1px solid var(--divider);padding-block:var(--space-3)}
.v43-prepaid-ledger-row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:baseline;column-gap:var(--space-2);row-gap:var(--space-1);border-top:1px solid var(--divider);padding-block:var(--space-2)}
.v43-prepaid-entry-label{display:flex;align-items:baseline;gap:var(--space-1);flex-wrap:wrap}
.v43-prepaid-order-link{display:inline-flex;align-items:center;min-block-size:var(--hit);color:var(--on-brand);text-decoration:underline;text-underline-offset:3px;font-size:var(--label);font-weight:700}
.v43-prepaid-entry-amount,.v43-prepaid-entry-balance{text-align:end;white-space:nowrap;font-variant-numeric:tabular-nums}
.v43-prepaid-entry-date{font-variant-numeric:tabular-nums}
.v43-prepaid :focus-visible{outline:2px solid var(--offer-gold);outline-offset:2px}
</style>
