<script setup lang="ts">
import DopSelect from "../components/common/DopSelect.vue";
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter, RouterLink } from "vue-router";
import CommercePageHeading from "../components/common/CommercePageHeading.vue";
import CheckoutSummary from "../components/common/CheckoutSummary.vue";
import { AlertTriangle, X, MapPin, Banknote, Ticket, ArrowLeft, Check, Clock3, Copy, LockKeyhole, Plus, ShoppingBag, UsersRound , ArrowRight} from "@lucide/vue";
import CatalogProductArtwork from "../components/common/CatalogProductArtwork.vue";
import CheckoutVoucher from "../components/common/CheckoutVoucher.vue";
import { normalizeVoucher } from "../utils/savedVouchers";
import * as customer from "../services/customer";
import { loadProducts } from "../stores/catalog";
import { actions, reloadRemoteCart } from "../runtime/storefront";
import { formatMoney } from "../utils/formatMoney";
import { activeGroup, rememberGroup, setShoppingMode, forgetGroup } from "../stores/groupShopping";
import { createId } from "../utils/createId";

type GroupItem = { id:string; productId:string; quantity:number; product:{id:string;name:string;price:number;artType:string;unit:string;imagePath?:string|null;active:boolean;inventory?:{quantity:number}} };
type GroupMember = { id:string; customerId:string; isMe?:boolean; readyAt?:string|null; customer:{id:string;name:string}; items:GroupItem[] };
type Group = { id:string; inviteCode:string; revision?:number; name:string; status:string; expiresAt:string; createdAt:string; ownerId:string; owner:{id:string;name:string}; isOwner:boolean; isMember:boolean; members:GroupMember[]; items:GroupItem[]; total:number; itemCount:number; orderId?:string|null; checkoutInProgress?:boolean; order?:{id:string;status:string;total:number;subtotal:number;shippingFee:number;merchandiseDiscount:number;shippingDiscount:number}|null };
type Quote = {subtotal:number;shippingFee:number;discount:number;merchandiseDiscount:number;shippingDiscount:number;total:number};
const route=useRoute(),router=useRouter();
const code=computed(()=>String(route.params.code||""));
const inviteLink=computed(()=>new URL(router.resolve({name:"group-order",params:{code:code.value}}).href,window.location.origin).href);
const inviteInput=ref<HTMLInputElement|null>(null);
const group=ref<Group|null>(null),loading=ref(true),busy=ref(false),failure=ref("");
const voucher=ref(""),quote=ref<Quote|null>(null);
const delivery=ref({recipient:"",phone:"",address:""});
const now=ref(Date.now());
let ticker:number|undefined,poller:number|undefined;
const remaining=computed(()=>Math.max(0,new Date(group.value?.expiresAt||0).getTime()-now.value));
const remainingLabel=computed(()=>{const seconds=Math.ceil(remaining.value/1000);return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");});
const isOpen=computed(()=>group.value?.status==="OPEN"&&remaining.value>0);
const myMember=computed(()=>group.value?.members?.find(m=>m.isMe));
const synchronized=ref(false);
const canEdit=computed(()=>synchronized.value&&isOpen.value&&!!myMember.value);
const readyCount=computed(()=>group.value?.members?.filter(m=>m.readyAt).length||0);
const readyConfirm=ref(false);
const readyDialog=ref<HTMLDialogElement|null>(null);
watch(readyConfirm,async open=>{await nextTick();const d=readyDialog.value;if(open&&d&&!d.open)d.showModal();else if(!open&&d?.open)d.close();});
watch(canEdit,allowed=>{if(!allowed)readyConfirm.value=false;});
const showMembers=ref(false),showInvite=ref(false),leaveConfirm=ref(false);
const orderedMembers=computed(()=>[...(group.value?.members??[])].sort((a,b)=>Number(!!b.isMe)-Number(!!a.isMe)));
const readyProgress=computed(()=>group.value?.members?.length?100*readyCount.value/group.value.members.length:0);
const myItems=computed(()=>myMember.value?.items||[]);
const groupTotal=computed(()=>group.value?.items?.reduce((sum,i)=>sum+i.quantity*i.product.price,0)||0);
const groupQuantity=computed(()=>group.value?.items?.reduce((sum,i)=>sum+i.quantity,0)||0);
const cancelConfirm=ref(false),cancelDialog=ref<HTMLDialogElement|null>(null);
watch(cancelConfirm,async open=>{await nextTick();const d=cancelDialog.value;if(open&&d&&!d.open)d.showModal();else if(!open&&d?.open)d.close();});
const canCancel=computed(()=>!!group.value?.isOwner&&["OPEN","LOCKED"].includes(group.value.status)&&!group.value.checkoutInProgress&&synchronized.value);
async function cancelGroup(){const g=group.value;if(!g||!canCancel.value||busy.value)return;busy.value=true;failure.value="";try{acceptSnapshot(await customer.request<Group>("/commerce/group-orders/"+g.id+"/cancel","POST",{}));cancelConfirm.value=false;}catch{await loadGroup(true);failure.value="Không thể hủy nhóm. Vui lòng kiểm tra trạng thái và thử lại.";}finally{busy.value=false;}}
const statusLabels:Record<string,string>={OPEN:"Đang mở",LOCKED:"Đã chốt nhóm",ORDERED:"Đã đặt hàng",EXPIRED:"Đã hết thời gian",CANCELLED:"Đã hủy nhóm"};
const statusLabel=computed(()=>statusLabels[group.value?.status||""]||"Không xác định");
let inFlight:Promise<void>|null=null;
let disposed=false;
const realtime=ref(false);
let streamAbort:AbortController|undefined;
let retryTimer:number|undefined;
let heartbeatTimer:number|undefined;
let lastEvent=0;
let lastSnapshot=0;
let retryDelay=1000;
function stopStream(){
  streamAbort?.abort();streamAbort=undefined;
  if(retryTimer!==undefined)clearTimeout(retryTimer);
  retryTimer=undefined;realtime.value=false;
}
function startStream(){
  stopStream();
  const id=group.value?.id;
  if(disposed||!id||!group.value?.isMember||!customer.connected.value)return;
  const controller=new AbortController();streamAbort=controller;lastEvent=Date.now();
  void customer.streamGroupEvents(id,controller.signal,kind=>{
    if(controller.signal.aborted||streamAbort!==controller)return;
    lastEvent=Date.now();realtime.value=true;retryDelay=1000;
    if(kind==="sync")void loadGroup(true);
  }).catch(()=>{}).finally(()=>{
    if(streamAbort!==controller||disposed)return;
    realtime.value=false;streamAbort=undefined;
    void loadGroup(true);
    retryTimer=window.setTimeout(startStream,retryDelay);
    retryDelay=Math.min(retryDelay*2,15000);
  });
}

function acceptSnapshot(next:Group){
  if(disposed||next.inviteCode!==code.value)return;
  if(!group.value||next.id!==group.value.id||(next.revision??0)>=(group.value.revision??0)){group.value=next;rememberGroup(next);}
}
const fulfillmentSteps=["pending","confirmed","shipping","completed"];
const fulfillmentIndex=computed(()=>fulfillmentSteps.indexOf(group.value?.order?.status??""));
function displayMemberName(name:string){return name.includes("\uFFFD")?"Thành viên":name;}
async function fillDelivery(){
 const id=group.value?.id;
 try{const profile=await customer.request<{name:string;phone:string|null}>("/commerce/profile");
 if(group.value?.id!==id||!group.value?.isOwner)return;
 if(!delivery.value.recipient&&!profile.name.includes("\uFFFD"))delivery.value.recipient=profile.name;
 if(!delivery.value.phone)delivery.value.phone=profile.phone??"";
 }catch{}
}
watch(()=>group.value?.isOwner&&group.value.status==="LOCKED"?group.value.id:null,id=>{if(id){void fillDelivery();void customer.request<typeof savedAddresses.value>("/commerce/addresses").then(rows=>{if(group.value?.id===id)savedAddresses.value=rows;}).catch(()=>{});}});
const reviewingCart=ref(false);
const savedAddresses=ref<{id:string;recipient:string;phone:string;address:string}[]>([]);
const addressId=ref("");
const reopenConfirm=ref(false);
function chooseAddress(){const a=savedAddresses.value.find(x=>x.id===addressId.value);if(a)delivery.value={recipient:a.recipient,phone:a.phone,address:a.address};}
async function reopenGroup(){
 const g=group.value;if(!g?.isOwner||g.status!=="LOCKED"||busy.value||!synchronized.value||g.checkoutInProgress)return;
 if(!reopenConfirm.value){reopenConfirm.value=true;return;}
 busy.value=true;failure.value="";
 try{const next=await customer.request<Group>("/commerce/group-orders/"+g.id+"/reopen","POST",{});if(group.value?.id!==g.id)return;quote.value=null;reviewingCart.value=true;acceptSnapshot(next);rememberGroup(next,true);}
 catch{failure.value="Không thể mở khóa nhóm. Kiểm tra trạng thái đơn và thử lại.";await loadGroup(true);}
 finally{busy.value=false;reopenConfirm.value=false;}
}

const viewStep=computed(()=>group.value?.status==="ORDERED"?3:group.value?.status==="LOCKED"&&group.value.isOwner&&!reviewingCart.value?2:1);
watch([viewStep,synchronized,busy],()=>{if(viewStep.value===2&&group.value?.isOwner&&synchronized.value&&!busy.value&&!quote.value&&!failure.value&&!voucher.value)void previewQuote();});
const checkoutKey=ref(createId());
const fulfillmentLabels:Record<string,string>={pending:"Chờ duyệt",confirmed:"Đã xác nhận",shipping:"Đang giao",completed:"Đã giao",cancelled:"Đã hủy"};
async function loadGroup(silent=false):Promise<void>{
  if(!code.value||disposed)return;
  if(inFlight)await inFlight;
  if(disposed)return;
  if(inFlight)return loadGroup(silent);
  const requestedCode=code.value;
  const task=async()=>{
    if(!group.value)loading.value=true;
    if(!silent)failure.value="";
    try{
      const preview=await customer.request<Group>("/commerce/group-orders/invite/"+encodeURIComponent(requestedCode));
      if(requestedCode===code.value&&!disposed){acceptSnapshot(preview);synchronized.value=true;lastSnapshot=Date.now();}
    }catch{
      if(requestedCode!==code.value||disposed)return;
      synchronized.value=false;
      if(customer.remote&&!customer.connected.value){void router.push({name:"login",query:{redirect:route.fullPath}});return;}
      if(!silent)failure.value="Không tải được nhóm. Hãy kiểm tra kết nối và thử lại.";
    }finally{if(requestedCode===code.value)loading.value=false;}
  };
  inFlight=task();
  try{await inFlight;}finally{inFlight=null;}
}
async function joinGroup(){
  if(busy.value||!synchronized.value||!isOpen.value)return;
  if(activeGroup.value&&activeGroup.value.inviteCode!==code.value&&!window.confirm("Chuyển sang nhóm mới? Giỏ cá nhân và món trong nhóm cũ vẫn được giữ."))return;
  busy.value=true;failure.value="";
  try{const next=await customer.request<Group>("/commerce/group-orders/join","POST",{inviteCode:code.value});acceptSnapshot(next);rememberGroup(next,true);}
  catch{failure.value="Nhóm đã đóng hoặc link mời không còn hợp lệ.";}
  finally{busy.value=false;}
}
async function setQuantity(productId:string,quantity:number){
  if(!group.value||!canEdit.value||busy.value)return;
  busy.value=true;failure.value="";
  try{await customer.request("/commerce/group-orders/"+group.value.id+"/items/"+encodeURIComponent(productId),"PUT",{quantity,expectedQuantity:myItems.value.find(i=>i.productId===productId)?.quantity??0});await loadGroup();}
  catch{await loadGroup(true);failure.value="Không cập nhật được số lượng. Có thể tồn kho không đủ hoặc nhóm đã chốt.";}
  finally{busy.value=false;}
}

async function closeGroup(){
  if(!group.value||!canEdit.value||busy.value||myMember.value?.readyAt)return;
  if(!readyConfirm.value){readyConfirm.value=true;return;}
  busy.value=true;failure.value="";
  try{acceptSnapshot(await customer.request<Group>("/commerce/group-orders/"+group.value.id+"/ready","POST",{}));readyConfirm.value=false;}
  catch{await loadGroup(true);failure.value="Chưa thể chốt phần của bạn. Hãy kiểm tra tồn kho và trạng thái nhóm trước khi thử lại.";}
  finally{busy.value=false;}
}
async function groupAction(action:"unready"|"close"|"leave"){
  if(!group.value||busy.value||!synchronized.value||!isOpen.value)return;
  const id=group.value.id;
  if(action==="leave"&&!leaveConfirm.value){leaveConfirm.value=true;return;}
  busy.value=true;failure.value="";
  try{
    if(action==="leave"){await customer.request("/commerce/group-orders/"+id+"/leave","POST",{});forgetGroup(id);await router.push({name:"catalog"});}
    else acceptSnapshot(await customer.request<Group>("/commerce/group-orders/"+id+"/"+action,"POST",{}));
  }catch{await loadGroup(true);failure.value="Không thể thực hiện. Hãy kiểm tra trạng thái nhóm và thử lại.";}
  finally{busy.value=false;leaveConfirm.value=false;}
}
async function extendGroup(){
  if(!group.value?.isOwner||!isOpen.value||busy.value||!synchronized.value)return;
  busy.value=true;
  try{acceptSnapshot(await customer.request<Group>("/commerce/group-orders/"+group.value.id+"/extend","POST",{minutes:30}));}
  catch{failure.value="Không thể gia hạn nhóm.";}
  finally{busy.value=false;}
}
async function copyInvite(){
  failure.value="";
  try {
    if (window.isSecureContext && navigator.clipboard?.writeText) {
      try { await navigator.clipboard.writeText(inviteLink.value); actions.showToast("Đã sao chép link mời nhóm","success"); return; } catch { /* fallback */ }
    }
    showInvite.value=true;
    await nextTick();
    const input=inviteInput.value;
    if (!input) throw Error("Invite input unavailable");
    input.focus(); input.select(); input.setSelectionRange(0,input.value.length);
    if (!document.execCommand("copy")) throw Error("Copy unavailable");
    actions.showToast("Đã sao chép link mời nhóm","success");showInvite.value=false;
  } catch { failure.value="Hãy sao chép thủ công link mời đang hiển thị bên dưới."; }
}
async function chooseGroupVoucher(code:string){voucher.value=normalizeVoucher(code);quote.value=null;await previewQuote();}
async function previewQuote(){
  if(!group.value||!group.value.isOwner||group.value.status!=="LOCKED"||busy.value||!synchronized.value||group.value.checkoutInProgress)return;
  busy.value=true;failure.value="";quote.value=null;
  try{quote.value=await customer.request<Quote>("/commerce/group-orders/"+group.value.id+"/quote","POST",{code:normalizeVoucher(voucher.value)||undefined});}
  catch{failure.value=voucher.value?"Mã ưu đãi chưa hợp lệ hoặc đơn chưa đủ điều kiện. Hãy đổi hoặc xóa mã.":"Chưa xác nhận được giá hoặc tồn kho. Kiểm tra sản phẩm trong nhóm.";}
  finally{busy.value=false;}
}
async function checkout(){
  if(!group.value?.isOwner||group.value.status!=="LOCKED"||!quote.value||busy.value||group.value.checkoutInProgress||!synchronized.value)return;
  if(!delivery.value.recipient.trim()||delivery.value.recipient.trim().length>200||!/^\+?[0-9\s.-]{8,16}$/.test(delivery.value.phone.trim())||!delivery.value.address.trim()||delivery.value.address.trim().length>500){failure.value="Kiểm tra lại người nhận, số điện thoại (8–16 ký tự) và địa chỉ giao hàng.";return;}
  busy.value=true;failure.value="";
  try{
    const order=await customer.request<customer.ServerOrder>("/commerce/group-orders/"+group.value.id+"/checkout","POST",{key:checkoutKey.value,recipient:delivery.value.recipient.trim(),phone:delivery.value.phone.trim(),address:delivery.value.address.trim(),payment:"cod",code:voucher.value.trim()||undefined,expectedTotal:quote.value.total});
    actions.showToast("Đã đặt đơn nhóm "+order.id,"success");
    await loadGroup();
    await reloadRemoteCart().catch(()=>{actions.showToast("Đơn nhóm đã đặt. Chưa đồng bộ được giỏ cá nhân, vui lòng tải lại giỏ hàng.","info");});
  }catch{await loadGroup(true);if(String(group.value?.status)==="ORDERED"){await reloadRemoteCart().catch(()=>{});}if(String(group.value?.status)!=="ORDERED"){quote.value=null;failure.value="Chưa xác nhận được kết quả đặt hàng. Hãy kiểm tra lại giá và tồn kho trước khi thử lại.";}}
  finally{busy.value=false;}
}
onMounted(()=>{void loadProducts();void loadGroup();ticker=window.setInterval(()=>{now.value=Date.now();},1000);poller=window.setInterval(()=>{if(!busy.value&&document.visibilityState==="visible"&&(!realtime.value||Date.now()-lastSnapshot>15000))void loadGroup(true);},2500);});
function refreshVisible(){if(document.visibilityState==="visible"){void loadGroup(true);if(!realtime.value)startStream();}}
watch([()=>group.value?.id,()=>group.value?.isMember,customer.connected],()=>startStream());
onMounted(()=>{heartbeatTimer=window.setInterval(()=>{if(streamAbort&&Date.now()-lastEvent>35000){startStream();void loadGroup(true);}},5000);});
watch(code,()=>{reviewingCart.value=false;reopenConfirm.value=false;savedAddresses.value=[];addressId.value="";stopStream();group.value=null;quote.value=null;delivery.value={recipient:"",phone:"",address:""};voucher.value="";readyConfirm.value=false;leaveConfirm.value=false;showMembers.value=false;showInvite.value=false;synchronized.value=false;checkoutKey.value=createId();void loadGroup();});
onMounted(()=>{document.addEventListener("visibilitychange",refreshVisible);window.addEventListener("online",refreshVisible);});
onUnmounted(()=>{disposed=true;stopStream();if(heartbeatTimer!==undefined)clearInterval(heartbeatTimer);document.removeEventListener("visibilitychange",refreshVisible);window.removeEventListener("online",refreshVisible);if(ticker)clearInterval(ticker);if(poller)clearInterval(poller);});
</script>

<template>
  <main class="commerce-view active purchase-page cart25 group-order-page">
    <div class="container">
      
      <section v-if="loading" class="purchase-panel group-order-panel" role="status" aria-busy="true">Đang tải thông tin nhóm…</section>
      <section v-else-if="failure&&!group" class="purchase-panel group-order-panel" role="alert">{{ failure }} <button class="purchase-btn purchase-btn-outline" @click="loadGroup()">Thử lại</button></section>
      <template v-else-if="group">
<section class="purchase-panel group-header-card"><CommercePageHeading kicker="DOP MART · ĐẶT NHÓM" :title="group?.name || 'Giỏ hàng nhóm'" :description='group?.status===&apos;LOCKED&apos; ? (group.isOwner ? "Nhóm đã khóa. Hoàn tất thông tin giao hàng để đặt đơn." : "Nhóm đã khóa. Đang chờ chủ nhóm đặt hàng.") : group?.status===&apos;ORDERED&apos; ? "Theo dõi đơn hàng chung của nhóm." : "Chọn món của bạn. Chủ nhóm khóa và đặt hàng chung."'><template #action><div class="group-heading-nav"><RouterLink to="/products" class="group-nav-link" @click="isOpen&&group?.isMember&&setShoppingMode('group')"><ArrowLeft :size="17"/> Tiếp tục mua sắm</RouterLink><button v-if="group.isOwner&&['OPEN','LOCKED'].includes(group.status)" type="button" class="group-cancel-action" :disabled="busy||!canCancel" @click="cancelConfirm=true">Hủy đơn nhóm</button></div></template></CommercePageHeading>
        <dialog ref="cancelDialog" class="group-confirm-dialog group-cancel-dialog" aria-labelledby="group-cancel-title" aria-describedby="group-cancel-description" @cancel.prevent="!busy&&(cancelConfirm=false)" @close="cancelConfirm=false">
  <div class="group-dialog-top"><span class="group-dialog-warning"><AlertTriangle :size="24" aria-hidden="true"/></span><button type="button" class="group-dialog-dismiss" aria-label="Đóng" :disabled="busy" @click="cancelConfirm=false"><X :size="20"/></button></div>
  <header class="group-dialog-copy"><h2 id="group-cancel-title">Hủy đơn nhóm?</h2><p id="group-cancel-description">Bạn có chắc chắn muốn kết thúc phiên đặt hàng nhóm này không?</p></header>
  <div class="group-dialog-impact"><strong>Sau khi xác nhận</strong><ul><li><UsersRound :size="17" aria-hidden="true"/><span>Tất cả thành viên sẽ dừng chọn món.</span></li><li><ShoppingBag :size="17" aria-hidden="true"/><span>Giỏ hàng cá nhân không bị ảnh hưởng.</span></li><li><LockKeyhole :size="17" aria-hidden="true"/><span>Không thể khôi phục phiên nhóm đã hủy.</span></li></ul></div>
  <p v-if="failure" class="group-dialog-error" role="alert">{{failure}}</p>
  <footer class="group-dialog-footer"><button autofocus type="button" class="purchase-btn purchase-btn-outline" :disabled="busy" @click="cancelConfirm=false">Giữ lại nhóm</button><button type="button" class="purchase-btn purchase-btn-primary" :disabled="busy||!canCancel" @click="cancelGroup">{{busy?'Đang hủy…':'Xác nhận hủy'}}</button></footer>
</dialog><ol v-if="group.isMember&&group.status!=='CANCELLED'" class="group-connected-steps" aria-label="Tiến trình đặt nhóm"><li v-for="(label,index) in ['Giỏ hàng nhóm','Thanh toán','Theo dõi đơn']" :key="label" :data-complete="index+1<viewStep" :aria-current="viewStep===index+1?'step':undefined"><button type="button" :disabled="index===2||busy||group.checkoutInProgress||group.status==='ORDERED'||(index===1&&(!group.isOwner||group.status!=='LOCKED'))" @click="reviewingCart=index===0"><span class="group-step-number"><Check v-if="index+1<viewStep" :size="15"/><template v-else>{{index+1}}</template></span><span>{{label}}</span></button></li></ol>
        <section v-if="group.status==='OPEN'||!synchronized" class="group-order-status">
          <div><span class="group-order-state" :data-status="group.status">{{ statusLabel }}</span><p v-if="isOpen"><Clock3 :size="16"/> Còn thời gian chọn món: <strong>{{ remainingLabel }}</strong></p><p v-else-if="group.status==='LOCKED'">{{group.isOwner?"Sẵn sàng đặt hàng":"Chờ chủ nhóm đặt hàng"}}</p></div>
          <div class="group-utility-actions">
            <span v-if="!synchronized" role="status">Mất đồng bộ · đang kết nối lại</span>
            <button v-if="canEdit&&!group.isOwner" class="purchase-text-link group-leave-action" :disabled="busy" @click="groupAction('leave')">Rời nhóm</button><button v-if="isOpen" class="group-ghost-action" @click="copyInvite"><Copy :size="16"/> Sao chép link mời</button>
            <button v-if="group.isOwner&&isOpen" class="group-ghost-action" :disabled="busy||!synchronized" @click="extendGroup"><Clock3 :size="16"/> Gia hạn 30 phút</button>
          </div>
          
        </section>
        
        <section v-if="leaveConfirm&&canEdit" class="purchase-panel group-order-panel" role="group" aria-label="Xác nhận rời nhóm"><h2>Rời nhóm đặt hàng?</h2><p>Phần món của bạn sẽ bị xóa khỏi nhóm. Giỏ cá nhân không thay đổi.</p><div class="group-order-actions"><button class="purchase-btn purchase-btn-outline" :disabled="busy" @click="leaveConfirm=false">Ở lại nhóm</button><button class="purchase-btn purchase-btn-primary" :disabled="busy" @click="groupAction('leave')">Xác nhận rời nhóm</button></div></section>
        <dialog ref="readyDialog" class="group-confirm-dialog" aria-labelledby="group-ready-title" @cancel.prevent="!busy&&(readyConfirm=false)" @close="readyConfirm=false"><div class="group-confirm-icon"><Check :size="24"/></div><h2 id="group-ready-title">Xác nhận chọn xong?</h2><p>Bạn vẫn có thể sửa món khi nhóm còn mở. Khi sửa, trạng thái sẽ trở về đang chọn.</p><div class="group-confirm-summary"><span>{{myItems.reduce((n,i)=>n+i.quantity,0)}} sản phẩm của bạn</span><strong>{{formatMoney(myItems.reduce((n,i)=>n+i.quantity*i.product.price,0))}}</strong></div><div class="group-order-actions"><button autofocus class="purchase-btn purchase-btn-outline" :disabled="busy" @click="readyConfirm=false">Tiếp tục chọn</button><button class="purchase-btn purchase-btn-primary" :disabled="busy||!canEdit" @click="closeGroup">{{busy?'Đang xác nhận…':'Xác nhận chọn xong'}}</button></div></dialog><div v-show="showInvite&&isOpen" class="group-invite-link"><label for="group-invite-url">Link mời tham gia nhóm</label><input id="group-invite-url" ref="inviteInput" :value="inviteLink" readonly class="checkout-input" @focus="inviteInput?.select()"/></div>
</section>
        <section v-if="!group.isMember" class="purchase-panel group-order-join">
          <h2>{{ group.owner?.name || "Chủ nhóm" }} mời bạn tham gia</h2>
          <p>Tham gia để chọn sản phẩm. Bạn chỉ chỉnh sửa được phần sản phẩm của mình.</p>
          <button class="purchase-btn purchase-btn-primary" :disabled="busy||!synchronized||!isOpen" @click="joinGroup">Tham gia nhóm</button>
        </section>
        <template v-else>
          <section v-if="!group.isOwner&&group.status==='LOCKED'" class="purchase-panel group-order-panel" role="status"><h2>Giỏ hàng đã khóa</h2><p>{{ group.checkoutInProgress ? "Chủ nhóm đang gửi đơn hàng. Vui lòng chờ kết quả." : "Đang chờ chủ nhóm hoàn tất đặt hàng." }}</p></section><div v-if="group.isOwner&&viewStep===2" class="purchase-layout checkout25">
<form class="purchase-column" id="group-checkout-form" @submit.prevent="checkout">
<section class="purchase-panel"><div class="purchase-panel-heading checkout25-heading"><MapPin :size="23"/><div><h2>Thông tin giao hàng</h2><p>Địa chỉ nhận đơn hàng nhóm.</p></div></div>
<div v-if="savedAddresses.length" class="checkout25-field"><DopSelect label="Địa chỉ đã lưu" :model-value="addressId" :options="[{value:'',label:'Nhập địa chỉ mới'},...savedAddresses.map(a=>({value:a.id,label:a.address}))]" :disabled="busy" @change="addressId=String($event);chooseAddress()"/></div><div class="checkout25-fields"><div class="checkout25-field"><label for="group-recipient">Họ và tên *</label><input id="group-recipient" v-model="delivery.recipient" class="checkout-input" autocomplete="name" required maxlength="200" placeholder="Tên người nhận"/></div><div class="checkout25-field"><label for="group-phone">Số điện thoại *</label><input id="group-phone" v-model="delivery.phone" class="checkout-input" type="tel" autocomplete="tel" required maxlength="30" placeholder="Số điện thoại liên hệ"/></div><div class="checkout25-field full"><label for="group-address">Địa chỉ nhận hàng *</label><textarea id="group-address" v-model="delivery.address" class="checkout-input" autocomplete="street-address" required rows="3" maxlength="500" placeholder="Địa chỉ giao hàng"></textarea></div></div></section>
<section class="purchase-panel"><div class="purchase-panel-heading checkout25-heading"><Banknote :size="23"/><div><h2>Phương thức thanh toán</h2></div></div><label class="checkout25-payment"><input type="radio" checked name="group-payment" value="cod"/><Banknote :size="27"/><span><strong>Thanh toán khi nhận hàng (COD)</strong><small>Thanh toán cho đơn hàng khi nhận sản phẩm.</small></span><Check :size="20" class="checkout25-payment-check"/></label></section>
<section class="purchase-panel"><div class="purchase-panel-heading checkout25-heading"><Ticket :size="23"/><div><h2>Mã ưu đãi</h2></div></div><CheckoutVoucher :subtotal="quote?.subtotal ?? groupTotal" :applied-code="quote ? normalizeVoucher(voucher) : ''" :disabled="busy||!synchronized" @choose="chooseGroupVoucher"/><div class="checkout25-voucher"><input v-model="voucher" @input="quote=null" @keydown.enter.prevent="previewQuote" :disabled="busy" class="checkout-input" maxlength="50" placeholder="Nhập mã ưu đãi" aria-label="Mã ưu đãi"/><button type="button" class="purchase-btn purchase-btn-outline" :disabled="busy||!synchronized" @click="previewQuote">Áp dụng</button></div><div v-if="voucher" class="checkout25-voucher-status"><span>{{quote ? "Đã áp dụng "+normalizeVoucher(voucher) : "Mã chưa được xác nhận"}}</span><button type="button" class="purchase-text-link" :disabled="busy||!synchronized" @click="chooseGroupVoucher('')">Xóa mã</button></div></section></form>
<aside class="purchase-panel purchase-summary"><div class="purchase-panel-heading checkout25-heading"><ShoppingBag :size="23"/><div><h2>Đơn hàng nhóm</h2><p>{{groupQuantity}} sản phẩm · {{group.members.length}} thành viên</p></div></div><div class="checkout25-order-list"><div v-for="item in group.items" :key="item.id" class="checkout25-order-item"><div class="checkout25-order-image"><CatalogProductArtwork :product="item.product"/><span>{{item.quantity}}</span></div><div class="checkout25-order-copy"><strong>{{item.product.name}}</strong><small>× {{item.quantity}}</small></div><strong class="checkout25-order-price">{{formatMoney(item.quantity*item.product.price)}}</strong></div></div>
<CheckoutSummary v-if="quote" :subtotal="quote.subtotal" :shipping-fee="quote.shippingFee" :shipping-discount="quote.shippingDiscount" :coupon-discount="quote.merchandiseDiscount" :coupon-code="voucher||'ưu đãi'" :grand-total="quote.total" total-label="Tổng thanh toán"/>
<template v-else><div class="purchase-estimate"><span>Tạm tính</span><strong>{{formatMoney(groupTotal)}}</strong></div><button type="button" class="purchase-btn purchase-btn-outline" :disabled="busy||!synchronized" @click="previewQuote">{{busy?"Đang kiểm tra…":"Kiểm tra tổng tiền"}}</button></template><p v-if="failure" class="checkout25-error" role="alert">{{failure}}</p><button class="purchase-btn purchase-btn-primary group-submit" type="submit" form="group-checkout-form" :disabled="busy||!quote||group.checkoutInProgress||!synchronized">{{busy?"Đang xử lý…":"Xác nhận đặt hàng"}}</button><button type="button" class="purchase-text-link" :disabled="busy||group.checkoutInProgress" @click="reviewingCart=true"><ArrowLeft :size="16"/> Quay lại giỏ hàng</button></aside></div>
<template v-if="viewStep===1"><section class="purchase-panel group-order-panel group-own-cart">
            <div class="group-own-heading"><div class="purchase-panel-heading"><h2><ShoppingBag :size="20"/> Giỏ hàng của bạn</h2><p>Phần món của bạn trong đơn nhóm</p></div><RouterLink v-if="canEdit" :to="{name:'catalog'}" class="purchase-btn purchase-btn-outline" @click="group && rememberGroup(group,true);setShoppingMode('group')"><Plus :size="17"/> Thêm món</RouterLink></div>
            <div v-for="member in orderedMembers.filter(m=>m.isMe)" :key="member.id" class="group-order-member group-own-member">
              <div class="group-order-member-head"><div class="group-member-identity"><span class="group-member-avatar" aria-hidden="true">{{ displayMemberName(member.customer.name).slice(0,1).toUpperCase() }}</span><strong>{{ displayMemberName(member.customer.name) }} <span v-if="member.customerId===group.ownerId" class="group-role">Chủ nhóm</span><span v-if="member.isMe" class="group-role group-role-me">Bạn</span><span class="group-role" :class="{'group-role-ready':member.readyAt}">{{ member.readyAt ? "Đã sẵn sàng" : "Đang chọn" }}</span></strong></div><small>{{ formatMoney(member.items.reduce((sum,i)=>sum+i.quantity*i.product.price,0)) }}</small></div>
              <div v-if="member.items.length" class="group-order-lines">
                <div v-for="item in member.items" :key="item.id" class="group-order-line">
                  <div class="group-item-identity"><div class="group-order-photo"><CatalogProductArtwork :product="item.product"/></div><div class="group-item-copy"><strong>{{ item.product.name }}</strong><small>{{ formatMoney(item.product.price) }} · SL {{ item.quantity }}</small></div></div>
                  <div><strong>{{ formatMoney(item.quantity*item.product.price) }}</strong><template v-if="canEdit&&member.isMe"><button type="button" :aria-label="'Giảm số lượng '+item.product.name" @click="setQuantity(item.productId,item.quantity-1)" :disabled="busy">−</button><button type="button" :aria-label="'Tăng số lượng '+item.product.name" @click="setQuantity(item.productId,item.quantity+1)" :disabled="busy">+</button></template></div>
                </div>
              </div>
              <p v-else class="purchase-note">Chưa chọn sản phẩm.</p>
            </div>
          <div v-if="canEdit" class="group-own-actions"><button v-if="!myMember?.readyAt" class="purchase-btn purchase-btn-primary" :disabled="busy" @click="closeGroup"><Check :size="16"/> Xác nhận chọn xong</button><span v-else class="group-ready-label"><Check :size="16"/> Đã xác nhận</span></div></section>
          <section class="purchase-panel group-order-panel">
            <div class="purchase-panel-heading"><h2><UsersRound :size="20"/> Giỏ hàng đồng nghiệp</h2><p>{{ readyCount }}/{{ group.members?.length||0 }} đã chốt · {{ groupQuantity }} sản phẩm · {{ realtime ? "Đồng bộ trực tiếp" : "Đồng bộ định kỳ" }}</p></div>
            <div class="group-ready-progress" role="progressbar" aria-label="Thành viên đã sẵn sàng" :aria-valuenow="readyCount" :aria-valuemax="group.members.length" :aria-valuemin="0"><span :style="{width:readyProgress+'%'}"></span></div>
            <button v-if="group.members.length>1" class="purchase-text-link group-member-toggle" :aria-expanded="showMembers" @click="showMembers=!showMembers">{{showMembers?'Thu gọn danh sách':'Xem '+(group.members.length-1)+' đồng nghiệp'}}</button>

            <div v-for="member in orderedMembers.filter(m=>!m.isMe)" v-show="showMembers" :key="member.id" class="group-order-member">
              <div class="group-order-member-head"><div class="group-member-identity"><span class="group-member-avatar" aria-hidden="true">{{ displayMemberName(member.customer.name).slice(0,1).toUpperCase() }}</span><strong>{{ displayMemberName(member.customer.name) }} <span v-if="member.customerId===group.ownerId" class="group-role">Chủ nhóm</span><span v-if="member.isMe" class="group-role group-role-me">Bạn</span><span class="group-role" :class="{'group-role-ready':member.readyAt}">{{ member.readyAt ? "Đã sẵn sàng" : "Đang chọn" }}</span></strong></div><small>{{ formatMoney(member.items.reduce((sum,i)=>sum+i.quantity*i.product.price,0)) }}</small></div>
              <div v-if="member.items.length" class="product-grid commerce-shelf-grid group-peer-products">
                <article v-for="item in member.items" :key="item.id" class="product-card commerce-product-card group-peer-product">
                  <div class="commerce-card-visual">
                    <RouterLink class="product-media" :to="{name:'pdp',query:{id:item.productId}}" :aria-label="'Xem '+item.product.name">
                      <CatalogProductArtwork class="product-img" :product="item.product"/>
                    </RouterLink>
                    <span class="commerce218-card-status" data-in-cart="true">SL: {{item.quantity}}</span>
                  </div>
                  <div class="commerce-card-copy"><RouterLink class="product-title" :to="{name:'pdp',query:{id:item.productId}}">{{item.product.name}}</RouterLink></div>
                  <div class="product-bottom"><span class="price-now">{{formatMoney(item.product.price)}}</span><RouterLink class="purchase-text-link" :to="{name:'pdp',query:{id:item.productId}}">Xem</RouterLink></div>
                </article>
              </div>
              <p v-else class="purchase-note">Chưa chọn sản phẩm.</p>
            </div>
            <div class="group-order-total"><span>Tổng đơn nhóm</span><strong>{{ formatMoney(group.order?.subtotal??groupTotal) }}</strong></div><div v-if="canEdit&&group.isOwner" class="group-checkout-footer"><span>{{readyCount}}/{{group.members.length}} thành viên đã xác nhận</span><button class="purchase-btn purchase-btn-primary" :disabled="busy||readyCount!==group.members.length||!myMember?.readyAt||!groupQuantity" @click="reviewingCart=false;groupAction('close')">Tiếp tục thanh toán</button></div>
          </section>
          <div v-if="group.isOwner&&group.status==='LOCKED'" class="group-order-actions"><button class="purchase-btn purchase-btn-outline" :disabled="busy||group.checkoutInProgress||!synchronized" @click="reopenGroup">Mở khóa để sửa món</button><button class="purchase-btn purchase-btn-primary" :disabled="busy||group.checkoutInProgress" @click="reviewingCart=false">Tiếp tục thanh toán</button></div><section v-if="reopenConfirm" class="purchase-panel"><p>Mở khóa sẽ yêu cầu tất cả thành viên xác nhận lại món và gia hạn tối thiểu 30 phút.</p><div class="group-order-actions"><button class="purchase-btn purchase-btn-outline" @click="reopenConfirm=false">Hủy</button><button class="purchase-btn purchase-btn-primary" :disabled="busy" @click="reopenGroup">Xác nhận mở khóa</button></div></section></template><section v-if="group.status==='ORDERED'" class="purchase-panel group-order-panel group-tracking">
  <div class="group-tracking-head"><div><span class="group-tracking-kicker">THÔNG TIN ĐƠN NHÓM</span><h2>{{group.order?.status==='cancelled'?'Đơn nhóm đã hủy':'Đơn nhóm đã được đặt thành công'}}</h2><p class="group-tracking-id">Mã đơn: <strong>{{group.orderId}}</strong></p></div><span v-if="group.order" class="group-tracking-badge" :data-status="group.order.status" role="status">{{fulfillmentLabels[group.order.status]||group.order.status}}</span></div>
  <template v-if="group.order"><div class="group-tracking-grid"><div class="group-tracking-progress"><h3>Tiến trình giao hàng</h3><p v-if="fulfillmentIndex>=0" class="group-tracking-description">{{fulfillmentLabels[group.order.status]}}</p><ol v-if="fulfillmentIndex>=0" class="group-tracking-steps" aria-label="Tiến trình giao hàng"><li v-for="(step,index) in fulfillmentSteps" :key="step" :data-done="index<fulfillmentIndex" :aria-current="index===fulfillmentIndex?'step':undefined"><span>{{index<fulfillmentIndex?'✓':index+1}}</span><strong>{{fulfillmentLabels[step]}}</strong></li></ol><p v-else-if="group.order.status==='cancelled'" role="alert">Đơn hàng đã bị hủy.</p></div><div class="group-tracking-payment"><h3>Chi tiết thanh toán</h3><div class="group-order-quote-lines"><div><span>Tạm tính</span><strong>{{formatMoney(group.order.subtotal)}}</strong></div><div><span>Phí giao hàng</span><strong>{{formatMoney(group.order.shippingFee)}}</strong></div><div v-if="group.order.merchandiseDiscount"><span>Ưu đãi sản phẩm</span><strong>-{{formatMoney(group.order.merchandiseDiscount)}}</strong></div><div v-if="group.order.shippingDiscount"><span>Ưu đãi vận chuyển</span><strong>-{{formatMoney(group.order.shippingDiscount)}}</strong></div></div><div class="group-order-total"><span>Tổng thanh toán COD</span><strong>{{formatMoney(group.order.total)}}</strong></div></div></div></template><p v-else class="group-tracking-description">Đang cập nhật thông tin đơn hàng.</p>
  <footer v-if="group.isOwner" class="group-tracking-footer"><RouterLink to="/orders" class="purchase-btn purchase-btn-outline">Xem đơn hàng <ArrowRight :size="16" aria-hidden="true"/></RouterLink></footer>
</section>
          <section v-if="group.status==='CANCELLED'" class="purchase-panel group-order-panel" role="status"><h2>Đơn nhóm đã hủy</h2><p>Chủ nhóm đã kết thúc phiên đặt món. Không có đơn hàng được tạo.</p><RouterLink to="/products" class="purchase-btn purchase-btn-primary">Tiếp tục mua sắm</RouterLink></section><section v-if="group.status==='EXPIRED'" class="purchase-panel group-order-panel"><h2>Nhóm đã hết thời gian</h2><p>Nhóm đã tự khóa, không tự động tạo đơn. Liên hệ chủ nhóm để tạo phiên mới.</p></section>
        </template>
      </template>
      <p v-if="failure&&group" class="checkout25-error" role="alert">{{ failure }}</p>
    </div>
  </main>
</template>

<style scoped>
.group-order-page{padding-bottom:48px}.group-order-heading{padding:var(--space-4) 0 var(--commerce-section-gap)}.group-order-heading h1{margin:14px 0 6px;font-size:var(--commerce-title-size);font-weight:750;color:var(--ink,var(--commerce-ink))}.group-order-heading p{margin:0;color:var(--muted,var(--commerce-muted))}.group-order-kicker{display:flex;align-items:center;gap:7px;margin-top:18px;color:var(--brand,var(--commerce-action));font-size:12px;font-weight:800;letter-spacing:.08em}.group-order-panel,.group-order-status,.group-order-join{padding:20px;margin-bottom:14px}.group-order-status{display:flex;justify-content:space-between;align-items:center;gap:16px}.group-order-state{display:inline-flex;padding:6px 10px;border-radius:999px;background:var(--commerce-success-bg);color:var(--commerce-success);font-size:12px;font-weight:800}.group-order-state[data-status="LOCKED"]{background:var(--commerce-status-warning-bg);color:var(--commerce-status-warning)}.group-order-state[data-status="ORDERED"]{background:var(--commerce-status-info-bg);color:var(--commerce-status-info)}.group-order-state[data-status="EXPIRED"]{background:var(--commerce-disabled-bg);color:var(--commerce-disabled-ink)}.group-order-status p{display:flex;align-items:center;gap:7px;margin:8px 0 0;color:var(--muted,var(--commerce-muted))}.group-order-actions{display:flex;flex-wrap:wrap;gap:8px}.group-order-add-row{display:flex;gap:10px}.group-order-add-row select{flex:1;min-width:0}.group-order-member{padding:14px 0;border-top:1px solid var(--line,#e8e8e8)}.group-order-member-head,.group-order-line,.group-order-total{display:flex;justify-content:space-between;align-items:center;gap:12px}.group-order-member-head strong span{font-size:12px;color:var(--muted,var(--commerce-muted));font-weight:500}.group-order-member-head small{font-weight:800}.group-order-lines{margin-top:8px}.group-order-line{padding:7px 0;color:var(--muted,var(--commerce-muted))}.group-order-line>div{display:flex;align-items:center;gap:8px}.group-order-line button{width:28px;height:28px;border:1px solid var(--line,#ddd);border-radius:8px;background:transparent}.group-order-total{padding-top:14px;margin-top:12px;border-top:1px solid var(--line,#ddd);font-weight:800}.group-order-total strong{font-size:20px;color:var(--brand,#d93636)}.group-order-checkout{display:grid;gap:12px}.group-order-checkout label{display:grid;gap:6px;font-size:13px;font-weight:700}.group-order-checkout .purchase-btn{justify-self:start}@media(max-width:640px){.group-order-status{align-items:flex-start;flex-direction:column}.group-order-actions{width:100%}.group-order-actions button{flex:1}.group-order-add-row{flex-direction:column}.group-order-add-row button{width:100%}.group-order-panel,.group-order-status,.group-order-join{padding:15px}}

.group-order-page{--group-ink:var(--commerce-ink);--group-muted:var(--commerce-muted);--group-red:var(--commerce-action);--group-line:var(--commerce-line);color:var(--group-ink);background:var(--commerce-canvas)}

.group-order-heading{padding:28px 0 22px}.group-order-heading h1{color:var(--group-ink);overflow-wrap:anywhere}.group-order-heading p,.group-order-page .purchase-panel-heading p,.group-order-page .purchase-note,.group-order-status p{color:var(--group-muted)}
.group-order-kicker,.group-order-page .purchase-text-link{color:var(--group-red)}
.group-order-page .purchase-panel{background:var(--commerce-paper);color:var(--group-ink);border:1px solid var(--group-line);border-radius:18px;box-shadow:0 3px 12px transparent}
.group-order-page h2,.group-order-page .purchase-panel-heading h2{color:var(--group-ink);font-size:var(--commerce-panel-heading-size);font-weight:750}
.group-order-status{background:var(--commerce-neutral)!important}.group-order-status p strong{font-variant-numeric:tabular-nums;color:var(--group-ink)}
.group-order-page .purchase-btn{min-height:44px;display:inline-flex;align-items:center;justify-content:center;gap:8px;border-radius:999px;font-weight:750}
.group-order-page .purchase-btn-primary{background:var(--group-red);color:var(--commerce-paper);border:1px solid var(--commerce-action)}
.group-order-page .purchase-btn-outline{background:var(--commerce-paper);color:var(--group-ink);border:1px solid var(--commerce-field-line)}
.group-order-page button:disabled{opacity:.55;cursor:not-allowed}
.group-order-page :is(.checkout-input,.checkout-select){background:var(--commerce-paper);color:var(--group-ink);border:1px solid var(--commerce-field-line);border-radius:10px;min-height:44px}
.group-order-page :is(button,a,input,select,textarea):focus-visible{outline:2px solid var(--commerce-action);outline-offset:3px}
.group-order-member{border:1px solid var(--group-line);border-radius:14px;padding:14px;margin:12px 0;background:var(--commerce-paper)}
.group-order-member-head{padding-bottom:10px;border-bottom:1px solid var(--commerce-line)}.group-member-identity{display:flex;align-items:center;gap:10px;min-width:0}.group-member-identity strong{overflow-wrap:anywhere}
.group-member-avatar{display:grid;place-items:center;flex:0 0 36px;height:36px;border-radius:50%;background:var(--commerce-action-soft);color:var(--commerce-action);font-weight:800}
.group-order-member-head .group-role{display:inline-block;padding:3px 7px;margin:2px 3px;border-radius:999px;background:var(--commerce-action-soft);color:var(--commerce-action);font-weight:750;font-size:11px}.group-order-member-head .group-role-me{background:var(--commerce-status-info-bg);color:var(--commerce-status-info)}
.group-order-member-head small,.group-order-line strong{color:var(--group-ink);font-variant-numeric:tabular-nums}
.group-order-line{padding:10px 0;border-bottom:1px solid var(--commerce-line)}.group-order-line:last-child{border:0}
.group-order-line .group-item-identity{display:flex;align-items:center;gap:12px;min-width:0;flex:1}
.group-order-photo{width:64px;height:64px;flex:0 0 64px;border-radius:10px;background:var(--commerce-neutral);border:1px solid var(--commerce-line);overflow:hidden;display:grid;place-items:center}
.group-order-photo img{width:100%;height:100%;object-fit:contain;padding:4px}
.group-item-copy{display:grid;gap:4px;min-width:0}.group-item-copy strong{font-size:14px;overflow-wrap:anywhere}.group-item-copy small{color:var(--group-muted);font-size:12px}
.group-order-line button{width:36px;height:36px;color:var(--group-ink);background:var(--commerce-paper);border-color:var(--commerce-field-line);font-weight:800}
.group-order-total{background:var(--commerce-neutral);padding:14px;border:0;border-radius:12px;color:var(--group-ink)}.group-order-total strong{color:var(--group-red)}
@media(max-width:640px){.group-order-heading{padding:18px 0}.group-order-member{padding:10px}.group-order-line{flex-wrap:wrap;gap:8px}.group-order-line>div:last-child{margin-left:auto}.group-order-photo{width:52px;height:52px;flex-basis:52px}.group-order-add-row .group-order-photo{flex-basis:auto}.group-order-actions button{flex:1 1 140px}.group-order-member-head{align-items:flex-start}.group-order-page .purchase-btn{white-space:normal}}
.group-invite-link{display:grid;gap:6px;margin:0 0 14px;padding:12px 16px;background:var(--commerce-paper);border:1px solid var(--commerce-line);border-radius:12px;color:var(--commerce-ink)}.group-invite-link label{font-size:13px;font-weight:700}.group-invite-link input{width:100%;min-width:0;box-sizing:border-box;font-size:14px}
.group-order-quote-breakdown{display:grid;gap:10px}.group-order-quote-lines{display:grid;gap:8px}.group-order-quote-lines>div,.group-order-quote-final{display:flex;justify-content:space-between;align-items:center;gap:12px}.group-order-quote-lines>div{font-size:13px;color:var(--group-muted)}.group-order-quote-lines strong{font-size:13px;color:var(--group-ink)}.group-order-quote-final{padding-top:10px;border-top:1px solid var(--commerce-line);font-weight:800}.group-order-quote-final strong{font-size:20px;color:var(--group-red)}

.group-phase4-steps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;list-style:none;padding:0;margin:0 0 var(--commerce-section-gap)}
.group-phase4-steps li{padding:10px 6px;text-align:center;font-size:12px;font-weight:650;border:1px solid var(--commerce-line);border-radius:10px;color:var(--commerce-muted);background:var(--commerce-paper)}
.group-phase4-steps li[aria-current="step"]{border-color:var(--commerce-action);color:var(--commerce-action);background:var(--commerce-action-soft)}
.group-order-page .purchase-panel{padding:var(--commerce-panel-padding);border-radius:var(--commerce-panel-radius)}
.group-order-heading{padding:var(--space-4) 0 var(--commerce-section-gap)}
.group-order-member-head .group-role-ready{background:var(--commerce-success-bg);color:var(--commerce-success)}
.group-order-checkout input,.group-order-checkout textarea{width:100%;min-width:0;box-sizing:border-box}
.group-order-line button:not(:disabled):hover{border-color:var(--commerce-action);color:var(--commerce-action)}
@media(max-width:640px){.group-order-line button{width:44px;height:44px}.group-order-checkout .purchase-btn{justify-self:stretch}.group-phase4-steps li{font-size:11px;padding:8px 3px}.group-order-total{flex-wrap:wrap}}
.group-ready-progress{height:6px;border-radius:999px;background:var(--commerce-line);overflow:hidden;margin:12px 0}.group-ready-progress span{display:block;height:100%;background:var(--commerce-success);transition:width .2s ease}.group-member-toggle,.group-invite-toggle,.group-leave-row button{min-height:44px;background:none;border:0;cursor:pointer}.group-leave-row{text-align:right;margin-bottom:8px}.group-leave-row button{color:var(--commerce-muted)}@media(prefers-reduced-motion:reduce){.group-ready-progress span{transition:none}}
.group-order-page .group-own-cart{border:1px solid var(--commerce-action);background:var(--commerce-paper)}
.group-own-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px}
.group-own-heading .purchase-panel-heading{margin:0;min-width:0}
.group-own-heading .purchase-btn{flex-shrink:0;min-height:44px}
.group-order-page .group-own-member{margin:0;border-color:var(--commerce-action);background:var(--commerce-action-soft)}
.group-order-page .group-own-member .group-order-member-head>small{color:var(--commerce-action);font-size:16px;font-variant-numeric:tabular-nums}
.group-order-page .group-member-identity{min-width:0;flex:1}
.group-order-page .group-member-identity strong{overflow-wrap:anywhere;line-height:1.5}
.group-order-page .group-order-line>div:last-child{flex-shrink:0;font-variant-numeric:tabular-nums}
.group-order-page .group-order-member-head>small{white-space:nowrap}
@media(max-width:480px){.group-own-heading{align-items:flex-start;flex-wrap:wrap}.group-own-heading .purchase-btn{width:100%}.group-order-page .group-own-member .group-order-line>div:last-child{margin-left:auto}}
.group-order-page .group-order-checkout{grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);align-items:start;gap:16px}
.group-delivery-fields{min-width:0;display:grid;gap:12px;grid-column:1}
.group-voucher{display:flex;align-items:end;gap:8px}.group-voucher label{flex:1;min-width:0}
.group-payment-summary{grid-column:2;grid-row:1/span 2;min-width:0}
.group-payment-summary .group-order-quote-breakdown{margin:0;width:100%;box-sizing:border-box;align-items:stretch}
.group-payment-summary .group-order-quote-lines,.group-payment-summary .group-order-quote-final{width:100%;min-width:0}
.group-payment-summary .group-order-quote-final{flex-wrap:wrap}
.group-submit{grid-column:1/-1;justify-self:stretch!important}
.group-order-page .group-order-heading{padding-block:12px 16px}.group-order-page .group-order-kicker{margin-top:10px}
@media(max-width:767px){.group-order-page .group-order-checkout{grid-template-columns:minmax(0,1fr)}.group-payment-summary{grid-column:1;grid-row:auto}.group-voucher{flex-wrap:wrap}.group-voucher label{flex-basis:100%}}
.group-fulfillment{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;list-style:none;padding:0;margin:16px 0}.group-fulfillment li{display:grid;justify-items:center;text-align:center;gap:6px;font-size:12px;color:var(--commerce-muted);border-top:3px solid var(--commerce-line);padding-top:8px}.group-fulfillment li[data-done=true]{border-color:var(--commerce-success);color:var(--commerce-success)}.group-fulfillment li[aria-current=step]{font-weight:750}.group-fulfillment li span{font-variant-numeric:tabular-nums}.group-payment-summary h3{margin:0 0 10px;font-size:16px}
.group-phase4-steps{grid-template-columns:repeat(3,minmax(0,1fr))}.group-phase4-steps li{padding:0;display:grid;place-items:center;min-height:44px}.group-phase4-steps button{width:100%;min-height:44px;border:0;background:none;color:inherit;font:inherit;cursor:pointer}.group-phase4-steps button:disabled{cursor:default}.group-order-page .purchase-summary .group-submit{width:100%;margin-block:12px}.group-order-page .checkout25-heading>div{flex:1;min-width:0}
.group-heading-nav,.group-context-tools{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.group-heading-nav{justify-content:space-between}.group-context-tools{font-size:12px;margin:0 0 8px;color:var(--group-muted)}.group-context-tools button{min-height:44px;background:none;border:0}.group-context-tools button:last-child{margin-left:auto}.group-order-page .group-order-status{padding:12px 16px;margin-bottom:4px}.group-order-page .group-own-member{border:0;background:var(--commerce-paper);padding:8px 0}.group-order-page .group-order-photo{width:52px;height:52px;flex-basis:52px}.group-order-page .group-invite-toggle{min-height:36px}.group-confirm-dialog{width:min(440px,calc(100% - 32px));max-height:calc(100% - 32px);overflow:auto;box-sizing:border-box;border:1px solid var(--commerce-line);border-radius:18px;padding:24px;background:var(--commerce-paper);color:var(--commerce-ink);margin:auto}.group-confirm-dialog::backdrop{background:rgba(0,0,0,.48)}.group-confirm-dialog h2{margin:12px 0 8px}.group-confirm-dialog p{font-size:14px;line-height:1.55}.group-confirm-icon{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:var(--commerce-action-soft);color:var(--commerce-action)}.group-confirm-summary{display:flex;justify-content:space-between;gap:12px;padding:12px;background:var(--commerce-neutral);border-radius:10px;margin:16px 0}.group-confirm-dialog .group-order-actions{display:flex;gap:8px;flex-wrap:wrap}.group-confirm-dialog .group-order-actions button{flex:1;min-width:120px}.group-confirm-dialog[open]{animation:group-dialog-in .16s ease-out}@keyframes group-dialog-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}@media(prefers-reduced-motion:reduce){.group-confirm-dialog[open]{animation:none}}
.group-order-page .group-order-status{background:var(--commerce-paper)!important;border-color:var(--commerce-line);padding:12px 16px}.group-order-page .group-order-panel{margin-bottom:12px}.group-order-page .group-context-tools{margin:0;gap:8px 12px}.group-order-page .group-own-cart{border-color:var(--commerce-line);border-inline-start:3px solid var(--commerce-action)}.group-order-page .group-own-heading{margin-bottom:4px}.group-order-page .group-phase4-steps{margin-bottom:12px}.group-order-page .group-order-state{padding:4px 8px}.group-order-page .group-order-status p{margin-top:4px}.group-order-page .group-heading-nav{justify-content:flex-end}.group-order-page .group-order-line{padding-block:8px}
.group-header-card{padding:20px 24px;margin-bottom:16px;min-width:0}.group-header-card .purchase-heading{margin:0 0 16px;padding:0}.group-header-card .group-order-status{border:0;border-top:1px solid var(--commerce-line);border-radius:0;margin:0;padding:12px 0 0;background:transparent!important}.group-connected-steps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));list-style:none;padding:0;margin:0 0 12px;gap:0}.group-connected-steps li{position:relative;min-width:0;color:var(--commerce-muted)}.group-connected-steps li:not(:last-child)::after{content:"";position:absolute;top:16px;left:calc(50% + 20px);right:calc(-50% + 20px);height:2px;background:var(--commerce-line);pointer-events:none}.group-connected-steps li[data-complete=true]::after{background:var(--commerce-action)}.group-connected-steps button{display:grid;justify-items:center;gap:6px;width:100%;min-height:56px;padding:0 4px;border:0;background:none;color:inherit;font:inherit;font-size:13px;cursor:pointer;text-align:center}.group-connected-steps button:disabled{cursor:default}.group-step-number{display:grid;place-items:center;width:32px;height:32px;border:1px solid var(--commerce-line);border-radius:50%;background:var(--commerce-paper);font-weight:700}.group-connected-steps li[aria-current=step],.group-connected-steps li[data-complete=true]{color:var(--commerce-action);font-weight:700}.group-connected-steps li[aria-current=step] .group-step-number,.group-connected-steps li[data-complete=true] .group-step-number{background:var(--commerce-action);color:var(--commerce-paper);border-color:var(--commerce-action)}.group-header-card .group-invite-toggle{margin-top:4px}.group-leave-action{min-height:44px}@media(max-width:640px){.group-header-card{padding:14px}.group-connected-steps button{font-size:11px}.group-header-card .group-order-status{padding:12px 0 0}.group-header-card .group-order-actions{width:100%}}
.group-peer-products{padding-top:12px}.group-peer-product{min-width:0}.group-peer-product .purchase-text-link{white-space:nowrap}.group-peer-product .product-media:focus-visible,.group-peer-product .product-title:focus-visible{outline:2px solid var(--commerce-focus);outline-offset:2px}
.group-header-card .group-heading-nav{justify-content:flex-end;gap:8px 16px}.group-nav-link,.group-ghost-action{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:40px;padding:6px 8px;color:var(--commerce-ink);background:transparent;border:0;border-radius:8px;text-decoration:none;font:inherit;font-size:13px;font-weight:600;cursor:pointer}.group-nav-link:hover,.group-ghost-action:hover{background:var(--primary-soft);color:var(--commerce-action)}.group-more{position:relative}.group-more summary{display:grid;place-items:center;width:40px;height:40px;border:1px solid var(--commerce-line);border-radius:8px;cursor:pointer;list-style:none;font-size:24px;line-height:1}.group-more summary::-webkit-details-marker{display:none}.group-more-panel{position:absolute;right:0;top:calc(100% + 6px);z-index:40;min-width:160px;padding:6px;background:var(--commerce-paper);border:1px solid var(--commerce-line);border-radius:10px;box-shadow:var(--shadow-float)}.group-more-panel button{width:100%;min-height:40px;text-align:left;border:0;background:transparent;color:var(--error);border-radius:6px;padding:8px;cursor:pointer}.group-more-panel button:hover{background:var(--error-soft)}.group-header-card .group-order-status{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px 16px}.group-utility-actions,.group-main-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap}.group-main-actions{grid-column:1/-1;border-top:1px solid var(--commerce-line);padding-top:12px;margin-top:4px}.group-main-actions .purchase-btn{border-radius:var(--commerce-control-radius);min-height:44px}.group-main-actions .purchase-btn-primary{background:var(--primary);border-color:var(--primary)}.group-main-actions .group-secondary-action{border-color:var(--commerce-line);color:var(--commerce-ink)}@media(max-width:640px){.group-header-card .group-order-status{grid-template-columns:1fr}.group-utility-actions{justify-content:flex-start}.group-main-actions .purchase-btn{flex:1 1 150px}.group-header-card .group-heading-nav{justify-content:flex-start}}
.group-cancel-action{min-height:40px;padding:6px 10px;border:0;background:transparent;color:var(--error);font:inherit;font-size:13px;font-weight:600;border-radius:8px;cursor:pointer}.group-cancel-action:hover:not(:disabled){background:var(--error-soft)}.group-cancel-action:disabled{opacity:.5;cursor:not-allowed}.group-own-actions,.group-checkout-footer{display:flex;align-items:center;justify-content:flex-end;gap:12px;flex-wrap:wrap;padding-top:12px;margin-top:12px;border-top:1px solid var(--commerce-line)}.group-checkout-footer{justify-content:space-between}.group-checkout-footer>span{font-size:13px;color:var(--commerce-muted)}.group-ready-label{display:inline-flex;align-items:center;gap:6px;color:var(--commerce-success);font-size:13px;font-weight:600}.group-own-actions .purchase-btn,.group-checkout-footer .purchase-btn{border-radius:var(--commerce-control-radius)}@media(max-width:640px){.group-checkout-footer .purchase-btn{width:100%}}
.group-confirm-dialog.group-cancel-dialog{box-sizing:border-box;width:min(460px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow:auto;padding:24px;border:1px solid var(--commerce-line);border-radius:16px;background:var(--commerce-paper);color:var(--commerce-ink)}.group-dialog-top{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:18px}.group-dialog-warning{display:grid;place-items:center;width:44px;height:44px;border-radius:12px;background:color-mix(in srgb,var(--primary) 10%,var(--commerce-paper));color:var(--primary)}.group-dialog-dismiss{display:grid;place-items:center;width:36px;height:36px;border:0;border-radius:8px;background:transparent;color:var(--commerce-muted);cursor:pointer}.group-dialog-dismiss:hover{background:var(--commerce-neutral)}.group-dialog-copy h2{font-size:20px;line-height:1.3;margin:0 0 8px}.group-dialog-copy p{font-size:14px;line-height:1.6;margin:0;color:var(--commerce-muted)}.group-dialog-impact{margin-top:20px;padding:14px 16px;background:var(--commerce-neutral);border-radius:10px;font-size:13px;line-height:1.5}.group-dialog-impact ul{list-style:none;padding:0;margin:10px 0 0;display:grid;gap:10px}.group-dialog-impact li{display:flex;align-items:flex-start;gap:10px}.group-dialog-impact svg{flex:none;margin-top:2px;color:var(--commerce-muted)}.group-dialog-footer{display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;margin-top:24px;padding-top:16px;border-top:1px solid var(--commerce-line)}.group-dialog-footer .purchase-btn{flex:0 1 auto;min-height:44px;padding:10px 16px;border-radius:8px;font-size:13px}.group-dialog-footer .purchase-btn-primary{background:var(--primary);border-color:var(--primary)}.group-dialog-error{color:var(--commerce-action);font-size:13px;margin-top:12px}@media(max-width:420px){.group-confirm-dialog.group-cancel-dialog{padding:20px}.group-dialog-footer .purchase-btn{flex:1 1 120px}}
.group-header-card .group-nav-link:hover{background:color-mix(in srgb,var(--primary) 12%,var(--commerce-paper));color:var(--commerce-action)}.group-header-card .group-nav-link:focus-visible{outline:2px solid var(--commerce-focus);outline-offset:2px}
.group-order-page .group-tracking{padding:clamp(16px,2vw,28px);display:grid;gap:24px}.group-tracking-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap;padding-bottom:20px;border-bottom:1px solid var(--commerce-line)}.group-tracking-head>div{min-width:0}.group-tracking-kicker{font-size:11px;letter-spacing:.08em;font-weight:750;color:var(--commerce-action)}.group-tracking-head h2{font-size:clamp(19px,2vw,24px);line-height:1.3;margin:8px 0}.group-tracking-id{font-size:13px;color:var(--commerce-muted);overflow-wrap:anywhere;margin:0}.group-tracking-id strong{color:var(--commerce-ink)}.group-tracking-badge{border-radius:999px;padding:7px 12px;font-size:13px;font-weight:700;background:var(--commerce-status-info-bg);color:var(--commerce-status-info)}.group-tracking-badge[data-status=cancelled]{background:var(--commerce-action-soft);color:var(--commerce-action)}.group-tracking-grid{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(280px,1fr);gap:24px;align-items:start}.group-tracking-grid h3{font-size:16px;margin:0 0 12px}.group-tracking-description{font-size:14px;color:var(--commerce-muted);margin:0 0 16px}.group-tracking-steps{list-style:none;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));padding:0;margin:24px 0;gap:0}.group-tracking-steps li{position:relative;display:grid;justify-items:center;align-content:start;gap:10px;text-align:center;font-size:12px;color:var(--commerce-muted);min-width:0}.group-tracking-steps li:not(:last-child)::after{content:"";position:absolute;top:16px;left:50%;width:100%;height:2px;background:var(--commerce-line)}.group-tracking-steps li[data-done=true]::after{background:var(--primary)}.group-tracking-steps li span{position:relative;z-index:1;display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:var(--commerce-neutral);border:1px solid var(--commerce-line);font-weight:750}.group-tracking-steps li[data-done=true] span,.group-tracking-steps li[aria-current=step] span{background:var(--primary);border-color:var(--primary);color:white}.group-tracking-steps li[aria-current=step] strong{color:var(--commerce-action)}.group-tracking-payment{padding:18px;border:1px solid var(--commerce-line);border-radius:12px;background:var(--commerce-neutral);min-width:0}.group-tracking-payment .group-order-total{background:transparent;padding:14px 0 0;margin:14px 0 0}.group-tracking-payment .group-order-total strong{color:var(--commerce-action);white-space:nowrap}.group-tracking-footer{display:flex;justify-content:flex-end;border-top:1px solid var(--commerce-line);padding-top:16px}.group-tracking-footer .purchase-btn{min-height:44px;gap:8px}@media(max-width:800px){.group-tracking-grid{grid-template-columns:1fr;gap:16px}}@media(max-width:420px){.group-tracking-steps li{font-size:11px}.group-tracking-payment{padding:14px}.group-tracking-footer .purchase-btn{width:100%}}
</style>
