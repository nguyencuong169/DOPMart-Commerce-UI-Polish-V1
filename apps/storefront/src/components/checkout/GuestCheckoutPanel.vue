<script setup lang="ts">
import DopCheckoutDisclosure from "../common/DopCheckoutDisclosure.vue";
import DopCheckoutCard from "../common/DopCheckoutCard";
import DopAsyncButton from "../common/DopAsyncButton.vue";
import DopFormField from "../common/DopFormField.vue";
import PurchaseSteps from "../common/PurchaseSteps.vue";
import { copyText } from "../../../../clipboard-copy";
import { nextTick, computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { ArrowLeft, ArrowRight, Banknote, Check, ChevronRight, Clock, MapPin, ShoppingBag, Truck, X } from '@lucide/vue';
import { preventCheckoutRadioSubmit } from "../../utils/checkoutValidation";
import { formatMoney } from '../../utils/formatMoney';
import CatalogProductArtwork from '../common/CatalogProductArtwork.vue';
import type { CartItem } from '../../types';
import { CUSTOMER_ACCESS_TOKEN_KEY } from '../../utils/customerSession';
import { withGuestBasketLock, readGuestClaim, readGuestCart, guestCartFingerprint } from '../../utils/guestCart';
import { guestRequest, newGuestKey, pendingGuestKey, guestReceiptKey, plainGuestLines, readGuestAttempt, readGuestReceipt, isGuestQuote, isGuestReceipt, consumeGuestPurchase, restoreGuestPurchase, guestConsumptionKey, saveGuestHandoff, readSharedGuestCheckout, saveSharedGuestCheckout, finishSharedGuestCheckout, sharedGuestTabKey,
  type GuestDisplayLine, type GuestAttempt, type GuestQuote, type GuestReceipt, type GuestHandoff } from '../../utils/guestCheckout';
import { useCheckoutConnectivity } from "../../composables/useCheckoutConnectivity";
const v1Artwork = __STOREFRONT_DESIGN__ === 'v1';
const props=defineProps<{rows:GuestDisplayLine[];apiBase:string;ready:boolean;v1Rail?:boolean;syncCart?:()=>boolean;signedIn?:boolean;handoff?:GuestHandoff|null;remainingCount?:number;transferring?:boolean;transferError?:string;foreignPending?:boolean;canAbandon?:boolean;claimLogin?:boolean;pendingClaim?:boolean}>();
const online = useCheckoutConnectivity(Boolean(props.v1Rail));
const emit=defineEmits<{login:[];back:[];browse:[];purchased:[remaining:CartItem[]];restored:[rows:CartItem[]];reviewed:[message:string];transfer:[];reconcile:[abandon:boolean]}>();
const attempt=ref<GuestAttempt|null>(readGuestAttempt(sessionStorage));
const key=ref(attempt.value?.key??newGuestKey());
const method=ref<'pickup'|'delivery'>('pickup');
const name=ref(''), phone=ref(''), floor=ref<'14'|'20'|''>(''), note=ref('');
const quote=ref<GuestQuote|null>(null), receipt=ref<GuestReceipt|null>(attempt.value||props.foreignPending?null:readGuestReceipt(sessionStorage));
const quoteBusy=ref(false), sending=ref(false), error=ref(''), quoteError=ref('');
// The rail is a stable workspace; an unverified price is never payable.
const quoteLabel=computed(()=>quote.value?'Tổng thanh toán':quoteBusy.value?'Đang kiểm tra':'Chưa xác nhận');
const statusBusy=ref(false),statusError=ref('');
const checkingStatus=ref(false),retryingQuote=ref(false);
const handoffIntent=ref<'transfer'|'reconcile'|'abandon'|null>(null);
watch(()=>props.transferring,busy=>{if(!busy)handoffIntent.value=null;});
function handoffAction(kind:'transfer'|'reconcile'|'abandon'){
  if(!online.value||props.transferring)return;
  handoffIntent.value=kind;
  if(kind==='transfer')emit('transfer');
  else emit('reconcile',kind==='abandon');
}
const handoffPending=(kind:typeof handoffIntent.value)=>!!props.transferring&&handoffIntent.value===kind;
const contentsStyle = { display: 'contents' };
const reserveCopyLabels = ['Đang sao chép…', 'Đã sao chép', 'Sao chép'];
const reserveStatusLabels = ['Đang kiểm tra…', 'Kiểm tra trạng thái'];
const reserveTransferLabels = ['Đang chuyển…', 'Chuyển món còn lại vào giỏ'];
const reserveRecheckOrderLabels = ['Đang kiểm tra…', 'Kiểm tra lại đơn'];
const reserveReconcileLabels = ['Đang kiểm tra…', 'Đối soát đơn khách'];
const reserveAbandonLabels = ['Đang xác nhận kết quả…', 'Hủy lần đặt chưa ghi nhận và giữ giỏ'];
const reserveQuoteRetryLabels = ['Đang kiểm tra…', 'Kiểm tra lại'];
const reserveSubmitLabels = ['Đang đặt hàng…', 'Xác nhận đặt hàng'];
const rows= computed(()=>props.rows);
const itemCount = computed(() => rows.value.reduce((sum,row) => sum+row.quantity,0));
const methodPanelOpen=ref(true), deliveryPanelOpen=ref(true), paymentPanelOpen=ref(false), productsPanelOpen=ref(true);
watch(method,()=>{deliveryPanelOpen.value=true;});
const summaryHeading = ref<HTMLElement|null>(null);
async function reviewOrderSummary() {
  productsPanelOpen.value=true;
  await nextTick();
  const mobile=props.v1Rail&&window.matchMedia('(max-width:767px)').matches;
  const target=mobile?document.getElementById('guest-products-panel-toggle'):summaryHeading.value;
  target?.focus({preventScroll:true});
  target?.scrollIntoView({block:'start',behavior:'instant'});
}
const quoteItemsByKey=computed(()=>{
  const map=new Map<string,NonNullable<GuestQuote['items']>[number]>();
  for(const item of quote.value?.items??[])map.set(`${item.productId}:${item.unitId}`,item);
  return map;
});
const displayRows=computed(()=>rows.value.map(row=>{
  const lineKey=`${row.productId}:${row.unitId}`;
  const verified=quoteItemsByKey.value.get(lineKey);
  const merged=verified?{...row,...verified}:row;
  return {
    ...merged,
    lineKey,
    artwork:{ id:merged.productId,name:merged.name,unit:merged.unitName||'',imagePath:merged.imagePath }
  };
}));
const partner=computed(()=>rows.value.some(r=>r.partner));
const lines=computed(()=>plainGuestLines(rows.value));
const fingerprint=computed(()=>JSON.stringify(lines.value));
const phoneTouched=ref(false),nameTouched=ref(false),floorTouched=ref(false);
function focusGuestPhone(event:KeyboardEvent){
  if(event.isComposing)return;
  event.preventDefault();
  document.getElementById('guest-phone')?.focus();
}
function focusGuestFloor(event:KeyboardEvent){
  if(event.isComposing)return;
  event.preventDefault();
  document.getElementById('guest-floor-'+(floor.value||'14'))?.focus();
}
const phoneValid=computed(()=>!phone.value.trim()||(/^[+0-9(). -]+$/.test(phone.value)&&phone.value.replace(/\D/g,'').length>=8&&phone.value.replace(/\D/g,'').length<=15));
const showPhoneError=computed(()=>phoneTouched.value&&!phoneValid.value);
function validateGuestDelivery() {
  if(method.value!=='delivery')return;
  nameTouched.value=true;phoneTouched.value=true;floorTouched.value=true;
  const field=!name.value.trim()?'guest-name':!phoneValid.value?'guest-phone':!floor.value?'guest-floor-14':null;
  if(field){deliveryPanelOpen.value=true;void nextTick(()=>document.getElementById(field)?.focus());}
}
function touchFloor(event:FocusEvent){
  if(event.relatedTarget instanceof Node&&(event.currentTarget as HTMLElement).contains(event.relatedTarget))return;
  floorTouched.value=true;
}
watch(phoneValid,ok=>{if(ok)phoneTouched.value=false;});
const valid=computed(()=>method.value==='pickup'||Boolean(name.value.trim()&&floor.value&&phoneValid.value));
const missingDeliveryFields=computed(()=>{
  if(method.value!=='delivery')return [] as string[];
  const list:string[]=[];
  if(!name.value.trim())list.push('Tên người nhận');
  if(!floor.value)list.push('Vị trí nhận hàng (Tầng 14/20)');
  if(!phoneValid.value)list.push('Số điện thoại hợp lệ');
  return list;
});
let sequence=0, alive=true, quoteKey='';
async function refresh(manual=false){
  const available=online.value&&props.ready&&lines.value.length&&!partner.value&&!attempt.value&&!receipt.value&&!props.signedIn&&!props.handoff;
  // Coalesce focus/online and explicit retry while the same guest basket is
  // already being quoted; a changed basket still invalidates the response.
  const requestKey=JSON.stringify([fingerprint.value,key.value]);
  if(props.v1Rail&&available&&quoteBusy.value&&quoteKey===requestKey)return;
  const n=++sequence;
  quote.value=null;quoteError.value='';quoteBusy.value=false;
  retryingQuote.value=false;
  if(!available)return;
  quoteKey=requestKey;
  retryingQuote.value=manual;
  quoteBusy.value=true;
  try{
    const expected=lines.value;
    const result=await guestRequest<unknown>(props.apiBase,'quote',{key:key.value,lines:expected});
    if(!isGuestQuote(result,expected))throw new Error('Chưa nhận được báo giá đầy đủ. Vui lòng kiểm tra lại.');
    if(alive&&n===sequence)quote.value=result;
  }catch(e){
    if(alive&&n===sequence)quoteError.value=e instanceof Error?e.message:'Không tải được tổng tiền.';
  }finally{if(alive&&n===sequence){quoteBusy.value=false;retryingQuote.value=false;quoteKey='';}}
}
watch([fingerprint,()=>props.ready,partner],()=>void refresh(),{immediate:true});
let statusTimer:ReturnType<typeof setInterval>|undefined;
async function refreshStatus(manual=false){
  const current=receipt.value;
  if(!online.value||statusBusy.value||!current?.statusKey||!/^[0-9a-f]{64}$/.test(current.statusKey)||!alive||document.hidden||['cancelled','completed'].includes(current.status))return;
  statusBusy.value=true;checkingStatus.value=manual;statusError.value='';
  try{
    const result=await guestRequest<unknown>(props.apiBase,'status',{key:current.statusKey});
    if(!alive||receipt.value?.id!==current.id)return;
    if(!isGuestReceipt(result)||result.id!==current.id||result.method!==current.method||result.total!==current.total)throw new Error('Invalid status');
    const next={...result,statusKey:current.statusKey};
    receipt.value=next;
    sessionStorage.setItem(guestReceiptKey,JSON.stringify(next));
  }catch{if(alive&&receipt.value?.id===current.id)statusError.value='Chưa kiểm tra được trạng thái mới nhất.';}
  finally{statusBusy.value=false;checkingStatus.value=false;}
}
watch(online, connected => {
  if (!connected) { sequence++; quote.value=null; quoteBusy.value=false; retryingQuote.value=false; quoteKey=""; }
}, {flush:"sync"});
function resumeGuestCheckout(){
  if(document.hidden||!online.value)return;
  if(receipt.value)void refreshStatus();
  else if(props.v1Rail&&!attempt.value&&!sending.value)void refresh();
}
onMounted(()=>{
  document.addEventListener('visibilitychange',resumeGuestCheckout);
  window.addEventListener('online',resumeGuestCheckout);
  if(props.v1Rail)window.addEventListener('focus',resumeGuestCheckout);
  statusTimer=setInterval(()=>void refreshStatus(),60_000);
  if(receipt.value)void refreshStatus();
});
onBeforeUnmount(()=>{
  alive=false;sequence++;clearInterval(statusTimer);
  document.removeEventListener('visibilitychange',resumeGuestCheckout);
  window.removeEventListener('online',resumeGuestCheckout);
  window.removeEventListener('focus',resumeGuestCheckout);
});
async function reviewAgain(sent:GuestAttempt,nextKey:string,message:string){
  if(sent.delivery.method==='delivery'){
    method.value='delivery';name.value=sent.delivery.name;phone.value=sent.delivery.phone;floor.value=sent.delivery.floor;note.value=sent.delivery.note;
  }
  const sharedId=props.v1Rail?sessionStorage.getItem(sharedGuestTabKey):null;
  const restored=sharedId?await withGuestBasketLock(()=>finishSharedGuestCheckout(localStorage,sharedId,false)):restoreGuestPurchase(sessionStorage,localStorage,sent);
  emit('restored',restored);
  if(props.signedIn)saveGuestHandoff(sessionStorage,{kind:'review',message});
  sessionStorage.removeItem(pendingGuestKey);
  sessionStorage.removeItem(sharedGuestTabKey);
  sessionStorage.removeItem(guestConsumptionKey);
  attempt.value=null;
  key.value=nextKey;
  error.value=message;
  if(props.signedIn){emit('reviewed',message);return;}
  await refresh();
}
async function submit(){
  if(!online.value||sending.value||receipt.value||props.foreignPending)return;
  if(!attempt.value){
    if(!props.v1Rail&&(readSharedGuestCheckout(localStorage)||readGuestClaim(localStorage))){
      error.value='Giỏ khách đang chờ đối soát ở V1. Kiểm tra trước khi đặt đơn mới.';return;
    }
    if(props.v1Rail&&!valid.value){validateGuestDelivery();return;}
    if(props.signedIn||props.handoff||!quote.value||!valid.value||partner.value||quoteBusy.value)return;
    if(props.syncCart?.()){
      error.value='Giỏ hàng đã thay đổi. Kiểm tra lại các món trước khi đặt hàng.';
      return;
    }
    attempt.value={
      key:key.value,lines:lines.value.map(r=>({...r})),
      delivery:method.value==='pickup'?{method:'pickup'}:{method:'delivery',name:name.value.trim(),phone:phone.value.trim(),floor:floor.value as '14'|'20',note:note.value.trim()},
      reviewToken:quote.value.reviewToken,expectedTotal:quote.value.total,
    };
    // Persist exact request privately. The shared marker contains only the
    // server's outcome-only proof and lines, never delivery or the secret key.
    const captured=attempt.value, verified=quote.value;
    sending.value=true;
    try{
      if(props.v1Rail){
        const before=guestCartFingerprint(readGuestCart(localStorage));
        await withGuestBasketLock(()=>{
          if(readSharedGuestCheckout(localStorage)||readGuestClaim(localStorage)||props.signedIn||localStorage.getItem(CUSTOMER_ACCESS_TOKEN_KEY)||
              guestCartFingerprint(readGuestCart(localStorage))!==before||props.syncCart?.())
            throw Error('Giỏ khách đang thay đổi hoặc có đơn chờ xác nhận. Kiểm tra lại.');
          const id=verified.recoveryId??newGuestKey();
          sessionStorage.setItem(pendingGuestKey,JSON.stringify(captured));
          sessionStorage.setItem(sharedGuestTabKey,id);
          saveSharedGuestCheckout(localStorage,{id,proof:verified.recoveryProof,lines:captured.lines});
        });
      }else sessionStorage.setItem(pendingGuestKey,JSON.stringify(captured));
    }catch(e){
      sessionStorage.removeItem(pendingGuestKey);sessionStorage.removeItem(sharedGuestTabKey);
      attempt.value=null;sending.value=false;error.value=e instanceof Error?e.message:'Trình duyệt không lưu được phiên đặt hàng.';return;
    }
  }
  const sent=attempt.value;
  sending.value=true;error.value='';
  try{
    const order=await guestRequest<unknown>(props.apiBase,'checkout',sent);
    if(!alive)return; // A departed screen leaves the exact pending attempt recoverable.
    // Never consume the basket or release the retry capability on an incomplete response.
    if(!isGuestReceipt(order)||order.method!==sent.delivery.method||order.total!==sent.expectedTotal)throw new Error('Invalid receipt');
    // A replay can find an order cancelled by staff after the first response was lost.
    // Its key is permanently spent. Keep the basket and require explicit confirmation again.
    if(order.status==='cancelled'){
      await reviewAgain(sent,newGuestKey(),`Đơn ${order.id} đã bị hủy. Kiểm tra lại giỏ hàng trước khi đặt đơn mới.`);
      return;
    }
    // Record and verify consumption before releasing the pending capability.
    // If storage fails, re-entering uses the same key and the saved consumption
    // marker; no login or transfer may use the still-unresolved guest basket.
    const sharedId=props.v1Rail?sessionStorage.getItem(sharedGuestTabKey):null;
    const remaining=sharedId?await withGuestBasketLock(()=>finishSharedGuestCheckout(localStorage,sharedId,true)):consumeGuestPurchase(sessionStorage,localStorage,sent);
    const stored={...order,statusKey:sent.key};
    sessionStorage.setItem(guestReceiptKey,JSON.stringify(stored));
    if(props.signedIn)saveGuestHandoff(sessionStorage,{kind:'receipt'});
    sessionStorage.removeItem(pendingGuestKey);
    sessionStorage.removeItem(sharedGuestTabKey);
    sessionStorage.removeItem(guestConsumptionKey);
    attempt.value=null;receipt.value=stored;
    void refreshStatus();
    emit('purchased',remaining);
  }catch(e){
    if(!alive)return;
    const status=(e as {status?:number})?.status;
    if(status===400||status===409||(status===429&&(e as {code?:string}).code==='GUEST_PENDING_LIMIT')){
      // Known rejection: retain key and contact values; require a fresh server quote.
      try{
        let nextKey=(e as {code?:string}).code==='GUEST_RECONCILED'?newGuestKey():sent.key;
        const sharedId=props.v1Rail?sessionStorage.getItem(sharedGuestTabKey):null;
        const fence=sharedId?readSharedGuestCheckout(localStorage):null;
        if(fence?.id===sharedId&&fence?.proof&&nextKey===sent.key){
          // A business rejection can race another replay of the same key.
          // Fence it before clearing the shared marker or letting the user place again.
          const result=await guestRequest<{outcome:string}>(props.apiBase,'reconcile',{recoveryId:fence.id,recoveryProof:fence.proof,abandon:true});
          if(result.outcome!=='retained'){
            error.value='Chưa xác nhận được kết quả. Nhấn kiểm tra lại để nhận đúng đơn nếu đã ghi nhận.';
            return;
          }
          nextKey=newGuestKey();
        }
        await reviewAgain(sent,nextKey,(e instanceof Error?e.message:'Đơn chưa được tạo.')+' Vui lòng kiểm tra lại.');
      }catch{error.value='Chưa lưu được trạng thái đơn. Hãy kiểm tra lại, không chuyển giỏ khi chưa xác nhận.';}
    }else error.value='Chưa xác nhận được kết quả. Nhấn kiểm tra lại để tiếp tục đúng đơn này, không đặt trùng.';
  }finally{sending.value=false;}
}
const copied=ref(false);
const copyFailed=ref(false),copying=ref(false);
const receiptCode=ref<HTMLElement|null>(null);
watch(()=>receipt.value?.id,()=>{copied.value=false;copyFailed.value=false;});
async function copyCode(event:MouseEvent){
  if(!receipt.value||copying.value)return;
  copyFailed.value=false;
  if(!props.v1Rail){
    try{await navigator.clipboard.writeText(receipt.value.id);copied.value=true;}
    catch{copied.value=false;copyFailed.value=true;}
    return;
  }
  const id=receipt.value.id;
  copying.value=true;
  const success=await copyText(id,event.currentTarget as HTMLElement);
  copying.value=false;
  if(!alive||receipt.value?.id!==id)return;
  copied.value=success;copyFailed.value=!success;
  if(!success&&receiptCode.value){
    const selection=window.getSelection();
    const range=document.createRange();range.selectNodeContents(receiptCode.value);
    selection?.removeAllRanges();selection?.addRange(range);
  }
}
function leaveReceipt(destination:'back'|'browse'){
  if(!props.signedIn||!props.handoff||(!props.remainingCount&&!props.pendingClaim))sessionStorage.removeItem(guestReceiptKey);
  receipt.value=null;
  if(destination==='back')emit('back');else emit('browse');
}

</script>
<template>
  <PurchaseSteps v-if="v1Rail" class="guest-checkout-steps" :current="receipt && !foreignPending && receipt.status !== 'cancelled' ? 'review' : 'checkout'" />
  <section v-if="receipt && !foreignPending" class="guest-checkout-success" :data-state="v1Rail?receipt.status:undefined" aria-live="polite">
    <span class="guest-success-mark" aria-hidden="true">
      <X v-if="receipt.status==='cancelled'" :size="24" aria-hidden="true" />
      <Check v-else :size="24" aria-hidden="true" />
    </span>
    <p v-if="!v1Rail" class="guest-kicker">{{receipt.status==='cancelled'?'ĐƠN ĐÃ HỦY':'ĐẶT HÀNG THÀNH CÔNG'}}</p>
    <h1>{{receipt.status==='cancelled'?'Đơn đã bị hủy':'Đã nhận đơn của bạn!'}}</h1>
    <p v-if="receipt.status==='cancelled'">Đơn không còn hiệu lực và không cần thanh toán. Bạn có thể chọn lại sản phẩm để đặt đơn mới.</p>
    <p v-else>{{ receipt.method==='pickup' ? 'Lưu mã đơn và đưa cho DOP Mart khi đến lấy hàng.' : 'DOP Mart sẽ chuẩn bị đơn và giao đến vị trí bạn đã chọn.' }}</p>
    <div class="guest-receipt-code"><small>Mã đơn hàng</small><strong ref="receiptCode">{{receipt.id}}</strong><DopAsyncButton v-if="v1Rail" class="guest-secondary guest-copy-button" variant="outline" icon="copy" icon-only allow-repeat-success :disabled="copying"
        :title="copying?'Đang sao chép…':copied?'Đã sao chép':'Sao chép'"
        :label="copying?'Đang sao chép…':copied?'Đã sao chép':'Sao chép'" :reserve-labels="reserveCopyLabels"
        :phase="copying?'pending':copied?'success':'idle'" @click="copyCode"/>
      <button v-else type="button" class="guest-secondary" @click="copyCode">{{ copied?'Đã sao chép':'Sao chép' }}</button>
      <p v-if="v1Rail && copyFailed" class="guest-error" role="alert">Không sao chép được. Hãy chọn mã đơn để sao chép thủ công.</p>
    </div>
    <p v-if="v1Rail && receipt.status!=='cancelled'" class="guest-receipt-total"><span>{{ receipt.status==='completed' ? 'Giá trị đơn hàng:' : 'Tổng thanh toán khi nhận:' }}</span> <strong>{{formatMoney(receipt.total)}}</strong></p>
    <template v-if="v1Rail">
      <p v-if="receipt.status==='pending'" class="guest-receipt-status" data-status="pending">
        <span class="guest-receipt-state"><Clock :size="16" aria-hidden="true" />{{receipt.statusKey?'Đang chờ DOP xác nhận':'Đơn chờ xác nhận lúc đặt; liên hệ DOP để kiểm tra trạng thái mới nhất'}}</span>
        <small v-if="receipt.expiresAt" class="guest-receipt-expiry">Có thể tự hủy nếu chưa xác nhận trước {{new Date(receipt.expiresAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}}.</small>
      </p>
      <p v-else-if="receipt.status==='confirmed'" class="guest-receipt-status" data-status="confirmed"><span class="guest-receipt-state"><Check :size="16" aria-hidden="true" />DOP đã xác nhận đơn.</span></p>
      <p v-else-if="receipt.status==='shipping'" class="guest-receipt-status" data-status="shipping"><span class="guest-receipt-state"><Truck :size="16" aria-hidden="true" />DOP đang giao hàng.</span></p>
      <p v-else-if="receipt.status==='completed'" class="guest-receipt-status" data-status="completed"><span class="guest-receipt-state"><Check :size="16" aria-hidden="true" />Đơn đã hoàn thành.</span></p>
    </template>
    <template v-else>
    <p v-if="receipt.status==='pending'" :class="{'guest-receipt-status':v1Rail}" data-status="pending">{{receipt.statusKey?'Đang chờ DOP xác nhận':'Đơn chờ xác nhận lúc đặt; liên hệ DOP để kiểm tra trạng thái mới nhất'}}<span v-if="receipt.expiresAt"> · Có thể tự hủy nếu chưa xác nhận trước {{new Date(receipt.expiresAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}}</span>.</p>
    <p v-if="receipt.status==='confirmed'" :class="{'guest-receipt-status':v1Rail}" data-status="confirmed">DOP đã xác nhận đơn.</p>
    <p v-if="receipt.status==='shipping'" :class="{'guest-receipt-status':v1Rail}" data-status="shipping">DOP đang giao hàng.</p>
    <p v-if="receipt.status==='completed'" :class="{'guest-receipt-status':v1Rail}" data-status="completed">Đơn đã hoàn thành.</p>
    </template>
    <p v-if="v1Rail&&!online" role="status">Mất kết nối mạng. Bạn có thể kiểm tra lại khi có mạng.</p>
    <p v-if="statusError" role="status">{{statusError}}</p>
    <template v-if="receipt.statusKey&&!['cancelled','completed'].includes(receipt.status)">
      <DopAsyncButton v-if="v1Rail" class="guest-secondary guest-status-action" variant="ghost" icon="refresh" icon-position="start" :reserve-labels="reserveStatusLabels" :phase="checkingStatus?'checking':'idle'"
        :disabled="!online||statusBusy" :label="checkingStatus?'Đang kiểm tra…':'Kiểm tra trạng thái'" @click="refreshStatus(true)"/>
      <button v-else type="button" class="guest-secondary" :disabled="statusBusy" @click="refreshStatus(true)">{{statusBusy?'Đang kiểm tra…':'Kiểm tra trạng thái'}}</button>
    </template>
    <p v-if="!v1Rail && receipt.status!=='cancelled'">Tổng thanh toán khi nhận: <b>{{formatMoney(receipt.total)}}</b></p>
    <template v-if="signedIn && handoff">
      <p v-if="remainingCount">Món đã đặt đã được bỏ khỏi giỏ khách. Chỉ chuyển các món còn lại khi bạn chọn.</p>
      <p v-if="transferError" role="alert" class="guest-error">{{transferError}}</p>
      <template v-if="remainingCount || pendingClaim">
        <DopAsyncButton v-if="v1Rail" class="guest-primary" :reserve-labels="reserveTransferLabels" :phase="handoffPending('transfer')?'pending':'idle'" :disabled="!online||transferring"
          :label="handoffPending('transfer')?'Đang chuyển…':'Chuyển món còn lại vào giỏ'" @click="handoffAction('transfer')"/>
        <button v-else type="button" class="guest-primary" :disabled="transferring" @click="emit('transfer')">{{transferring?'Đang chuyển…':'Chuyển món còn lại vào giỏ'}}</button>
      </template>
      <button type="button" :class="remainingCount || pendingClaim?'guest-secondary':'guest-primary'" :disabled="transferring" @click="leaveReceipt('back')">{{remainingCount || pendingClaim?'Giữ món ở giỏ khách':'Về giỏ hàng'}}</button>
    </template>
    <template v-else>
      <div v-if="v1Rail" class="guest-receipt-actions">
        <button type="button" class="guest-secondary" @click="leaveReceipt('back')"><ArrowLeft :size="16" aria-hidden="true" />Về giỏ hàng</button>
        <button type="button" class="guest-primary" @click="leaveReceipt('browse')">Tiếp tục mua sắm<ArrowRight :size="16" aria-hidden="true" /></button>
      </div>
      <template v-else>
        <button type="button" class="guest-primary" @click="leaveReceipt('browse')">Tiếp tục mua sắm</button>
        <button type="button" class="guest-secondary" @click="leaveReceipt('back')">Về giỏ hàng</button>
      </template>
    </template>
  </section>
  <div v-else-if="attempt" class="guest-checkout-success" :class="{'guest-attempt-result':v1Rail}" aria-live="polite">
    <span v-if="v1Rail" class="guest-success-mark guest-recovery-mark" aria-hidden="true"><Clock :size="24" /></span>
    <p v-else class="guest-kicker">KIỂM TRA ĐƠN</p><h1>{{v1Rail?'Chưa xác nhận được đơn':'Đang xác nhận đơn đặt nhanh'}}</h1>
    <p v-if="v1Rail">Phiên đặt hàng <strong>{{formatMoney(attempt.expectedTotal)}}</strong> vẫn được giữ. Kiểm tra lại có thể hoàn tất đơn chưa ghi nhận.</p>
    <p v-else>Giữ nguyên mã phiên và tổng tiền {{formatMoney(attempt.expectedTotal)}} để tránh đặt trùng. Kiểm tra lại có thể hoàn tất đơn này nếu đơn chưa được ghi nhận.</p>
    <p v-if="v1Rail&&!online" role="status">Mất kết nối mạng. Giữ nguyên phiên đặt hàng để kiểm tra lại.</p>
    <p v-if="error" role="alert" class="guest-error">{{error}}</p>
    <DopAsyncButton v-if="v1Rail" class="guest-primary" :label="sending?'Đang kiểm tra…':'Kiểm tra lại đơn'" :reserve-labels="reserveRecheckOrderLabels" :phase="sending?'checking':'recovery'" :disabled="!online||sending" @click="submit"/>
        <button v-else type="button" class="guest-primary" :disabled="sending" @click="submit">{{sending?'Đang gửi…':'Kiểm tra lại đơn'}}</button>
  </div>
  <section v-else-if="handoff?.kind==='review'" class="guest-checkout-success" aria-live="polite">
    <span v-if="v1Rail" class="guest-success-mark guest-recovery-mark" aria-hidden="true"><ShoppingBag :size="24" /></span>
    <p v-else class="guest-kicker">KIỂM TRA GIỎ HÀNG</p>
    <h1>Kiểm tra lại giỏ khách</h1>
    <p role="alert" class="guest-error" :class="{'guest-handoff-message':v1Rail}">{{handoff.message}}</p>
    <p>Giỏ khách vẫn được giữ. Kiểm tra số lượng trong giỏ trước khi đặt đơn mới.</p>
    <p v-if="transferError" class="guest-error" role="status">{{transferError}}</p>
    <button v-if="claimLogin" type="button" :class="v1Rail&&foreignPending?'guest-secondary':'guest-primary'" :disabled="v1Rail&&transferring" @click="emit('login')">Đăng nhập để đối soát giỏ</button>
    <template v-if="foreignPending">
      <DopAsyncButton v-if="v1Rail" class="guest-primary" :reserve-labels="reserveReconcileLabels" :phase="handoffPending('reconcile')?'checking':'recovery'" :disabled="!online||transferring"
        :label="handoffPending('reconcile')?'Đang kiểm tra…':'Đối soát đơn khách'" @click="handoffAction('reconcile')"/>
      <button v-else type="button" class="guest-primary" :disabled="transferring" @click="emit('reconcile',false)">{{transferring?'Đang kiểm tra…':'Đối soát đơn khách'}}</button>
    </template>
    <template v-if="foreignPending && canAbandon">
      <DopAsyncButton v-if="v1Rail" class="guest-secondary purchase-btn-danger" variant="danger" :reserve-labels="reserveAbandonLabels" :phase="handoffPending('abandon')?'checking':'idle'" :disabled="!online||transferring"
        icon="none" :label="handoffPending('abandon')?'Đang xác nhận kết quả…':'Hủy lần đặt chưa ghi nhận và giữ giỏ'" @click="handoffAction('abandon')"/>
      <button v-else type="button" class="guest-secondary" :disabled="transferring" @click="emit('reconcile',true)">Hủy lần đặt chưa ghi nhận và giữ giỏ</button>
    </template>
    <template v-else-if="!foreignPending && signedIn && (remainingCount || pendingClaim)">
      <DopAsyncButton v-if="v1Rail" class="guest-primary" :reserve-labels="reserveTransferLabels" :phase="handoffPending('transfer')?'pending':'idle'" :disabled="!online||transferring"
        :label="handoffPending('transfer')?'Đang chuyển…':'Chuyển món còn lại vào giỏ'" @click="handoffAction('transfer')"/>
      <button v-else type="button" class="guest-primary" :disabled="transferring" @click="emit('transfer')">{{transferring?'Đang chuyển…':'Chuyển món còn lại vào giỏ'}}</button>
    </template>
    <button type="button" :class="(v1Rail&&(claimLogin||foreignPending)) || (signedIn && (remainingCount || pendingClaim))?'guest-secondary':'guest-primary'" :disabled="transferring" @click="emit('back')">{{signedIn && (remainingCount || pendingClaim)?'Giữ món ở giỏ khách':'Về giỏ hàng'}}</button>
  </section>
  <div v-else-if="!ready" class="guest-checkout-success" role="status">Đang tải giỏ hàng…</div>
  <section v-else-if="!rows.length" class="guest-checkout-success">
    <span v-if="v1Rail" class="guest-success-mark guest-empty-mark" aria-hidden="true"><ShoppingBag :size="24" /></span><h1>Chưa có món để đặt</h1><button type="button" class="guest-primary" @click="emit('back')">Về giỏ hàng</button>
  </section>
  <section v-else class="guest-checkout-layout" :class="{ 'has-purchase-rail': v1Rail && !partner }">
    <div class="guest-checkout-main">
      <div class="guest-checkout-banner"><div><p v-if="!v1Artwork" class="guest-kicker">CHECKOUT · ĐẶT NHANH</p><h1>{{ v1Rail ? "Đặt hàng nhanh" : "Không cần tài khoản" }}</h1><p>{{ v1Rail ? "Không cần tài khoản. " : "Đặt hàng trong vài thao tác. " }}Đăng nhập để dùng voucher, thẻ và theo dõi đơn.</p></div><button v-if="!v1Rail || !partner" type="button" class="guest-secondary" @click="emit('login')">Đăng nhập</button></div>
      <div v-if="partner" class="guest-checkout-card" role="status"><h2>Món từ gian hàng liên kết</h2><p>Chủ gian hàng tự nhận và giao đơn. Đăng nhập để tiếp tục đúng quy trình của từng gian hàng, hoặc bỏ chọn các món đó.</p><button type="button" class="guest-primary" @click="emit('login')">Đăng nhập để đặt hàng</button></div>
      <form v-else id="guest-order-form" class="guest-checkout-card" novalidate @keydown.enter="v1Rail && preventCheckoutRadioSubmit($event)" @submit.prevent="submit">
        <DopCheckoutCard :enabled="v1Rail">
        <DopCheckoutDisclosure v-if="v1Rail" title="Hình thức nhận hàng" :summary="method==='pickup'?'Tự đến lấy hàng':'DOP giao hàng'" :icon="ShoppingBag" controls="guest-method-panel" :expanded="methodPanelOpen" @toggle="methodPanelOpen=!methodPanelOpen"/>
        <h2 :class="{'dop-checkout-desktop-heading':v1Rail}"><ShoppingBag v-if="v1Rail" class="guest-section-icon" :size="20" aria-hidden="true" /><span v-else class="guest-step">01</span> Hình thức nhận hàng</h2>
        <fieldset :id="v1Rail?'guest-method-panel':undefined" class="guest-methods" :class="{'dop-checkout-collapsible-items':v1Rail}" :data-expanded="v1Rail?methodPanelOpen:undefined" aria-label="Hình thức nhận hàng">
          <label :data-selected="method==='pickup'"><input v-model="method" name="guest-method" type="radio" value="pickup"><span class="guest-method-icon" aria-hidden="true"><ShoppingBag :size="24" :stroke-width="1.7" aria-hidden="true" /></span><span><b>Tự đến lấy hàng</b><small>Nhận tại DOP Mart · không cần nhập thông tin</small></span></label>
          <label :data-selected="method==='delivery'"><input v-model="method" name="guest-method" type="radio" value="delivery"><span class="guest-method-icon" aria-hidden="true"><MapPin :size="24" :stroke-width="1.7" aria-hidden="true" /></span><span><b>DOP giao hàng</b><small>Tầng 14 hoặc 20 · miễn phí</small></span></label>
        </fieldset>
        </DopCheckoutCard>
        <DopCheckoutCard v-if="method==='delivery'" :enabled="v1Rail">
        <DopCheckoutDisclosure v-if="v1Rail&&method==='delivery'" title="Thông tin giao hàng" :summary="missingDeliveryFields.length?'Cần bổ sung': 'Đầy đủ'" :invalid="!!missingDeliveryFields.length" :icon="MapPin" controls="guest-delivery-panel" :expanded="deliveryPanelOpen" @toggle="deliveryPanelOpen=!deliveryPanelOpen"/>
        <div v-if="method==='delivery'" :id="v1Rail?'guest-delivery-panel':undefined" class="guest-fields" :class="{'dop-checkout-collapsible-items':v1Rail}" :data-expanded="v1Rail?deliveryPanelOpen:undefined">
          <h2 :class="{'dop-checkout-desktop-heading':v1Rail}"><MapPin v-if="v1Rail" class="guest-section-icon" :size="20" aria-hidden="true" /><span v-else class="guest-step">02</span> Thông tin giao hàng</h2>
          <DopFormField v-if="v1Rail" id="guest-name" label="Tên người nhận" required
            :error="nameTouched&&!name.trim()?'Nhập tên người nhận.':''" v-slot="{attrs}">
            <input v-bind="attrs" v-model.trim="name" required maxlength="120" autocomplete="name" placeholder="Tên đồng nghiệp" enterkeyhint="next"
              @blur="nameTouched=true" @keydown.enter="focusGuestPhone"/>
          </DopFormField>
          <label v-else for="guest-name"><span class="guest-field-caption">Tên người nhận <em aria-hidden="true">*</em></span><input id="guest-name" v-model.trim="name" required maxlength="120" autocomplete="name" placeholder="Tên đồng nghiệp"></label>
          <DopFormField v-if="v1Rail" id="guest-phone" label="Số điện thoại (không bắt buộc)" :error="showPhoneError?'Số điện thoại chưa hợp lệ (8–15 chữ số).':''"
            v-slot="{attrs}">
            <input v-bind="attrs" v-model.trim="phone" type="tel" inputmode="tel" maxlength="30" autocomplete="tel"
              placeholder="Nhập số để DOP liên lạc" enterkeyhint="next" @blur="phoneTouched=true" @keydown.enter="focusGuestFloor"/>
          </DopFormField>
          <label v-else for="guest-phone"><span class="guest-field-caption">Số điện thoại <small>Không bắt buộc</small></span><input id="guest-phone" v-model.trim="phone" type="tel" inputmode="tel" maxlength="30" autocomplete="tel" :aria-invalid="showPhoneError ? 'true' : undefined" :aria-describedby="showPhoneError ? 'guest-phone-error' : undefined" placeholder="Nhập số để DOP liên lạc" @blur="phoneTouched = true"></label>
          <p v-if="!v1Rail && showPhoneError" id="guest-phone-error" class="guest-error" role="alert">Số điện thoại chưa hợp lệ (8–15 chữ số).</p>
          <fieldset class="guest-floor" aria-label="Vị trí nhận hàng"
            :aria-describedby="v1Rail&&floorTouched&&!floor?'guest-floor-error':undefined" @focusout="v1Rail && touchFloor($event)">
            <legend>Vị trí nhận hàng <span v-if="v1Rail" aria-hidden="true">*</span><template v-else>*</template></legend><label v-for="option in ['14','20']" :key="option" :data-selected="floor===option">
              <input :id="v1Rail?'guest-floor-'+option:undefined" v-model="floor" name="guest-floor" type="radio" :value="option" required
                :aria-invalid="v1Rail&&floorTouched&&!floor || undefined"> Tầng {{option}}</label>
            <p v-if="v1Rail&&floorTouched&&!floor" id="guest-floor-error" class="dop-field-error guest-error" role="alert">Chọn tầng nhận hàng.</p>
          </fieldset>
          <DopFormField v-if="v1Rail" id="guest-note" label="Ghi chú (không bắt buộc)" v-slot="{attrs}">
            <textarea v-bind="attrs" v-model.trim="note" maxlength="200" rows="2" placeholder="Phòng, bàn làm việc hoặc lời nhắn"/>
          </DopFormField>
          <label v-else for="guest-note"><span class="guest-field-caption">Ghi chú <small>Không bắt buộc</small></span><textarea id="guest-note" v-model.trim="note" maxlength="200" rows="2" placeholder="Phòng, bàn làm việc hoặc lời nhắn"></textarea></label>
        </div>
        </DopCheckoutCard>
        <DopCheckoutCard :enabled="v1Rail">
        <DopCheckoutDisclosure v-if="v1Rail" title="Phương thức thanh toán" summary="COD · Khi nhận hàng" :icon="Banknote" controls="guest-payment-panel" :expanded="paymentPanelOpen" @toggle="paymentPanelOpen=!paymentPanelOpen"/>
        <div :id="v1Rail?'guest-payment-panel':undefined" class="guest-payment" :class="{'dop-checkout-collapsible-items':v1Rail}" :data-expanded="v1Rail?paymentPanelOpen:undefined"><b>Thanh toán khi nhận hàng</b><span>COD · Không cần thanh toán trước</span></div>
        </DopCheckoutCard>
      </form>
    </div>
    <aside class="guest-checkout-card guest-summary">
      <DopCheckoutCard :enabled="v1Rail">
      <DopCheckoutDisclosure v-if="v1Rail" title="Đơn hàng" :summary="itemCount+' món'" :icon="ShoppingBag" controls="guest-products-panel" :expanded="productsPanelOpen" @toggle="productsPanelOpen=!productsPanelOpen"/>
      <h2 :class="{'dop-checkout-desktop-heading':v1Rail}" :id="v1Rail ? 'guest-order-heading' : undefined" ref="summaryHeading" :tabindex="v1Rail ? -1 : undefined">Đơn hàng <small>{{itemCount}} món</small></h2>
      <ul :id="v1Rail?'guest-products-panel':undefined" class="guest-items" :class="{'dop-checkout-collapsible-items':v1Rail}" :data-expanded="v1Rail?productsPanelOpen:undefined"><li v-for="row in displayRows" :key="row.lineKey"><div v-if="v1Artwork" class="transaction-product-thumb"><CatalogProductArtwork :product="row.artwork" alt="" /></div><img v-else-if="row.image" :key="row.image" :src="row.image" alt="" width="44" height="44"><span><b>{{row.name}}</b><template v-if="v1Artwork"><small>{{row.unitName||'sản phẩm'}}</small><small class="checkout-line-calculation">{{v1Rail&&!partner&&!quote ? '× '+row.quantity : formatMoney(row.unitPrice)+' × '+row.quantity+' ='}}</small></template><small v-else>{{row.quantity}} × {{ row.unitName||'sản phẩm' }}</small></span><strong>{{v1Rail&&!partner&&!quote?'—':formatMoney(row.unitPrice*row.quantity)}}</strong></li></ul>
      </DopCheckoutCard>
      <p v-if="!v1Rail&&quoteBusy" role="status">Đang kiểm tra giá và tồn kho…</p>
      <div v-if="(v1Rail&&!partner)||quote" class="guest-totals" :aria-busy="v1Rail&&quoteBusy||undefined"><p><span>Tạm tính</span><b>{{quote?formatMoney(quote.subtotal):'—'}}</b></p><p><span>Phí giao hàng</span><b>0đ</b></p><p class="guest-grand"><span>{{v1Rail?quoteLabel:'Tổng thanh toán'}}</span><strong>{{quote?formatMoney(quote.total):'—'}}</strong></p></div>
      <p v-if="!v1Rail&&quoteError" class="guest-error" role="alert">{{quoteError}} <button type="button" class="guest-secondary" @click="refresh()">Kiểm tra lại</button></p>
      <p v-if="!v1Rail&&error" class="guest-error" role="alert">{{error}}</p>
      <p v-if="!partner && (v1Rail||quote) && missingDeliveryFields.length" id="guest-missing-hint" class="guest-summary-help" role="status">
        Bổ sung để đặt hàng: {{ missingDeliveryFields.join(' · ') }}.
      </p>
      <div v-if="!partner" class="guest-confirm-rail" :class="{ 'purchase-mobile-rail': v1Rail }"
        :style="v1Rail ? undefined : contentsStyle">
        <button v-if="v1Rail" type="button" class="guest-v1-rail-amount checkout-v1-rail-review"
          aria-controls="guest-products-panel" :aria-label="`Xem đơn • ${itemCount} sản phẩm, ${quoteLabel}${quote?': '+formatMoney(quote.total):''}`" @click="reviewOrderSummary">
          <small>{{quoteLabel}}</small><strong>{{quote?formatMoney(quote.total):'—'}}</strong>
          <span class="checkout-v1-rail-count" aria-hidden="true">{{itemCount}} món <ChevronRight :size="14" /></span>
        </button>
        <DopAsyncButton v-if="v1Rail" type="submit" form="guest-order-form" class="guest-primary" :label="sending?'Đang đặt hàng…':'Xác nhận đặt hàng'"
          :reserve-labels="reserveSubmitLabels" :phase="sending?'pending':'idle'" :disabled="!online||!quote||!valid||quoteBusy||sending"/>
        <button v-else type="submit" form="guest-order-form" class="guest-primary" :disabled="!quote||!valid||quoteBusy||sending">{{sending?'Đang đặt hàng…':'Xác nhận đặt hàng'}}</button>
      </div>
      <!-- V1: keep quote feedback below the stable amount/CTA. The rail and
           its position do not depend on a quote being present. -->
      <template v-if="v1Rail">
        <p v-if="!online" class="guest-summary-help" role="status">Mất kết nối mạng. Giá sẽ được kiểm tra lại khi có mạng.</p>
        <p v-if="quoteBusy" role="status" class="guest-quote-checking">Đang kiểm tra giá và tồn kho…</p>
        <p v-if="quoteError" class="guest-error" role="alert">{{quoteError}}</p>
        <DopAsyncButton v-if="quoteError||retryingQuote" class="guest-secondary" variant="outline" icon="search"
          :reserve-labels="reserveQuoteRetryLabels" :phase="retryingQuote?'checking':'retry'" :disabled="!online||quoteBusy" :label="retryingQuote?'Đang kiểm tra…':'Kiểm tra lại'" @click="refresh(true)"/>
        <p v-if="error" class="guest-error" role="alert">{{error}}</p>
      </template>
      <button type="button" class="guest-secondary" @click="emit('back')">Về giỏ hàng</button>
      <p class="guest-summary-help">{{v1Rail?'Giá và tồn kho được kiểm tra trước khi đặt.':'Đăng nhập không bắt buộc đối với đơn DOP Mart. Giá và tồn kho được kiểm tra trước khi đặt.'}}</p>
    </aside>
  </section>
</template>
