<script setup lang="ts">
import { useVisibleRefresh } from "../composables/useVisibleRefresh";
import DopCheckoutPanelBody from "../components/common/DopCheckoutPanelBody";
import DopCheckoutDisclosure from "../components/common/DopCheckoutDisclosure.vue";
import DopCheckoutCard from "../components/common/DopCheckoutCard";
import DopAsyncButton from "../components/common/DopAsyncButton.vue";
import DopFormField from "../components/common/DopFormField.vue";
import { copyText } from "../../../clipboard-copy";
import { normalizeOrderStatus } from "../utils/customerOrders";
import { displayedSellerGroups, hasMatchingSellerBreakdown, nonCancelledSellerTotal, productSeller, selectedSellerVoucherCodes, type SellerOrderSummary } from "../utils/v1SellerDisplay";
import type { Product } from "../types";
import { computed, nextTick, onMounted, onUnmounted, ref, watch, watchEffect } from "vue";
import { onBeforeRouteLeave, useRoute, useRouter, RouterLink } from "vue-router";
import { Banknote, MapPin, Ticket, ArrowLeft, Check, ChevronDown, ChevronRight, Clock3, Copy, Link, LockKeyhole, ShoppingBag, UsersRound, CircleX, CircleAlert, ArrowRight, UserRoundMinus, Pencil } from "@lucide/vue";
import CatalogProductArtwork from "../components/common/CatalogProductArtwork.vue";
import { stageTone } from '@storefront-pack-tone';
import QuantitySelector from "../components/common/QuantitySelector.vue";
import SmartCartItemCard, { type SmartCartItemView } from "../components/cart/SmartCartItemCard.vue";
import DopSelect from "../components/common/DopSelect.vue";
import { normalizeCheckoutPhone, validateDelivery as validateDeliveryFields, type DeliveryErrors, type DeliveryFields } from "../utils/checkoutValidation";
import GroupStudioShell from "../components/common/GroupStudioShell.vue";
import GroupMemberAllocations from "../components/common/GroupMemberAllocations.vue";
import GroupReadyDialog from "../components/common/GroupReadyDialog.vue";
import V1ConfirmationDialog from "../components/common/V1ConfirmationDialog.vue";
import OrderTracking from "../components/common/OrderTracking.vue";
import PartnerVoucherChooser from "../components/deals/PartnerVoucherChooser.vue";
import {loadSavedVouchers,voucherWalletChanged} from "../stores/deals";
import {readGroupVoucherSelection,saveGroupVoucherSelection,clearGroupVoucherSelection} from "../stores/checkoutDraft";
import * as customer from "../services/customer";
import { shoppingReturn } from "../stores/shoppingJourney";
import { actions, reloadRemoteCart } from "../runtime/storefront";
import { formatMoney } from "../utils/formatMoney";
import { createId } from "../utils/createId";
import { groupDeliveryPhone, groupStageEntry, isGroupFinished, isGroupShoppingPage } from "../utils/groupLifecycle";
import { groupDock, type GroupDockAction } from "../stores/mobileUi";
import { forgetGroup, groupCheckoutRoom, rememberGroup, setGroupPageStreamOwner, setShoppingMode, shoppingGroupCode } from "../stores/groupShopping";
import { useCheckoutConnectivity } from "../composables/useCheckoutConnectivity";
import { isCheckoutQuote } from "../utils/checkoutResponse";
import { groupRoomBasketProjection, groupRoomLineLimit, type GroupPurchaseObservation } from "../utils/productPurchase";

type GroupItem = Omit<GroupPurchaseObservation,'mine'|'product'> & { id:string; product:NonNullable<GroupPurchaseObservation['product']> & Pick<Product,'id'|'name'|'price'|'unit'|'imagePath'|'partnerStore'|'partnerStoreId'> & {active:boolean} };
type GroupMember = { id:string; customerId:string; isMe?:boolean; readyAt?:string|null; customer:{id:string;name:string}; items:GroupItem[] };
type Group = { id:string; inviteCode:string; revision?:number; name:string; status:string; expiresAt:string; createdAt:string; ownerId:string; owner:{id:string;name:string}; isOwner:boolean; isMember:boolean; members:GroupMember[]; items:GroupItem[]; total:number; itemCount:number; orderId?:string|null; checkoutInProgress?:boolean; memberAllocations?:customer.GroupMemberAllocation[]|null; allocationSource?:string|null; order?:{id:string;status:string;total:number;subtotal:number;shippingFee:number;merchandiseDiscount:number;shippingDiscount:number;sellerOrders?:SellerOrderSummary[];items?:customer.ServerOrder["items"];combos?:customer.ServerOrder["combos"]}|null };
type Quote = customer.Quote;
const route=useRoute(),router=useRouter();
const contentsStyle = { display: 'contents' };
const reserveExtendLabels = ['Đang gia hạn…', 'Gia hạn 30 phút'];
const reserveExtendMobileLabels = ['Đang gia hạn…', 'Gia hạn'];
const reserveCopyLabels = ['Đang sao chép…', 'Đã sao chép', 'Sao chép'];
const reserveRefreshCartLabels = ['Đang làm mới…', 'Làm mới giỏ'];
const reserveJoinLabels = ['Đang tham gia…', 'Tham gia nhóm'];
const reserveQuoteLabels = ['Đang kiểm tra…', 'Kiểm tra tổng tiền'];
const reserveCheckoutLabels = ['Đang xử lý…', 'Xác nhận đặt hàng (COD)'];
const groupStage=__STOREFRONT_DESIGN__ !== 'v1';
const checkoutOnline = useCheckoutConnectivity(!groupStage);
let checkoutNetworkEpoch = 0;
const sellerCommerce=__STOREFRONT_DESIGN__ !== 'v2';
// V3 paints its own pack colour. The V1 open room uses a neutral photo frame like its personal cart.
const packTones=__STOREFRONT_DESIGN__ === 'v3';
function toGroupCartItem(item: GroupItem, stock: number, maxLimit: number): SmartCartItemView {
  return {
    id: item.id,
    productId: item.productId,
    name: item.product.name,
    product: item.product,
    unitId: item.unitId,
    unitName: item.product.unit,
    unitPrice: item.product.price,
    qty: item.quantity,
    lineTotal: item.quantity * item.product.price,
    stock,
    maxLimit,
    checked: true,
  };
}
const photoFrame=(product:{id:string;imagePath?:string|null})=>!groupStage&&(isOpen.value&&stage.value==='cart'||reviewing.value)?undefined:!packTones?contentsStyle:product.id.startsWith('combo:')?undefined:stageTone(product);
const code=computed(()=>String(route.params.code||""));
const inviteLink=computed(()=>new URL(router.resolve({name:"group-order",params:{code:code.value}}).href,window.location.origin).href);
const inviteInput=ref<HTMLInputElement|null>(null);
const group=ref<Group|null>(null),loading=ref(true),busy=ref(false),failure=ref("");
// A room read and a user mutation have distinct feedback lifetimes.
const roomLoadFailure=ref("");
const visibleFailure=computed(()=>failure.value||roomLoadFailure.value);
// Local acknowledgement is scoped to the exact room and authenticated session.
// Remote cancellation / an old invite still uses the normal read-only terminal state.
type ExitScope = { code:string; roomId:string; session:number };
const exitCompleted=ref<ExitScope|null>(null);
const localExitCompleted=computed(()=>!!exitCompleted.value && customer.connected.value &&
  exitCompleted.value.code===code.value && exitCompleted.value.roomId===group.value?.id &&
  exitCompleted.value.session===customer.sessionRevision());
const inviteUnavailable=ref(false);
const voucher=ref(""),quote=ref<Quote|null>(null);
const voucherMode=ref<"auto"|"manual"|"none">("auto");
function editVoucher(){ voucherMode.value = voucher.value.trim() ? "manual" : "none"; }
function autoVoucher(){ voucherMode.value="auto"; voucher.value=""; }
function removeVoucher(){ voucherMode.value="none"; voucher.value=""; }
const partnerVoucherError=ref<{storeId:string;message:string}|null>(null);
const partnerVoucherInput = ref<Record<string,string>>(Object.create(null));
let reviewedVoucherPayload: { code?: string; sellerVoucherCodes?: Record<string,string> } = {};
let voucherDraftRoom:{owner:string;id:string}|null=null;
// The authenticated room response proves ownership, even if profile loading is delayed.
if(!groupStage){
  watch([group,customer.connected],([room,connected])=>{
    if(!room?.isOwner||!connected){voucherDraftRoom=null;return;}
    if(!['OPEN','LOCKED'].includes(room.status)){
      clearGroupVoucherSelection(room.ownerId,room.id);voucherDraftRoom=null;return;
    }
    if(voucherDraftRoom?.id===room.id&&voucherDraftRoom.owner===room.ownerId)return;
    voucherDraftRoom=null;
    const saved=readGroupVoucherSelection(room.ownerId,room.id);
    voucherMode.value=saved?.mode??'auto';voucher.value=saved?.code??'';
    partnerVoucherInput.value=Object.assign(Object.create(null),saved?.sellers);
    voucherDraftRoom={owner:room.ownerId,id:room.id};
  },{flush:'sync'});
  watch([voucherMode,voucher,()=>Object.entries(partnerVoucherInput.value).map(([k,v])=>`${k}=${v}`).join('\0')],()=>{
    const scope=voucherDraftRoom;
    if(scope)saveGroupVoucherSelection(scope.owner,scope.id,{mode:voucherMode.value,code:voucher.value,sellers:partnerVoucherInput.value});
  },{flush:'sync'});
}


const delivery=ref({recipient:"",phone:"",address:""});
const now=ref(Date.now());
let ticker:number|undefined;
const remaining=computed(()=>Math.max(0,new Date(group.value?.expiresAt||0).getTime()-now.value));
const remainingLabel=computed(()=>{const seconds=Math.ceil(remaining.value/1000);return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");});
const isOpen=computed(()=>group.value?.status==="OPEN"&&remaining.value>0);
const inviteStatus=computed(()=>group.value?.status==="OPEN"&&!isOpen.value?"EXPIRED":group.value?.status);
const closedInviteTitle=computed(()=>({
  EXPIRED:"Lời mời đã hết hạn",LOCKED:"Nhóm đã chốt món",CANCELLED:"Nhóm đã bị hủy",ORDERED:"Nhóm đã đặt hàng",
} as Record<string,string>)[inviteStatus.value??""]??"Nhóm không nhận thêm thành viên");
const inviteHub={name:"group-orders",hash:groupStage?"":"#cart-group-order"};
// A single task-focused card for the V1 invitation and terminal room state.
// Do not restyle the active cart, checkout, or the distinct V2/V3 stages.
const focusState=computed(()=>!groupStage && !!group.value && !localExitCompleted.value
  && (!group.value.isMember || ['CANCELLED','EXPIRED'].includes(group.value.status)));
const focusHeading=ref<HTMLElement|null>(null);
const focusTitle=computed(()=>!group.value?.isMember
  ? isOpen.value ? (group.value?.owner?.name || 'Chủ nhóm')+' mời bạn tham gia' : closedInviteTitle.value
  : group.value.status==='CANCELLED' ? 'Nhóm đã hủy' : 'Nhóm đã hết giờ');
const focusCancelled=computed(()=>inviteStatus.value==='CANCELLED');
const focusDescription=computed(()=>{
  if(isOpen.value) return 'Chọn và chốt món của bạn. Trưởng nhóm đặt cho cả nhóm.';
  if(focusCancelled.value) return group.value?.isMember
    ? (group.value.isOwner?'Bạn đã hủy nhóm.':'Trưởng nhóm đã hủy nhóm.')+' Không có đơn hàng được tạo. Giỏ cá nhân vẫn giữ nguyên.'
    : 'Lời mời không còn hiệu lực. Hãy nhờ trưởng nhóm gửi lời mời mới.';
  if(inviteStatus.value==='EXPIRED' && group.value?.isMember) return 'Nhóm đã hết thời gian chọn món. Không có đơn hàng được tạo.';
  if(inviteStatus.value==='EXPIRED') return 'Lời mời không còn hiệu lực. Hãy nhờ trưởng nhóm gửi lời mời mới.';
  return 'Nhóm không nhận thêm thành viên. Hãy nhờ trưởng nhóm gửi lời mời mới.';
});
watch(inviteStatus,async (status,previous)=>{
  if(previous && status!==previous && focusState.value && !isOpen.value) {
    await nextTick();focusHeading.value?.focus();
  }
});

const finished=computed(()=>!!group.value&&isGroupFinished(group.value));
const myMember=computed(()=>group.value?.members?.find(m=>m.isMe));
const canEdit=computed(()=>synchronized.value&&isOpen.value&&!!myMember.value&&!myMember.value.readyAt);
const readyCount=computed(()=>group.value?.members?.filter(m=>m.readyAt).length||0);
const readyProgress=computed(()=>group.value?.members?.length?readyCount.value/group.value.members.length*100:0);
const readyConfirm=ref(false);
const readyPopup=__STOREFRONT_DESIGN__!=='v2';
let readyTrigger:HTMLElement|null=null;
const readyError=ref('');
const readyDialogQty=computed(()=>myMember.value?.items.reduce((n,i)=>n+i.quantity,0)??0);
const readyDialogSubtotal=computed(()=>myMember.value?.items.reduce((n,i)=>n+i.quantity*i.product.price,0)??0);
// Native dialog remains in the top layer for its short V1 leave animation.
function focusAfterReadyDialog(task:()=>void){
  void nextTick(()=>{
    const dialog=document.querySelector<HTMLDialogElement>('.group-ready-dialog[open]');
    const focus=()=>{if(!disposed&&!readyConfirm.value)task();};
    if(dialog)dialog.addEventListener('close',focus,{once:true});
    else focus();
  });
}
function dismissReadyConfirm(){
  if(busy.value)return;
  readyConfirm.value=false;readyError.value='';
  focusAfterReadyDialog(()=>{if(readyTrigger?.isConnected)readyTrigger.focus();});
}
function focusReadyState(){
  const target=group.value?.status==='LOCKED'
    ? document.querySelector<HTMLElement>(group.value.isOwner?'#group-delivery input':'#gs-locked-heading')
    : group.value?.status==='CANCELLED'||group.value?.status==='EXPIRED'
      ? document.querySelector<HTMLElement>('#gs-focus-title,#gs-terminal-heading')
      : document.querySelector<HTMLElement>('.gs-own-cart h2');
  if(target){
    if(!target.matches('input,textarea,button,a,select'))target.setAttribute('tabindex','-1');
    target.focus({preventScroll:true});
  }
}
watch([isOpen,()=>!!myMember.value,()=>myMember.value?.readyAt],([open,member,ready])=>{
  if(readyPopup&&readyConfirm.value&&(!open||!member||ready)){
    readyConfirm.value=false;readyError.value='';
    if(!busy.value)focusAfterReadyDialog(focusReadyState);
  }
});
const shell=ref<InstanceType<typeof GroupStudioShell>>();
const inviteOpen=ref(false),showCart=ref(false);
const largeScreen=matchMedia("(min-width:901px)");
const wide=ref(largeScreen.matches);
const resize=()=>{wide.value=largeScreen.matches;};
onMounted(()=>largeScreen.addEventListener("change",resize));
onUnmounted(()=>largeScreen.removeEventListener("change",resize));
const stage=computed(()=>{
  if(group.value?.status==="ORDERED")return "order";
  if(group.value?.status==="LOCKED"&&group.value.isOwner)return quote.value?"payment":"delivery";
  return "cart";
});
// V2 presentation only; the original stage still controls actions and permissions.
const stageRoom=computed(()=>groupStage&&stage.value==="cart"&&isOpen.value&&!!group.value?.isMember);
const stageFlow=computed(()=>groupStage&&!!group.value?.isMember&&(group.value.status==="LOCKED"||group.value.status==="ORDERED"));
const roomWorkspace=computed(()=>stageRoom.value||stageFlow.value);
// V1 and V3 use a read-only packing board after checkout. No stale cart
// controls, checkout stepper or hidden member accordion remains.
const placedV1=__STOREFRONT_DESIGN__==='v1';
const placedBoardWidth=computed(()=>{const n=group.value?.memberAllocations?.length??group.value?.members?.length??0;return n<=2?"1040px":n===3?"1200px":"100%";});
const placedBoard=computed(()=>__STOREFRONT_DESIGN__!=='v2' && !!group.value?.isMember && group.value.status==='ORDERED');
const ownerCartRefreshError=ref(false),ownerCartRefreshing=ref(false);
const inviteCopying=ref(false),copiedInvite=ref("");
let inviteCopyTimer: ReturnType<typeof setTimeout> | undefined;
let refreshedGroupOrder='';
async function refreshOwnerCart(){
  const g=group.value;
  if(!g?.isOwner||g.status!=='ORDERED'||ownerCartRefreshing.value||!checkoutOnline.value)return;
  ownerCartRefreshing.value=true;ownerCartRefreshError.value=false;
  try{await reloadRemoteCart();}
  catch{ownerCartRefreshError.value=true;}
  finally{ownerCartRefreshing.value=false;}
}
watch(()=>group.value?.status,(status,previous)=>{
  const g=group.value;
  if(!groupStage&&previous==='LOCKED'&&status==='OPEN'){
    quote.value=null;reviewedVoucherPayload={};
    failure.value='Nhóm đã mở lại do có món không còn khả dụng. Kiểm tra giỏ và chốt món lại.';
  }

  if(status!=='ORDERED'||!g?.isMember||!placedBoard.value)return;
  if(shoppingGroupCode.value===g.inviteCode)setShoppingMode('personal');
  if(g.isOwner && refreshedGroupOrder!==(g.orderId||g.id)){
    refreshedGroupOrder=g.orderId||g.id;
    void refreshOwnerCart();
    if(!groupStage)voucherWalletChanged();
  }
});
const placedFallbackItems=computed(()=>{
  const order=group.value?.order;
  if(!order)return [];
  const comboIds=new Set(order.combos?.map(c=>c.comboId));
  return (order.items??[]).filter(i=>!i.sourceComboId||!comboIds.has(i.sourceComboId));
});

const v1LockedHeader=computed(()=>!groupStage && !!group.value?.isMember && group.value.status==="LOCKED");
const progressStage=computed(()=>(stageFlow.value||v1LockedHeader.value)&&stage.value==="cart"?"delivery":stage.value);
const stageKicker=computed(()=>!groupStage?undefined:stageRoom.value?"PHÒNG NHÓM · BƯỚC 2":
  stageFlow.value?progressStage.value==="order"?"PHÒNG NHÓM · BƯỚC 4":"PHÒNG NHÓM · BƯỚC 3":"PHÒNG NHÓM");
const stageDescription=computed(()=>!stageFlow.value?undefined:
  progressStage.value==="order"?"Theo dõi trạng thái giao hàng của cả nhóm.":
  !group.value?.isOwner?"Giỏ nhóm đã khóa. Trưởng nhóm đặt đơn cho cả nhóm.":
  "Trưởng nhóm kiểm tra và thanh toán cho cả nhóm.");
const roomMemberDetails=ref("");
const ownBasketOpen=ref(true), peerBasketsOpen=ref<string[]>([]);
const peerBasketsOpenSet=computed(()=>new Set(peerBasketsOpen.value));
const openBasketWorkspace=computed(()=>!groupStage&&isOpen.value&&!!group.value?.isMember&&stage.value==='cart');
function togglePeer(id:string){peerBasketsOpen.value=peerBasketsOpenSet.value.has(id)?peerBasketsOpen.value.filter(x=>x!==id):[...peerBasketsOpen.value,id];}
watch([code,()=>group.value?.id,()=>myMember.value?.customerId],()=>{ownBasketOpen.value=true;peerBasketsOpen.value=[];});

watch(code,()=>{roomMemberDetails.value="";});
const memberItemCount=(member:GroupMember)=>member.items.reduce((sum,item)=>sum+item.quantity,0);
const memberItemTotal=(member:GroupMember)=>member.items.reduce((sum,item)=>sum+item.quantity*item.product.price,0);
const memberInitial=(name:string)=>Array.from(name.trim().split(/\s+/).at(-1)||"?")[0]?.toLocaleUpperCase("vi");
const reviewing=computed(()=>stage.value==="delivery"||stage.value==="payment");
watchEffect(onCleanup=>{
  const room=group.value?.inviteCode;
  if(!room||room!==code.value||!reviewing.value)return;
  groupCheckoutRoom.value=room;
  onCleanup(()=>{groupCheckoutRoom.value=null;});
});
// V2 presents the totals/action next to the form, in normal flow. All
// checkout permissions and writes still go through the existing handlers.
const v1Review=computed(()=>!groupStage&&reviewing.value);
const reviewInline=computed(()=>(stageFlow.value&&reviewing.value)||v1Review.value);
const rosterMembers=computed(()=>{
  const list=group.value?.members??[];
  return v1Review.value ? [...list.filter(m=>m.isMe),...list.filter(m=>!m.isMe)] : roomWorkspace.value?list:list.filter(m=>!m.isMe);
});
const savedAddresses=ref<{id:string;recipient:string;phone:string;address:string}[]>([]);
const addressId=ref('');
const savedAddressSelectOptions=computed(()=>{
  const counts=new Map<string,number>();
  for(const address of savedAddresses.value){const key=address.address.trim();counts.set(key,(counts.get(key)??0)+1);}
  return [{value:'',label:'Nhập địa chỉ mới'},...savedAddresses.value.map(address=>{
    const shared=(counts.get(address.address.trim())??0)>1;
    const phoneSuffix=address.phone.replace(/\D/g,'').slice(-4);
    return {value:address.id,label:shared?[address.address,address.recipient,phoneSuffix?`•••• ${phoneSuffix}`:''].filter(Boolean).join(' · '):address.address};
  })];
});
const addressFailure=ref(false);
const deliveryErrors=ref<DeliveryErrors>({});
watch(v1Review, async (active)=>{
  if(!active)return;
  const expectedCode=code.value,owner=customer.checkoutOwner.value;
  addressFailure.value=false;
  try{
    const rows=await customer.request<typeof savedAddresses.value>('/commerce/addresses');
    if(v1Review.value&&expectedCode===code.value&&owner===customer.checkoutOwner.value)savedAddresses.value=Array.isArray(rows)?rows:[];
  }catch{
    if(v1Review.value&&expectedCode===code.value&&owner===customer.checkoutOwner.value)addressFailure.value=true;
  }
},{immediate:true});
function chooseGroupAddress(id:string){
  addressId.value=id;
  const address=savedAddresses.value.find(a=>a.id===id);
  if(address){delivery.value={recipient:address.recipient,phone:address.phone,address:address.address};deliveryErrors.value={};}
  else{
    delivery.value={recipient:"",phone:"",address:""};deliveryErrors.value={};
    void nextTick(()=>document.getElementById('gs-recipient')?.focus());
  }
}
function clearDeliveryField(field:keyof DeliveryFields){
  addressId.value='';
  if(deliveryErrors.value[field])deliveryErrors.value={...deliveryErrors.value,[field]:undefined};
}
function checkDeliveryField(field:keyof DeliveryFields){
  if(!v1Review.value||quote.value)return;
  const problems=validateDeliveryFields({name:delivery.value.recipient,phone:delivery.value.phone,street:delivery.value.address},!groupStage);
  deliveryErrors.value={...deliveryErrors.value,[field]:problems[field]};
}

const groupDeliveryOpen=ref(true),groupPaymentOpen=ref(false),groupProductsOpen=ref(true),groupVoucherOpen=ref(false);
const reviewHeading=ref<HTMLElement|null>(null);
const groupDeliveryComplete=computed(()=>!Object.values(validateDeliveryFields({name:delivery.value.recipient,phone:delivery.value.phone,street:delivery.value.address},!groupStage)).some(Boolean));
const reviewAction=ref<{focus:()=>void}|null>(null);
const placedHeading=ref<HTMLElement|null>(null);
function editDelivery(){
  groupDeliveryOpen.value=true;
  quote.value=null;
  if(v1Review.value)void nextTick(()=>document.getElementById('gs-recipient')?.focus());
  else if(reviewInline.value)void nextTick(()=>reviewAction.value?.focus());
}
async function editGroupVoucher(){
  editDelivery();
  await nextTick();
  const offers=document.querySelector<HTMLDetailsElement>('#group-delivery .gs-v1-voucher-disclosure');
  if(offers){offers.open=true;offers.querySelector('summary')?.focus();}
}
const reviewBusy=computed(()=>!checkoutOnline.value||busy.value||!synchronized.value||!!group.value?.checkoutInProgress);
const reviewItems=computed(()=>{
  const rows=new Map<string,GroupItem>();
  for(const item of group.value?.items??[]){
    const key=JSON.stringify([item.productId,item.unitId??""]);
    const row=rows.get(key);
    if(row)row.quantity+=item.quantity;
    else rows.set(key,{...item});
  }
  return [...rows.values()];
});
const sellerGroups=computed(()=>displayedSellerGroups(reviewItems.value,item=>item.product,sellerCommerce));
const partnerGroups=computed(()=>sellerGroups.value.filter(seller=>seller.storeId));
const hasPartnerSale=computed(()=>partnerGroups.value.length>0);
const hasSelfFulfilledSale=computed(()=>partnerGroups.value.some(seller=>seller.selfFulfilled));
const recordedSellerCancellation=computed(()=>sellerCommerce && group.value?.order?.sellerOrders?.some(seller=>seller.status==='cancelled'));
const nonCancelledTotal=computed(()=>{
  const order=group.value?.order;
  return sellerCommerce && order?.status !== 'cancelled' ? nonCancelledSellerTotal(order?.sellerOrders) : null;
});
const voucherGroups=computed(()=>partnerGroups.value.filter(seller=>seller.voucherEligible!==false));
const acceptsDopVoucher=computed(()=>!hasPartnerSale.value||sellerGroups.value.some(group=>group.storeId===null));
watch(isOpen,open=>{if(!open)inviteOpen.value=false;});
watch(stage,async(next)=>{
  if(!groupStage){showCart.value=false;await nextTick();shell.value?.scrollTop();return;}
  // The two owner review steps keep the same document and scroll position.
  if(next==="payment"||next==="order"||(next==="delivery"&&roomWorkspace.value))return;
  showCart.value=false;
  await nextTick();
  shell.value?.scrollTop();
});
const deliveryInvalid=()=>!delivery.value.recipient.trim()||delivery.value.recipient.trim().length>200||
  !groupDeliveryPhone(delivery.value.phone)||
  !delivery.value.address.trim()||delivery.value.address.trim().length>500;
function validateDelivery(){
  if(v1Review.value){
    const problems=validateDeliveryFields({name:delivery.value.recipient,phone:delivery.value.phone,street:delivery.value.address},!groupStage);
    deliveryErrors.value=problems;
    const first=(['name','phone','street'] as const).find(key=>problems[key]);
    if(!first){failure.value='';return true;}
    failure.value="Kiểm tra thông tin nhận hàng.";
    groupDeliveryOpen.value=true;
    void nextTick(()=>document.getElementById({name:'gs-recipient',phone:'gs-phone',street:'gs-address'}[first])?.focus());
    return false;
  }
  if(!deliveryInvalid())return true;
  failure.value="Kiểm tra tên, số điện thoại (8–16 ký tự) và điểm nhận.";
  void nextTick(()=>document.querySelector<HTMLElement>(".gs-delivery-error")?.focus());
  return false;
}
const myItems=computed(()=>myMember.value?.items||[]);
const roomStock=computed(()=>groupRoomBasketProjection((group.value?.members??[]).flatMap(member=>member.items.map(item=>({...item,mine:!!member.isMe})))));
const myCartItems=computed(()=>myItems.value.map(item=>{
  const plan=groupRoomLineLimit({...item,mine:true},roomStock.value);
  return {raw:item,view:toGroupCartItem(item,plan.stock,plan.limit),reason:plan.reason};
}));
const quotePartnerOrders=computed(()=>quote.value?.sellerOrders?.filter(p=>p.partnerStoreId)??[]);
const groupTotal=computed(()=>group.value?.items?.reduce((sum,i)=>sum+i.quantity*i.product.price,0)||0);
const groupQuantity=computed(()=>group.value?.items?.reduce((sum,i)=>sum+i.quantity,0)||0);
const statusLabels:Record<string,string>={OPEN:"Đang mở",LOCKED:"Đã chốt nhóm",ORDERED:"Đã đặt hàng",EXPIRED:"Đã hết thời gian",CANCELLED:"Đã hủy nhóm"};
const statusLabel=computed(()=>statusLabels[(group.value?.isMember?group.value?.status:inviteStatus.value)||""]||"Không xác định");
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
  if(!checkoutOnline.value)return;
  if(disposed||!id||!group.value?.isMember||!customer.connected.value){setGroupPageStreamOwner(null);return;}
  setGroupPageStreamOwner(id);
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
const synchronized=ref(false);
function acceptSnapshot(next:Group,select=!group.value?.isMember){
  if(disposed||next.inviteCode!==code.value)return;
  if(!group.value||next.id!==group.value.id||(next.revision??0)>=(group.value.revision??0)){
    const lostMembership=!groupStage&&group.value?.isMember&&!next.isMember;
    group.value=next;
    if(lostMembership){
      forgetGroup(next.inviteCode);
      readyConfirm.value=false;
      // An initiated leave may be confirmed by this authoritative read. Do not
      // discard its pending callback before reconciliation.
      if(!exitIntent.value){exitConfirm.value=false;unresolvedMutation=null;}
      failure.value="Bạn không còn là thành viên của nhóm này.";
    }
    if(next.isMember)rememberGroup(next,{select});
  }
}
const checkoutKey=ref(createId());
const fulfillmentLabels:Record<string,string>={pending:groupStage?"Chờ duyệt":normalizeOrderStatus("pending").label,confirmed:"Đã xác nhận",shipping:"Đang giao",completed:"Đã giao",cancelled:"Đã hủy"};
let pendingRefresh: { silent: boolean; promise: Promise<void> } | null = null;
let unresolvedMutation: { room:Group; session:number; matches:(current:Group)=>boolean; mismatch:string; onConfirmed?:()=>void; onMismatch?:()=>void } | null = null;
async function loadGroup(silent=false):Promise<void>{
  if(!code.value||disposed||(silent&&inviteUnavailable.value))return;
  if(!checkoutOnline.value){
    synchronized.value=false;loading.value=false;
    if(!group.value)(groupStage?failure:roomLoadFailure).value="Mất kết nối mạng. Kết nối lại để tải nhóm.";
    return;
  }
  if(inFlight){
    if(pendingRefresh){pendingRefresh.silent=pendingRefresh.silent&&silent;return pendingRefresh.promise;}
    const queued={silent,promise:Promise.resolve()};
    queued.promise=inFlight.then(()=>{
      if(pendingRefresh===queued)pendingRefresh=null;
      return loadGroup(queued.silent);
    });
    pendingRefresh=queued;
    return queued.promise;
  }
  const requestedCode=code.value, session=customer.sessionRevision(), networkEpoch=checkoutNetworkEpoch;
  const task=async()=>{
    if(!group.value)loading.value=true;
    if(!silent){(groupStage?failure:roomLoadFailure).value="";inviteUnavailable.value=false;}
    try{
      const preview=await customer.request<Group>("/commerce/group-orders/invite/"+encodeURIComponent(requestedCode));
      if(requestedCode===code.value&&!disposed&&session===customer.sessionRevision()&&checkoutOnline.value&&networkEpoch===checkoutNetworkEpoch){acceptSnapshot(preview);synchronized.value=true;lastSnapshot=Date.now();
        if(!groupStage){roomLoadFailure.value="";inviteUnavailable.value=false;}
        const unresolved=unresolvedMutation;
        if(unresolved&&mutationRoomIsCurrent(unresolved.room,unresolved.session)){
          unresolvedMutation=null;
          if(unresolved.matches(group.value!)){failure.value="";unresolved.onConfirmed?.();}
          else {failure.value=unresolved.mismatch;unresolved.onMismatch?.();}
        }}
    }catch(error){
      if(requestedCode!==code.value||disposed||session!==customer.sessionRevision()||networkEpoch!==checkoutNetworkEpoch)return;
      synchronized.value=false;
      if(customer.remote&&!customer.connected.value){void router.push({name:"login",query:{redirect:route.fullPath}});return;}
      if(!silent||(!groupStage&&!group.value)){
        inviteUnavailable.value=!group.value&&(error as {status?:number})?.status===404;
        (groupStage?failure:roomLoadFailure).value=inviteUnavailable.value
          ? "Không tìm thấy nhóm. Hãy kiểm tra mã hoặc xin link mời mới."
          : "Không tải được nhóm. Hãy kiểm tra kết nối và thử lại.";
      }
    }finally{if(requestedCode===code.value)loading.value=false;}
  };
  inFlight=task();
  try{await inFlight;}finally{inFlight=null;}
}
// A failed HTTP response is not a failed mutation. Re-read the room and
// accept only its current authoritative state, never resend the write here.
const mutationRoomIsCurrent=(room:Group,session:number)=>!disposed&&customer.connected.value&&session===customer.sessionRevision()&&code.value===room.inviteCode&&group.value?.id===room.id;
async function reconcileMutation(room:Group, session:number, matches:(current:Group)=>boolean, mismatch:string, onConfirmed?:()=>void, onMismatch?:()=>void) {
  await loadGroup(true);
  if(!mutationRoomIsCurrent(room,session))return false;
  if(!synchronized.value){
    unresolvedMutation={room,session,matches,mismatch,onConfirmed,onMismatch};
    failure.value="Chưa xác nhận được thay đổi. Đợi đồng bộ nhóm trước khi thao tác lại.";
    return false;
  }
  if(matches(group.value!))return true;
  if(!groupStage&&room.isMember&&!group.value?.isMember){failure.value="Bạn không còn là thành viên của nhóm này.";return false;}
  failure.value=mismatch;
  return false;
}
// The normal storefront links and the resume action use the same group basket.
onBeforeRouteLeave(to=>{
  const room=group.value;
  if(!room?.isMember||!canEdit.value||!isGroupShoppingPage(to.name, to.query.tab))return;
  rememberGroup(room,{select:true});
  setShoppingMode('group');
});
async function joinGroup(){
  const g=group.value, session=customer.sessionRevision();
  if(!g||busy.value||!synchronized.value||!isOpen.value)return;
  busy.value=true;failure.value="";
  try{
    const next=await customer.request<Group>("/commerce/group-orders/join","POST",{inviteCode:g.inviteCode});
    if(mutationRoomIsCurrent(g,session))acceptSnapshot(next);
  }
  catch(error){
    if(!mutationRoomIsCurrent(g,session))return;
    if(!groupStage){
      // Reconcile the authoritative room before offering a retry: the host
      // may have cancelled while the invitation was open.
      await loadGroup(true);
      if(!mutationRoomIsCurrent(g,session))return;
      if(!synchronized.value){
        unresolvedMutation={room:g,session,matches:current=>current.isMember,mismatch:"Chưa xác nhận được việc tham gia. Kiểm tra trạng thái nhóm trước khi thử lại."};
        failure.value="Chưa xác nhận được việc tham gia. Đợi đồng bộ nhóm trước khi thao tác lại.";return;
      }
      if(group.value?.isMember || !isOpen.value) return;
      const status=(error as {status?:number})?.status;
      failure.value=status===404||status===409
        ?"Lời mời không còn hợp lệ. Kiểm tra trạng thái nhóm trước khi thử lại."
        :"Chưa thể tham gia nhóm. Kiểm tra kết nối và thử lại.";
    }else failure.value="Nhóm đã đóng hoặc link mời không còn hợp lệ.";
  }
  finally{busy.value=false;}
}
async function setQuantity(productId:string,quantity:number,unitId=""){
  const g=group.value, session=customer.sessionRevision();
  if(!g||!canEdit.value||busy.value)return;
  const currentQuantity=()=>myItems.value.find(i=>i.productId===productId&&(i.unitId??"")===unitId)?.quantity??0;
  // Recheck the same authoritative snapshot at dispatch. Decreases/removal
  // stay legal during a stock shortage; the backend remains the final guard.
  if(!groupStage&&quantity>currentQuantity()){
    const entry=myCartItems.value.find(i=>i.raw.productId===productId&&(i.raw.unitId??"")===unitId);
    if(!entry||quantity>entry.view.maxLimit)return;
  }
  const focused=quantity===0&&!groupStage?document.activeElement as HTMLElement|null:null;
  const currentRow=focused?.closest<HTMLElement>('.gs-own-member .cart25-row');
  const rowIndex=currentRow?Array.from(document.querySelectorAll('.gs-own-member .cart25-row')).indexOf(currentRow):-1;
  busy.value=true;failure.value="";
  try{
    await customer.request("/commerce/group-orders/"+g.id+"/items/"+encodeURIComponent(productId),"PUT",{quantity,unitId,expectedQuantity:currentQuantity()});
    if(mutationRoomIsCurrent(g,session))await reconcileMutation(g,session,current=>current.isMember&&currentQuantity()===quantity,"Số lượng hiện tại khác yêu cầu. Kiểm tra lại giỏ nhóm.");
  }
  catch(error){
    if(mutationRoomIsCurrent(g,session)){
      const mismatch=groupStage
        ? "Số lượng hiện tại khác yêu cầu. Có thể tồn kho không đủ hoặc nhóm đã chốt."
        : (error as {customerMessage?:string})?.customerMessage || "Chưa cập nhật số lượng. Giỏ đã được đồng bộ; kiểm tra và thử lại nếu nhóm còn mở.";
      await reconcileMutation(g,session,current=>current.isMember&&currentQuantity()===quantity,mismatch);
    }
  }
  finally{
    busy.value=false;
    if(focused&&rowIndex>=0&&mutationRoomIsCurrent(g,session)&&currentQuantity()===0){
      await nextTick();
      if(!focused.isConnected&&(document.activeElement===document.body||document.activeElement===focused)){
        const remaining=Array.from(document.querySelectorAll<HTMLElement>('.gs-own-member .cart25-row'));
        const target=remaining[Math.min(rowIndex,remaining.length-1)]?.querySelector<HTMLElement>('.purchase-quantity button:not(:disabled)')
          ?? document.querySelector<HTMLElement>('.gs-continue-shopping');
        target?.focus({preventScroll:true});
      }
    }
  }
}
async function closeGroup(event?:MouseEvent){
  if(!group.value||!canEdit.value||busy.value||!groupQuantity.value)return;
  if(!readyConfirm.value){
    if(readyPopup){readyTrigger=(event?.currentTarget as HTMLElement|null) ?? (document.activeElement as HTMLElement|null);readyError.value='';failure.value='';}
    readyConfirm.value=true;return;
  }
  // Only the explicit confirm button in the popup can issue a write.
  if(readyPopup)return;
  await confirmReady();
}
async function confirmReady(){
  const g=group.value, session=customer.sessionRevision();
  if(!readyConfirm.value||!g||!canEdit.value||busy.value||!groupQuantity.value)return;
  busy.value=true;failure.value="";readyError.value='';
  try{const next=await customer.request<Group>("/commerce/group-orders/"+g.id+"/ready","POST",{});if(mutationRoomIsCurrent(g,session)){acceptSnapshot(next);readyConfirm.value=false;}}
  catch{
    await loadGroup(true);
    if(mutationRoomIsCurrent(g,session)){
      if(synchronized.value&&myMember.value?.readyAt){readyConfirm.value=false;}
      else{
        const message=synchronized.value?"Chưa thể chốt phần của bạn. Kiểm tra trạng thái nhóm và thử lại.":"Chưa xác nhận được việc chốt món. Đợi đồng bộ nhóm trước khi thử lại.";
        if(readyPopup && readyConfirm.value && isOpen.value && !myMember.value?.readyAt)readyError.value=message;
        else if(!readyPopup)failure.value=message;
      }
    }
  }
  finally{busy.value=false;}
  if(reviewInline.value&&!failure.value&&!readyError.value)focusAfterReadyDialog(()=>{if(v1Review.value&&window.matchMedia('(max-width:767px)').matches)document.getElementById('gs-delivery-panel-toggle')?.focus();else reviewHeading.value?.focus();});
  else if(readyPopup&&!readyConfirm.value)focusAfterReadyDialog(focusReadyState);
}
// Owner cancels the whole group; a member leaves it and their group items go with them.
const exitConfirm=ref(false);
const exitIntent=ref<ExitScope|null>(null);
const pendingGroupAction=ref<"exit"|"extend"|"remove"|"">("");
const exitButton=ref<HTMLButtonElement>();
const exitAckBusy=ref(false);
function toggleExit(){
  if(busy.value)return;
  exitConfirm.value=!exitConfirm.value;
  if(exitConfirm.value)failure.value="";
}
const canExit=computed(()=>{
  const g=group.value;
  return !!g?.isMember&&!finished.value&&!g.order&&!g.checkoutInProgress&&(g.isOwner?(isOpen.value||g.status==="LOCKED"):isOpen.value);
});
watch(canExit,value=>{if(!value&&!exitIntent.value)exitConfirm.value=false;});
// Owner only, while open: removing an idle colleague lets the ready ones lock the group.
const removeTarget=ref("");
const removingMember=ref<string|null>(null);
const removeName=computed(()=>group.value?.members?.find(m=>m.id===removeTarget.value)?.customer.name||"thành viên");
const canRemove=computed(()=>!!group.value?.isOwner&&isOpen.value&&synchronized.value);
watch(canRemove,value=>{if(!value && !removingMember.value)removeTarget.value="";});
function promptRemove(memberId:string){if(!busy.value&&canRemove.value){failure.value="";removeTarget.value=memberId;}}
// One policy source for the active room's mobile navigation. Never retain
// callbacks for a different room, account or a closed group.
if(!groupStage)watchEffect(onCleanup=>{
  const g=group.value;
  if(!g?.isMember||g.inviteCode!==code.value||!customer.connected.value||!isOpen.value)return;
  const session=customer.sessionRevision();
  const current=()=>mutationRoomIsCurrent(g,session);
  const guarded=(fn:()=>void)=>()=>{if(current())fn();};
  const actions:GroupDockAction[]=[];
  if(isOpen.value){
    actions.push({id:'invite',label:'Mời thành viên',disabled:busy.value,run:guarded(()=>{inviteOpen.value=true;void nextTick(()=>inviteInput.value?.focus());})});
    actions.push({id:'copy',label:'Sao chép link mời',disabled:busy.value,run:guarded(()=>{void copyInvite();})});
    if(g.isOwner)actions.push({id:'extend',label:pendingGroupAction.value==='extend'?'Đang gia hạn…':'Gia hạn 30 phút',disabled:busy.value||!synchronized.value,run:guarded(()=>{void extendGroup();})});
    if(g.isOwner)for(const member of g.members.filter(m=>m.customerId!==g.ownerId&&!m.isMe)){
      actions.push({id:'remove:'+member.id,label:'Xóa '+member.customer.name,disabled:busy.value||!canRemove.value,run:guarded(()=>promptRemove(member.id))});
    }
  }
  if(canExit.value)actions.push({id:'exit',label:g.isOwner?'Hủy nhóm':'Rời nhóm',disabled:busy.value||!synchronized.value,run:guarded(toggleExit)});
  const context={code:g.inviteCode,roomId:g.id,session,actions};
  groupDock.value=context;
  onCleanup(()=>{if(groupDock.value===context)groupDock.value=null;});
});
async function removeMember(memberId:string){
  const g=group.value, session=customer.sessionRevision();
  if(!g||!canRemove.value||busy.value||removingMember.value||!g.members.some(m=>m.id===memberId&&m.customerId!==g.ownerId))return;
  busy.value=true;pendingGroupAction.value="remove";failure.value="";removingMember.value=memberId;
  const clear=()=>{if(mutationRoomIsCurrent(g,session)){removeTarget.value="";removingMember.value=null;}};
  const mismatch=()=>{if(mutationRoomIsCurrent(g,session))removingMember.value=null;};
  try{
    const next=await customer.request<Group>("/commerce/group-orders/"+g.id+"/members/"+encodeURIComponent(memberId),"DELETE");
    if(mutationRoomIsCurrent(g,session)){acceptSnapshot(next);clear();}
  }catch{
    if(mutationRoomIsCurrent(g,session)){
      const confirmed=await reconcileMutation(g,session,current=>current.isMember&&!current.members.some(m=>m.id===memberId),
        "Thành viên vẫn trong nhóm. Kiểm tra trạng thái trước khi thử lại.",clear,mismatch);
      if(confirmed)clear();else if(synchronized.value)mismatch();
    }
  }finally{if(groupStage){removeTarget.value="";removingMember.value=null;}busy.value=false;pendingGroupAction.value="";}
}
function completeV1Cancel(g:Group, session:number){
  if(!mutationRoomIsCurrent(g,session)||group.value?.status!=="CANCELLED")return;
  exitCompleted.value={code:g.inviteCode,roomId:g.id,session};
  exitIntent.value=null;exitConfirm.value=false;failure.value="";
  // Cancel is transactional on the server. Drop only this exact room locally;
  // never move group items into, or clear, the personal basket.
  forgetGroup(g.inviteCode);
}
async function acknowledgeCancellation(){
  const done=exitCompleted.value;
  if(!done||!localExitCompleted.value||exitAckBusy.value)return;
  exitAckBusy.value=true;
  forgetGroup(done.code);
  try{await router.replace("/");}
  finally{exitAckBusy.value=false;}
}
async function exitGroup(){
  const g=group.value, session=customer.sessionRevision();
  if(!g||!canExit.value||busy.value||!synchronized.value||exitIntent.value)return;
  busy.value=true;pendingGroupAction.value="exit";failure.value="";
  if(!groupStage)exitIntent.value={code:g.inviteCode,roomId:g.id,session};
  const leaveConfirmed=async()=>{
    if(!mutationRoomIsCurrent(g,session))return;
    forgetGroup(g.inviteCode);
    if(groupStage)setShoppingMode("personal");
    exitIntent.value=null;exitConfirm.value=false;
    await router.push("/cart");
  };
  const cancelled=()=>{
    if(groupStage)setShoppingMode("personal");else completeV1Cancel(g,session);
  };
  const mismatch=()=>{if(mutationRoomIsCurrent(g,session))exitIntent.value=null;};
  const recover=async()=>{
    if(!mutationRoomIsCurrent(g,session))return;
    const confirmed=await reconcileMutation(g,session,current=>g.isOwner?current.status==="CANCELLED":!current.isMember,
      g.isOwner?"Trạng thái hiện tại chưa hủy. Kiểm tra trạng thái nhóm trước khi thử lại.":"Bạn vẫn trong nhóm. Kiểm tra trạng thái trước khi thử lại.",
      ()=>{if(g.isOwner)cancelled();else void leaveConfirmed();},mismatch);
    if(confirmed){if(g.isOwner)cancelled();else await leaveConfirmed();}
    else if(synchronized.value)mismatch();
  };
  try{
    if(g.isOwner){
      const next=await customer.request<Group>("/commerce/group-orders/"+g.id+"/cancel","POST",{});
      if(mutationRoomIsCurrent(g,session)){
        acceptSnapshot(next);
        if(group.value?.status==="CANCELLED")cancelled();else await recover();
      }
    }else{
      await customer.request("/commerce/group-orders/"+g.id+"/leave","POST",{});
      if(mutationRoomIsCurrent(g,session))await leaveConfirmed();
    }
  }catch{await recover();}
  finally{if(groupStage)exitConfirm.value=false;busy.value=false;pendingGroupAction.value="";}
}
async function extendGroup(){
  const g=group.value, session=customer.sessionRevision();
  if(!g?.isOwner||!isOpen.value||busy.value||!synchronized.value)return;
  busy.value=true;pendingGroupAction.value="extend";failure.value="";
  try{
    const next=await customer.request<Group>("/commerce/group-orders/"+g.id+"/extend","POST",{minutes:30});
    if(mutationRoomIsCurrent(g,session))acceptSnapshot(next);
  }
  catch{
    if(mutationRoomIsCurrent(g,session))await reconcileMutation(g,session,
      current=>Date.parse(current.expiresAt)>=Date.parse(g.expiresAt)+30*60000,
      "Thời hạn hiện tại chưa tăng 30 phút. Kiểm tra thời gian còn lại trước khi thử lại.");
  }
  finally{busy.value=false;pendingGroupAction.value="";}
}
async function copyInvite(event?: MouseEvent){
  if(!groupStage){
    if(inviteCopying.value)return;
    const value=inviteLink.value, session=customer.sessionRevision();
    inviteCopying.value=true;
    failure.value="";
    try{
      const copied=await copyText(value,event?.currentTarget as HTMLElement|null);
      if(disposed || session!==customer.sessionRevision() || value!==inviteLink.value)return;
      if(copied){
        copiedInvite.value=value;
        clearTimeout(inviteCopyTimer);
        inviteCopyTimer=setTimeout(()=>{copiedInvite.value="";},1800);
      }else{
        inviteOpen.value=true;await nextTick();
        if(disposed || session!==customer.sessionRevision() || value!==inviteLink.value)return;
        inviteInput.value?.focus();inviteInput.value?.select();
        failure.value="Hãy sao chép thủ công link mời đang hiển thị bên dưới.";
      }
    } finally{inviteCopying.value=false;}
    return;
  }
  failure.value="";
  try {
    if (window.isSecureContext && navigator.clipboard?.writeText) {
      try { await navigator.clipboard.writeText(inviteLink.value); actions.showToast("Đã sao chép link mời nhóm","success"); return; } catch { /* fallback */ }
    }
    if(!inviteOpen.value){inviteOpen.value=true;await nextTick();}
    const input=inviteInput.value;
    if (!input) throw Error("Invite input unavailable");
    input.focus(); input.select(); input.setSelectionRange(0,input.value.length);
    if (!document.execCommand("copy")) throw Error("Copy unavailable");
    actions.showToast("Đã sao chép link mời nhóm","success");
  } catch { failure.value="Hãy sao chép thủ công link mời đang hiển thị bên dưới."; }
}
function matchesRoomQuote(result:Quote) {
  if(result.cartLines===undefined)return true;
  const rows=group.value?.members?.flatMap(member=>member.items)??[];
  if(!Array.isArray(result.cartLines)||result.cartLines.length!==rows.length||result.subtotal!==groupTotal.value)return false;
  const linesById=new Map(result.cartLines.map(item=>[item?.id,item]));
  return rows.every(row=>{
    const line=linesById.get(row.id);
    return !!line&&line.quantity===row.quantity&&line.unitPrice===row.product.price&&
      (line.unitName===undefined||line.unitName===row.product.unit)&&
      (line.unitMultiplier===undefined||line.unitMultiplier===(row.unitMultiplier??1));
  });
}
watch([()=>group.value?.items,()=>group.value?.revision],()=>{
  if(!groupStage&&quote.value&&group.value?.status==='LOCKED'&&(!matchesRoomQuote(quote.value)||(quote.value.groupRevision!==undefined&&group.value.revision!==quote.value.groupRevision))){
    quote.value=null;failure.value="Giá hoặc quy cách trong nhóm vừa thay đổi. Kiểm tra lại tổng tiền.";
  }
});
function reviewFailure(error:{customerMessage?:string;sellerStoreId?:string;reason?:string},fallback:string){
  failure.value=error.customerMessage||fallback;
  if(!groupStage||packTones){
    partnerVoucherError.value=null; // One focused, issuer-specific error instead of two alerts.
    if(['VOUCHER_EXPIRED','VOUCHER_EXHAUSTED','VOUCHER_ACCOUNT_LIMIT','VOUCHER_DAILY_LIMIT','VOUCHER_PAUSED','VOUCHER_NOT_STARTED','VOUCHER_NOT_FOUND','VOUCHER_UNAVAILABLE','VOUCHER_SCOPE'].includes(error.reason??'')){
      if(error.sellerStoreId)delete partnerVoucherInput.value[error.sellerStoreId];
      else if(voucherMode.value==='manual')removeVoucher();
      else voucher.value='';
    }
    if(error.reason?.startsWith('VOUCHER_'))voucherWalletChanged();
  }else{
    if(error.sellerStoreId)partnerVoucherError.value={storeId:error.sellerStoreId,message:failure.value};
    if(error.reason?.startsWith('VOUCHER_'))void loadSavedVouchers();
  }
}
function groupQuoteIntent(){
  const sellerVoucherCodes=selectedSellerVoucherCodes(voucherGroups.value.map(seller=>seller.storeId),partnerVoucherInput.value);
  return {
    code: acceptsDopVoucher.value && voucherMode.value === "manual" ? voucher.value.trim() || undefined : undefined,
    autoVoucher: acceptsDopVoucher.value && voucherMode.value === "auto",
    includeVoucherRecommendation: v1Review.value && voucherMode.value === "auto",
    ...(!groupStage?{reopenOnStockConflict:true}:{}),
    ...(Object.keys(sellerVoucherCodes).length ? {sellerVoucherCodes} : {}),
  };
}
function quoteIntentKey(intent:ReturnType<typeof groupQuoteIntent>){
  return JSON.stringify([intent.code,intent.autoVoucher,intent.includeVoucherRecommendation,Object.entries(intent.sellerVoucherCodes??{}).sort(([a],[b])=>a.localeCompare(b))]);
}
async function previewQuote(){
  if(!checkoutOnline.value||!group.value||!group.value.isOwner||group.value.status!=="LOCKED"||busy.value||!synchronized.value||group.value.checkoutInProgress)return;
  if(!validateDelivery()||quote.value)return;
  busy.value=true;failure.value="";quote.value=null;partnerVoucherError.value=null;
  const room = group.value, groupId = room.id, session = customer.sessionRevision(), networkEpoch=checkoutNetworkEpoch;
  try{
    const payload=groupQuoteIntent();
    const submittedIntent=quoteIntentKey(payload);
    const result = await customer.request<Quote>("/commerce/group-orders/"+groupId+"/quote","POST",payload);
    if(!mutationRoomIsCurrent(room,session)||group.value?.status!=="LOCKED"||!checkoutOnline.value||networkEpoch!==checkoutNetworkEpoch)return;
    if(!groupStage&&submittedIntent!==quoteIntentKey(groupQuoteIntent())){failure.value="Lựa chọn ưu đãi vừa thay đổi. Kiểm tra lại tổng tiền.";return;}
    if(!groupStage&&!isCheckoutQuote(result)){failure.value="Chưa nhận được báo giá đầy đủ. Kiểm tra lại tổng tiền.";return;}
    if(!groupStage&&!matchesRoomQuote(result)){
      await loadGroup(true);
      if(mutationRoomIsCurrent(room,session))failure.value="Giá hoặc quy cách trong nhóm vừa thay đổi. Kiểm tra lại tổng tiền.";
      return;
    }
    if(hasPartnerSale.value&&!hasMatchingSellerBreakdown(result,sellerGroups.value.map(seller=>seller.storeId))){
      failure.value="Chưa xác nhận được số tiền theo từng bên bán. Chưa thể đặt đơn nhóm có gian hàng liên kết.";
      return;
    }
    const actualCode = result.appliedVoucherCode ?? payload.code;
    voucher.value = actualCode ?? "";
    reviewedVoucherPayload = {code: actualCode ?? undefined, ... (payload.sellerVoucherCodes ? {sellerVoucherCodes:payload.sellerVoucherCodes} : {})};
    quote.value = result;
    if(v1Review.value&&result.subtotal!==groupTotal.value) await loadGroup(true);
  }
  catch(e){const error=e as {customerMessage?:string;sellerStoreId?:string;reason?:string};
    if(error.reason==='GROUP_STOCK_REOPENED')await loadGroup(true);
    if(mutationRoomIsCurrent(room,session))reviewFailure(error,"Chưa xác nhận được giá hoặc tồn kho. Kiểm tra sản phẩm trong nhóm.");
  }
  finally{busy.value=false;}
  if(reviewInline.value&&quote.value)await nextTick(()=>{if(v1Review.value&&window.matchMedia('(max-width:767px)').matches)document.getElementById('gs-delivery-panel-toggle')?.focus();else reviewHeading.value?.focus();});
  else if((!groupStage||reviewInline.value)&&failure.value)await nextTick(()=>document.querySelector<HTMLElement>(".gs-delivery-error")?.focus());
}
async function acceptLimitedVoucher(code:string){
  quote.value=null;
  voucher.value=code; voucherMode.value="manual";
  await previewQuote();
}
async function checkout(){
  if(!checkoutOnline.value||!group.value?.isOwner||group.value.status!=="LOCKED"||!quote.value||busy.value||group.value.checkoutInProgress||!synchronized.value)return;
  if(!validateDelivery())return;
  busy.value=true;failure.value="";
  const room=group.value, session=customer.sessionRevision();
  try{
    await customer.request<customer.ServerOrder>("/commerce/group-orders/"+room.id+"/checkout","POST",{key:checkoutKey.value,recipient:delivery.value.recipient.trim(),phone:groupStage?delivery.value.phone.trim():normalizeCheckoutPhone(delivery.value.phone)!,address:delivery.value.address.trim(),payment:"cod",...reviewedVoucherPayload,expectedTotal:quote.value.total,reviewToken:quote.value.reviewToken,...(!groupStage?{reopenOnStockConflict:true,groupRevision:quote.value.groupRevision}:{})});
    if(mutationRoomIsCurrent(room,session))await loadGroup();
  }catch(e){if(mutationRoomIsCurrent(room,session)){
    await loadGroup(true);
    if(mutationRoomIsCurrent(room,session)&&String(group.value?.status)!=="ORDERED"){
      quote.value=null;
      reviewFailure(e as {customerMessage?:string;sellerStoreId?:string;reason?:string},"Chưa xác nhận được kết quả đặt hàng. Hãy kiểm tra lại giá và tồn kho trước khi thử lại.");
    }
  }}
  finally{busy.value=false;}
  if(stage.value==="order"){await nextTick(()=>placedHeading.value?.focus());}
  else if((!groupStage||reviewInline.value)&&failure.value)await nextTick(()=>document.querySelector<HTMLElement>(".gs-delivery-error")?.focus());
}
const reviewListEl = ref<HTMLElement | null>(null);
const reviewListScrollable = ref(false);
const reviewRosterTop = ref<number|null>(null);
let reviewListObserver: ResizeObserver | undefined;
function measureReviewList() {
  const el = reviewListEl.value;
  if(!v1Review.value || !el || !el.clientHeight){
    reviewRosterTop.value=null;reviewListScrollable.value=false;return;
  }
  const roster=el.closest('.gs-roster');
  // The flex workspace reserves room for its actual totals and action rail.
  // Measure only the top edge; CSS can shrink the list in the same frame
  // when a reviewed quote or error adds content beneath it.
  reviewRosterTop.value=roster&&window.innerWidth>=901&&window.innerHeight<900
    ? Math.max(0,Math.ceil(roster.getBoundingClientRect().top)):null;
  reviewListScrollable.value=el.scrollHeight>el.clientHeight+1;
}
watch([reviewListEl, v1Review, () => group.value?.members?.length, groupQuantity, quote], () => {
  reviewListObserver?.disconnect();
  if (v1Review.value && reviewListEl.value && typeof ResizeObserver !== 'undefined') {
    reviewListObserver = new ResizeObserver(measureReviewList);
    reviewListObserver.observe(reviewListEl.value);
    const roster=reviewListEl.value.closest('.gs-roster');if(roster)reviewListObserver.observe(roster);
    for (const member of reviewListEl.value.children) reviewListObserver.observe(member);
  }
  measureReviewList();
},{flush:'post'});
onMounted(()=>window.addEventListener('resize',measureReviewList));
onUnmounted(()=>window.removeEventListener('resize',measureReviewList));
onMounted(()=>{void loadGroup();ticker=window.setInterval(()=>{if(document.visibilityState==="visible")now.value=Date.now();},1000);});
const groupOffline=ref(typeof navigator!=="undefined"&&navigator.onLine === false);
function markGroupOffline(){groupOffline.value=true;}
watch(checkoutOnline, online=>{
  checkoutNetworkEpoch++;
  if(!online){
    synchronized.value=false;
    stopStream();
    if(v1Review.value)quote.value=null;
  }
}, {flush:"sync"});
function refreshVisible(){groupOffline.value=typeof navigator!=="undefined"&&navigator.onLine === false;if(checkoutOnline.value&&document.visibilityState==="visible"){now.value=Date.now();void loadGroup(groupStage || !!group.value);if(!realtime.value)startStream();}}
watch([()=>group.value?.id,()=>group.value?.isMember,customer.connected],()=>startStream());
watch(customer.connected,connected=>{if(!connected){exitConfirm.value=false;exitIntent.value=null;exitCompleted.value=null;removeTarget.value="";removingMember.value=null;unresolvedMutation=null;}});
onMounted(()=>{heartbeatTimer=window.setInterval(()=>{if(streamAbort&&Date.now()-lastEvent>35000){startStream();void loadGroup(true);}},5000);});
watch(code,()=>{if(!groupStage){roomLoadFailure.value="";failure.value="";inviteUnavailable.value=false;}stopStream();unresolvedMutation=null;exitIntent.value=null;exitCompleted.value=null;exitConfirm.value=false;removeTarget.value="";removingMember.value=null;group.value=null;quote.value=null;savedAddresses.value=[];addressId.value='';deliveryErrors.value={};delivery.value={recipient:"",phone:"",address:""};voucher.value="";voucherMode.value="auto";partnerVoucherInput.value=Object.create(null);partnerVoucherError.value=null;reviewedVoucherPayload={};readyConfirm.value=false;inviteOpen.value=false;showCart.value=false;synchronized.value=false;checkoutKey.value=createId();void loadGroup();});
useVisibleRefresh(refreshVisible, {
  focus: false,
  intervalMs: 2500,
  onInterval: () => {
    if (!busy.value && document.visibilityState === "visible" && (!realtime.value || Date.now() - lastSnapshot > 15000)) {
      void loadGroup(true);
    }
  },
});
onMounted(()=>{window.addEventListener("offline",markGroupOffline);});
onUnmounted(()=>{disposed=true;clearTimeout(inviteCopyTimer);reviewListObserver?.disconnect();stopStream();setGroupPageStreamOwner(null);if(heartbeatTimer!==undefined)clearInterval(heartbeatTimer);window.removeEventListener("offline",markGroupOffline);if(ticker)clearInterval(ticker);});
</script>

<template>
  <GroupStudioShell ref="shell" presentation="commerce"  :stage-room="stageRoom&&!placedBoard" :stage-flow="stageFlow&&!placedBoard" :class="{'gs-room-workspace':roomWorkspace&&!placedBoard,'gs-focus-state':focusState,'gs-placed-workspace':placedBoard,'gs-v1-review':v1Review,'gs-v1-cart-room':!groupStage && stage==='cart' && group?.isMember && (isOpen||localExitCompleted),'gs-v1-locked-header':v1LockedHeader,'gs-mobile-management':openBasketWorkspace&&!!groupDock,'has-purchase-rail':v1Review}" :focus-state="focusState||placedBoard" :kicker="stageKicker" :title="group?.name || 'Đặt hàng nhóm'" :back="groupStage || placedBoard ? groupStageEntry : '/cart'" :back-crumb="placedBoard ? 'Nhóm của tôi' : groupStage ? 'Đặt nhóm' : 'Giỏ hàng'" :back-label="placedBoard ? 'Về Nhóm của tôi' : groupStage ? 'Về trang Đặt nhóm' : 'Về giỏ hàng'">
    <template v-if="v1LockedHeader" #title-meta>
      <div class="gs-locked-status">
        <strong class="group-order-state" data-status="LOCKED">{{statusLabel}}</strong>
        <span class="gs-locked-sync" :data-synced="synchronized" role="status"><i aria-hidden="true"></i>{{!synchronized?'Đang kết nối lại':realtime?'Trực tuyến':'Đã đồng bộ'}}</span>
      </div>
    </template>
    <template v-if="group?.isMember" #tools>
      <div v-if="v1LockedHeader" class="gs-head-tools gs-locked-tools">
        <RouterLink to="/products" class="gs-locked-personal" :class="{'gs-button gs-primary':!group.isOwner}" @click="setShoppingMode('personal')">Mua cá nhân <ArrowRight :size="16" aria-hidden="true"/></RouterLink>
        <button v-if="canExit" ref="exitButton" type="button" class="gs-button gs-exit-trigger gs-mobile-managed" aria-haspopup="dialog" :disabled="busy" @click="toggleExit"><CircleX :size="16" aria-hidden="true"/> Hủy nhóm</button>
      </div>
      <div v-else-if="stageRoom" class="gs-room-clock">
        <span>Chốt sau</span>
        <strong>{{remainingLabel}}</strong>
        <button v-if="group.isOwner" type="button" class="gs-button gs-room-extend"
          aria-label="Gia hạn 30 phút" :disabled="busy||!synchronized" @click="extendGroup">
          <span class="gs-room-wide">Gia hạn 30 phút</span><span class="gs-room-short">Gia hạn</span>
        </button>
      </div>
      <div v-else class="gs-head-tools" :class="{'gs-flow-tools':stageFlow}">
        <RouterLink v-if="canEdit" :to="shoppingReturn" class="gs-button gs-head-action gs-continue-shopping" :class="{'gs-primary':openBasketWorkspace&&!groupQuantity}" aria-label="Tiếp tục mua sắm">
          <ShoppingBag v-if="openBasketWorkspace&&!groupQuantity" :size="16" aria-hidden="true"/><ArrowLeft v-else :size="16" aria-hidden="true"/><template v-if="!groupStage && stage==='cart'"><span class="gs-cart-action-label">Tiếp tục mua sắm</span><span class="gs-cart-action-short">Chọn món</span></template><template v-else> Tiếp tục mua sắm</template>
        </RouterLink>
        <RouterLink v-else to="/products" class="gs-button gs-head-action" :class="{'gs-primary':openBasketWorkspace&&!!myMember?.readyAt}" @click="setShoppingMode('personal')">Mua cá nhân <ArrowRight v-if="!groupStage" :size="16" aria-hidden="true"/></RouterLink>
        <button v-if="isOpen" type="button" class="gs-button gs-head-action gs-invite-trigger gs-mobile-managed" :aria-expanded="inviteOpen" aria-controls="group-invite" aria-label="Mời thành viên"
          @click="inviteOpen=!inviteOpen"><Link :size="16" aria-hidden="true"/><template v-if="!groupStage"><span class="gs-cart-action-label">Mời thành viên</span><span class="gs-cart-action-short">Mời</span></template><template v-else> Mời thành viên</template></button>
        <button v-if="!groupStage&&canExit" ref="exitButton" type="button" class="gs-button gs-exit-trigger gs-mobile-managed" aria-haspopup="dialog" :disabled="busy" @click="toggleExit"><CircleX :size="16" aria-hidden="true"/> {{group.isOwner?'Hủy nhóm':'Rời nhóm'}}</button>
      </div>
    </template>
    <template v-if="group?.isMember" #progress>
      <ol class="gs-steps" aria-label="Các bước đặt nhóm">
        <li v-if="groupStage" :data-complete="group.members.length>1||progressStage!=='cart'"><span aria-hidden="true"><Check v-if="group.members.length>1||progressStage!=='cart'" :size="15"/><template v-else>1</template></span>Mời thành viên</li>
        <li :data-complete="progressStage!=='cart'" :aria-current="progressStage==='cart'?'step':undefined"><span aria-hidden="true"><Check v-if="progressStage!=='cart'" :size="15"/><template v-else>{{groupStage?2:1}}</template></span><span v-if="v1LockedHeader" class="gs-step-text">Giỏ hàng nhóm</span><template v-else>Giỏ hàng nhóm</template><ChevronRight v-if="v1LockedHeader||(!groupStage&&isOpen)" class="gs-step-separator" :size="12" aria-hidden="true"/></li>
        <li :data-complete="progressStage==='order'" :aria-current="progressStage==='delivery'||progressStage==='payment'?'step':undefined"><span aria-hidden="true"><Check v-if="progressStage==='order'" :size="15"/><template v-else>{{groupStage?3:2}}</template></span><span v-if="v1LockedHeader" class="gs-step-text">{{group.isOwner?'Thanh toán':'Chờ trưởng nhóm đặt đơn'}}</span><template v-else>Thanh toán</template><ChevronRight v-if="v1LockedHeader||(!groupStage&&isOpen)" class="gs-step-separator" :size="12" aria-hidden="true"/></li>
        <li :data-complete="progressStage==='order'" :aria-current="progressStage==='order'?'step':undefined"><span aria-hidden="true"><Check v-if="progressStage==='order'" :size="15"/><template v-else>{{groupStage?4:3}}</template></span><span v-if="v1LockedHeader" class="gs-step-text">Theo dõi đơn</span><template v-else>Theo dõi đơn</template></li>
      </ol>
    </template>
    <template v-if="group&&!v1LockedHeader" #overview>
      <div v-if="stageRoom" class="gs-room-invite">
        <label for="gs-room-invite-url">Link mời</label>
        <input id="gs-room-invite-url" ref="inviteInput" :value="inviteLink" readonly @focus="inviteInput?.select()" />
        <button type="button" class="gs-button gs-room-copy" :disabled="busy"
          aria-label="Sao chép link mời" @click="copyInvite">
          <Copy :size="15" aria-hidden="true"/> <span>Sao chép</span>
        </button>
        <small v-if="!synchronized" role="status">Đang kết nối lại</small>
      </div>
      <div v-else class="gs-meta">
        <strong class="group-order-state" :data-status="group.isMember?group.status:inviteStatus">{{statusLabel}}</strong>
        <span v-if="stageFlow" class="gs-flow-description">{{stageDescription}}</span>
        <span v-if="isOpen"><Clock3 :size="14" aria-hidden="true"/> Còn <strong>{{remainingLabel}}</strong></span>
        <span v-if="group.isMember" class="gs-meta-sync" :data-synced="synchronized" role="status"><i v-if="!groupStage" class="gs-meta-sync-dot" aria-hidden="true"></i><span class="gs-meta-sync-copy">{{ !synchronized ? 'Đang kết nối lại' : realtime ? 'Đồng bộ trực tiếp' : 'Đồng bộ định kỳ' }}</span></span>
        <div v-if="isOpen&&group.isMember" class="gs-status-actions">
          <button v-if="groupStage" type="button" class="gs-button" :disabled="busy" @click="copyInvite"><Copy :size="16" aria-hidden="true"/> Sao chép link mời</button>
          <DopAsyncButton v-if="group.isOwner&&!groupStage" class="gs-button gs-mobile-managed" variant="outline" icon="none" aria-label="Gia hạn 30 phút"
            :label="pendingGroupAction==='extend'?'Đang gia hạn…':'Gia hạn 30 phút'" :mobile-label="pendingGroupAction==='extend'?'Đang gia hạn…':'Gia hạn'"
            :reserve-labels="reserveExtendLabels" :reserve-mobile-labels="reserveExtendMobileLabels" :phase="pendingGroupAction==='extend'?'pending':'idle'" :disabled="busy||!synchronized" @click="extendGroup" />
          <button v-else-if="group.isOwner" type="button" class="gs-button" aria-label="Gia hạn 30 phút" :disabled="busy||!synchronized" @click="extendGroup">Gia hạn 30 phút</button>
        </div>
      </div>
    </template>
    <p v-if="groupOffline && !v1Review" class="gs-offline-banner" role="status">Đang mất kết nối mạng. Nhóm sẽ tự đồng bộ khi có mạng lại.</p>
    <p v-if="loading" role="status">Đang tải nhóm…</p>
    <div v-else-if="visibleFailure&&!group" class="gs-actions" :class="{'gs-v1-load-failure':!groupStage}">
      <span role="alert">{{visibleFailure}}</span>
      <RouterLink v-if="inviteUnavailable" class="gs-button" :class="{'gs-primary':!groupStage}" :to="inviteHub">Về Nhóm của tôi</RouterLink>
      <DopAsyncButton v-else-if="!groupStage" class="gs-button" variant="outline" icon="refresh" label="Thử lại" phase="retry" :disabled="!checkoutOnline||loading" @click="loadGroup()" />
      <button v-else type="button" class="gs-button" @click="loadGroup()">Thử lại</button>
    </div>
    <template v-else-if="group">
      <div v-if="!stageRoom&&isOpen&&group.isMember" v-show="inviteOpen" id="group-invite" class="gs-form">
        <label for="group-invite-url">Link mời tham gia nhóm</label>
        <div class="gs-invite-row">
          <input id="group-invite-url" ref="inviteInput" :value="inviteLink" readonly class="gs-input" @focus="inviteInput?.select()"/>
          <DopAsyncButton v-if="!groupStage" class="gs-button" variant="outline" icon="copy" aria-label="Sao chép link mời"
            :label="inviteCopying?'Đang sao chép…':copiedInvite===inviteLink?'Đã sao chép':'Sao chép'"
            :reserve-labels="reserveCopyLabels" :phase="inviteCopying?'pending':copiedInvite===inviteLink?'success':'idle'" @click="copyInvite" />
          <button v-else type="button" class="gs-button" aria-label="Sao chép link mời" @click="copyInvite"><Copy :size="16" aria-hidden="true"/> Sao chép</button>
        </div>
      </div>

      <div v-if="placedBoard" class="gs-placed-board" :class="{'gs-placed-v3':packTones,'gs-placed-v1':placedV1}" :style="{'--gs-placed-max':placedBoardWidth}">
        <section class="gs-placed-overview" aria-labelledby="gs-placed-title">
          <div class="gs-placed-left" :style="placedV1?undefined:contentsStyle">
          <div class="gs-placed-title">
              <p class="gs-placed-kicker"><Check :size="17" aria-hidden="true"/> ĐÃ ĐẶT HÀNG NHÓM</p>
              <h1 id="gs-placed-title" ref="placedHeading" tabindex="-1" class="commerce-page-title">{{group.name}}</h1>
              <div class="gs-placed-code"><span>Mã đơn</span><strong>{{group.orderId||group.order?.id||'—'}}</strong></div>
              <span class="sr-only" role="status">{{group.order?fulfillmentLabels[group.order.status]||group.order.status:'Đã đặt hàng'}}</span>
          </div>
          <div id="gs-placed-members-slot" :hidden="!placedV1"></div>
          </div>
          <div class="gs-placed-summary" :style="placedV1?undefined:contentsStyle" :role="placedV1?'region':undefined" :aria-label="placedV1?'Thông tin đơn nhóm':undefined">
          <h2 v-if="placedV1" class="gs-placed-summary-heading">Theo dõi đơn nhóm</h2>
          <div class="gs-placed-track">
            <div v-if="group.order" class="gs-placed-timeline-wrap" data-testid="group-order-status" :data-status="group.order.status">
              <OrderTracking :status="group.order.status" compact class="gs-placed-timeline"/>
            </div>
            <p v-else data-testid="group-order-status" class="gs-muted">Đã đặt hàng</p>

            <div v-if="!placedV1" id="gs-placed-actions-slot" :hidden="!wide"></div>
            <p v-if="ownerCartRefreshError" class="gs-cart-sync" role="status">Đơn đã đặt. Chưa đồng bộ được giỏ cá nhân.
              <DopAsyncButton v-if="!groupStage" class="gs-link" variant="ghost" icon="refresh" :label="ownerCartRefreshing?'Đang làm mới…':'Làm mới giỏ'" :reserve-labels="reserveRefreshCartLabels" :phase="ownerCartRefreshing?'checking':'retry'" :disabled="!checkoutOnline" @click="refreshOwnerCart"/>
              <button v-else type="button" class="gs-link" :disabled="ownerCartRefreshing" @click="refreshOwnerCart">Làm mới giỏ</button>
            </p>
          </div>
          <aside v-if="group.order" class="gs-placed-payment" aria-label="Tổng tiền đơn nhóm">
            <div class="gs-placed-total">
              <span>{{group.order.status==='cancelled'?'Không cần thanh toán':nonCancelledTotal!==null?'Tổng phần đơn không hủy':recordedSellerCancellation?'Tổng lúc đặt':'Tổng thanh toán COD'}}</span>
              <strong :data-testid="nonCancelledTotal!==null?'group-non-cancelled-total':undefined">{{formatMoney(group.order.status==='cancelled'?0:nonCancelledTotal??group.order.total)}}</strong>
              <small>{{group.order.status==='cancelled'?'Đơn đã hủy':recordedSellerCancellation&&nonCancelledTotal===null?'Kiểm tra theo từng bên bán':'Trưởng nhóm thanh toán'}}</small>
            </div>
            <details class="gs-placed-cost-detail">
              <summary>Chi tiết chi phí <ChevronDown :size="16" aria-hidden="true"/></summary>
              <dl class="gs-placed-cost">
              <div><dt>Tạm tính</dt><dd>{{formatMoney(group.order.subtotal)}}</dd></div>
              <div><dt>Phí giao hàng</dt><dd>{{group.order.shippingFee===0?'Miễn phí':formatMoney(group.order.shippingFee)}}</dd></div>
              <div v-if="group.order.merchandiseDiscount"><dt>Ưu đãi sản phẩm</dt><dd>−{{formatMoney(group.order.merchandiseDiscount)}}</dd></div>
              <div v-if="group.order.shippingDiscount"><dt>Ưu đãi vận chuyển</dt><dd>−{{formatMoney(group.order.shippingDiscount)}}</dd></div>
              <div v-if="group.order.status==='cancelled'||recordedSellerCancellation"><dt>Tổng lúc đặt</dt><dd>{{formatMoney(group.order.total)}}</dd></div>
              </dl>
            </details>
          </aside>
          <div v-if="placedV1" id="gs-placed-actions-slot"></div>
          </div>
        </section>
        <Teleport defer to="#gs-placed-members-slot" :disabled="!placedV1">
        <div class="gs-placed-main" :style="placedV1?undefined:contentsStyle">
        <section v-if="sellerCommerce&&group.order?.sellerOrders?.length" class="gs-placed-sellers" aria-label="Trạng thái theo từng bên bán">
          <h2>Giao hàng theo từng bên bán</h2>
          <ul class="market-seller-quote">
            <li v-for="seller in group.order.sellerOrders" :key="seller.id">
              <span>{{seller.sellerName}}</span><strong>{{seller.status==='cancelled'?'Không thu tiền':formatMoney(seller.total)}}</strong><small>{{fulfillmentLabels[seller.status]||seller.status}}</small>
            </li>
          </ul>
        </section>
        <GroupMemberAllocations v-if="group.memberAllocations?.length" :members="group.memberAllocations" :source="group.allocationSource"
          :owner-id="group.ownerId" :viewer-id="myMember?.customerId" :sellers="group.order?.sellerOrders" />
        <section v-else class="gs-placed-legacy" aria-label="Sản phẩm đã đặt">
          <h2>Sản phẩm đã đặt</h2>
          <p class="gs-muted">Chưa có dữ liệu phân chia theo thành viên cho đơn cũ này. Danh sách dưới đây là hàng đã lưu trong đơn, không dùng để suy đoán phần của từng người.</p>
          <div v-for="combo in group.order?.combos" :key="combo.comboId" class="gs-placed-fallback-line"><span>{{combo.name}} × {{combo.quantity}}</span><strong>{{formatMoney(combo.unitPrice*combo.quantity)}}</strong></div>
          <div v-for="(item,index) in placedFallbackItems" :key="item.productId+':'+index" class="gs-placed-fallback-line"><span>{{item.productNameAtSale||'Sản phẩm'}} · {{item.unitName||'Đơn vị'}} × {{item.quantity}}</span><strong v-if="item.unitPrice!=null">{{formatMoney(item.unitPrice*item.quantity)}}</strong></div>
        </section>
        </div>
        </Teleport>
            <Teleport defer to="#gs-placed-actions-slot" :disabled="!wide&&!placedV1">
            <div class="gs-placed-actions">
              <RouterLink v-if="group.isOwner" :to="{name:'orders',query:{order:group.orderId||group.order?.id||undefined}}" class="gs-button gs-primary">Xem đơn hàng <ArrowRight :size="16" aria-hidden="true"/></RouterLink>
              <RouterLink v-else to="/products" class="gs-button gs-primary" @click="setShoppingMode('personal')">Tiếp tục mua sắm <ArrowRight :size="16" aria-hidden="true"/></RouterLink>
              <RouterLink class="gs-button" :to="inviteHub">Nhóm của tôi</RouterLink>
            </div>
            </Teleport>
      </div>
      <section v-else-if="focusState" class="gs-invite-state" data-testid="group-invite-state"
        :data-state="isOpen?'open':focusCancelled?'cancelled':'closed'" aria-labelledby="gs-focus-title">
        <div class="gs-focus-icon" aria-hidden="true">
          <UsersRound v-if="isOpen" :size="33" :stroke-width="1.8"/>
          <CircleX v-else-if="focusCancelled" :size="33" :stroke-width="1.8"/>
          <Clock3 v-else-if="inviteStatus==='EXPIRED'" :size="33" :stroke-width="1.8"/>
          <LockKeyhole v-else :size="33" :stroke-width="1.8"/>
        </div>
        <div class="gs-focus-copy">
          <p class="gs-focus-group">{{group.name}}</p>
          <h1 id="gs-focus-title" ref="focusHeading" tabindex="-1">{{focusTitle}}</h1>
          <p>{{focusDescription}}</p>
        </div>
        <div v-if="isOpen" class="gs-focus-status">
          <span class="gs-focus-live"><span aria-hidden="true"></span> Đang mở</span>
          <span><Clock3 :size="16" aria-hidden="true"/> Còn <strong>{{remainingLabel}}</strong></span>
        </div>
        <p v-if="isOpen && visibleFailure" class="gs-focus-error" role="alert"><CircleAlert :size="18" aria-hidden="true"/><span>{{visibleFailure}}</span></p>
        <p v-else-if="isOpen && !synchronized" class="gs-focus-reconnect" role="status">Đang kết nối lại…</p>
        <div class="gs-focus-actions">
          <DopAsyncButton v-if="isOpen&&!groupStage" class="gs-button gs-primary" :label="busy?'Đang tham gia…':'Tham gia nhóm'" :reserve-labels="reserveJoinLabels" :phase="busy?'pending':'idle'" :disabled="busy||!synchronized||!isOpen" @click="joinGroup"/>
          <button v-else-if="isOpen" type="button" class="gs-button gs-primary"
            :disabled="busy||!synchronized||!isOpen" @click="joinGroup">
            {{busy?'Đang tham gia…':'Tham gia nhóm'}} <ArrowRight :size="18" aria-hidden="true"/>
          </button>
          <RouterLink v-else-if="group.isMember" class="gs-button gs-primary" to="/products" @click="setShoppingMode('personal')">
            Tiếp tục mua sắm <ArrowRight :size="18" aria-hidden="true"/>
          </RouterLink>
          <RouterLink v-else class="gs-button gs-primary" :to="inviteHub">Về Nhóm của tôi</RouterLink>
          <RouterLink v-if="isOpen || group.isMember" class="gs-button" :to="inviteHub">Về Nhóm của tôi</RouterLink>
          <RouterLink v-else class="gs-button" to="/products">Tiếp tục mua sắm</RouterLink>
        </div>
      </section>
      <section v-else-if="!group.isMember" class="gs-desk">
        <template v-if="isOpen">
          <h2>{{group.owner?.name || 'Chủ nhóm'}} mời bạn tham gia</h2>
          <p class="gs-muted">Bạn chọn và chốt phần của mình. Trưởng nhóm đặt cho cả nhóm.</p>
        </template>
        <template v-else>
          <h2>{{closedInviteTitle}}</h2>
          <p class="gs-muted">Bạn không thể tham gia bằng link này. Hãy nhờ trưởng nhóm gửi lời mời mới.</p>
          <RouterLink class="gs-button" :to="inviteHub">Về Nhóm của tôi</RouterLink>
        </template>
      </section>
      <div v-else class="gs-sections" :data-step="!groupStage&&isOpen?1:undefined" :role="!groupStage&&isOpen?'region':undefined" :aria-label="!groupStage&&isOpen?'Bước 1 · Giỏ hàng nhóm':undefined">
        <div class="gs-desk">
          <p v-if="visibleFailure" class="gs-delivery-error gs-muted" tabindex="-1" role="alert">{{visibleFailure}}</p>
          <section v-if="stage==='cart'&&!(stageFlow&&!group.isOwner)" class="gs-own-cart" aria-label="Giỏ hàng của bạn">
            <div v-if="openBasketWorkspace&&myMember" class="gs-basket-heading">
              <h2><button type="button" class="gs-basket-toggle" :aria-expanded="ownBasketOpen" aria-controls="gs-own-basket" @click="ownBasketOpen=!ownBasketOpen">
                <ShoppingBag :size="19" aria-hidden="true"/><span class="gs-basket-title"><strong>Giỏ hàng của bạn</strong><small>{{myMember.customer.name}} · {{memberItemCount(myMember)}} món</small></span>
                <span class="gs-basket-end"><span class="gs-ready" :class="{'gs-ready-on':myMember.readyAt}">{{myMember.readyAt?'Đã chốt':'Đang chọn'}}</span><span class="gs-own-subtotal"><strong>{{formatMoney(memberItemTotal(myMember))}}</strong></span></span>
                <ChevronDown :size="18" class="gs-basket-chevron" aria-hidden="true"/>
              </button></h2>
            </div>
            <div v-else class="gs-roster-heading">
              <h2><ShoppingBag v-if="!stageRoom" :size="19" aria-hidden="true"/> {{stageRoom?'Phần của bạn':'Giỏ hàng của bạn'}}</h2>
              <p class="gs-muted">{{ myMember?.customerId === group.ownerId ? 'Trưởng nhóm' : 'Thành viên' }} · {{ myMember?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0 }} món</p>
              <div v-if="stageRoom" class="gs-room-shopping">
                <RouterLink v-if="canEdit" :to="shoppingReturn" aria-label="Tiếp tục mua sắm" class="gs-link gs-room-shop-link gs-continue-shopping">
                  <ArrowLeft :size="15" aria-hidden="true"/><span class="gs-room-wide">Tiếp tục mua sắm</span><span class="gs-room-short">Chọn món</span>
                </RouterLink>
                <RouterLink v-else to="/products" class="gs-link gs-room-shop-link" @click="setShoppingMode('personal')">Mua cá nhân</RouterLink>
              </div>
            </div>
            <section v-if="!readyPopup&&readyConfirm&&canEdit" class="gs-compact-summary" role="group" aria-label="Xác nhận chốt món">
              <h2>Chốt phần của bạn?</h2>
              <p class="gs-muted">Sau khi chốt, bạn không thể sửa món. Nhóm khóa khi tất cả đã chốt.</p>
              <button type="button" class="gs-link" @click="readyConfirm=false">Quay lại chọn món</button>
            </section>
            <div v-if="myMember" id="gs-own-basket" v-show="!openBasketWorkspace||ownBasketOpen" class="gs-member gs-own-member">
              <div v-if="!stageRoom&&!openBasketWorkspace" class="gs-member-head">
                <div class="gs-name"><strong>{{myMember.customer.name}}</strong></div>
                <span class="gs-ready" :class="{'gs-ready-on':myMember.readyAt}"><Check v-if="myMember.readyAt" :size="14" aria-hidden="true"/>{{myMember.readyAt?'Đã chốt':'Đang chọn'}}</span>
              </div>
              <template v-if="!groupStage&&isOpen">
                <div v-if="myMember.items.length" class="cart25-table-head" aria-hidden="true"><span>Sản phẩm</span><span>Đơn giá</span><span>Số lượng</span><span>Thành tiền</span></div>
                <SmartCartItemCard
                  v-for="entry in myCartItems"
                  :key="entry.raw.id"
                  variant="group"
                  :selectable="false"
                  :removable="false"
                  :editable="canEdit"
                  :busy="busy"
                  :item="entry.view"
                  :increase-disabled="!!entry.reason"
                  :increase-title="entry.reason || undefined"
                  :seller-chip="hasPartnerSale ? productSeller(entry.raw.product).name : undefined"
                  @change-qty="setQuantity(entry.raw.productId, $event, entry.raw.unitId)"
                />
              </template>
              <template v-else>
              <div v-for="item in myMember.items" :key="item.id" class="gs-line" :class="{'gs-line-edit':canEdit}">
                <span class="gs-photo-tile" :data-v2-tone="packTones ? 'pack' : undefined" :style="photoFrame(item.product)"><CatalogProductArtwork class="gs-photo" :product="item.product"/></span>
                <div class="gs-item-name"><strong>{{item.product.name}}</strong><span class="gs-muted">{{item.product.unit}}<template v-if="!canEdit"> · SL {{item.quantity}}</template></span><small v-if="!groupStage && isOpen && item.quantity>1" class="gs-unit-calculation">{{formatMoney(item.product.price)}} × {{item.quantity}}</small><span v-if="hasPartnerSale" class="market-seller-chip">{{ productSeller(item.product).name }}</span></div>
                <strong class="gs-line-price">{{formatMoney(item.quantity*item.product.price)}}</strong>
                <QuantitySelector v-if="canEdit" class="gs-qty" :model-value="item.quantity" :min="0" :max="99" :disabled="busy"
                  :label="'Số lượng '+item.product.name" @update:model-value="setQuantity(item.productId,$event,item.unitId)" />
              </div>
              </template>
              <p v-if="!myMember.items.length" class="gs-muted">Chưa chọn sản phẩm.</p>
            </div>
            <div v-if="!openBasketWorkspace && !groupStage && isOpen && myMember" class="gs-own-subtotal"><small>Tạm tính của bạn</small><strong>{{formatMoney(memberItemTotal(myMember))}}</strong></div>
            <button v-if="canEdit" v-show="!openBasketWorkspace||ownBasketOpen" type="button" class="gs-button" :class="{'gs-primary':groupStage||!!groupQuantity}" :disabled="busy||!groupQuantity" @click="closeGroup">
              <LockKeyhole :size="16" aria-hidden="true"/>Xác nhận chọn xong
            </button>
            <p v-else-if="isOpen&&myMember?.readyAt&&readyCount<group.members.length" :class="stageRoom?'gs-room-ready-note':'gs-muted'" role="status">Bạn đã chốt. Đang chờ các thành viên còn lại.</p>
          </section>
          <section v-if="!group.isOwner&&group.status==='LOCKED'" class="gs-desk" role="status">
            <h2 id="gs-locked-heading" tabindex="-1">Giỏ hàng đã khóa</h2><p class="gs-muted">{{group.checkoutInProgress?'Trưởng nhóm đang đặt hàng.':'Chờ trưởng nhóm đặt cho cả nhóm.'}}</p>
          </section>
          <section v-if="reviewInline" class="gs-desk gs-checkout-delivery" :data-step="v1Review?'2':undefined" aria-labelledby="gs-checkout-delivery-title"
            :data-testid="quote?'group-payment-panel':undefined">

            <header class="gs-checkout-card-title" :class="{'dop-checkout-desktop-heading':v1Review}">
              <h2 id="gs-checkout-delivery-title" ref="reviewHeading" tabindex="-1"><template v-if="v1Review">{{quote?'Kiểm tra & xác nhận đơn':'Thông tin nhận hàng'}}</template><template v-else><span v-if="quote" class="sr-only">Kiểm tra · </span>Thông tin nhận hàng</template></h2>
              <span v-if="v1Review&&quote" class="gs-review-stage-label" role="status">Đã kiểm tra tổng tiền</span>
              <p class="gs-muted">{{ hasSelfFulfilledSale
                ? 'Quầy tự vận hành giao và thu tiền cho phần của mình theo thông tin bên dưới.'
                : 'DOP giao chung một lần theo thông tin bên dưới.' }}</p>
            </header>
            <DopCheckoutCard v-if="v1Review&&quote" :enabled="true">
            <DopCheckoutDisclosure v-if="v1Review&&quote" :title="quote?'Kiểm tra & xác nhận đơn':'Thông tin nhận hàng'" :summary="quote?'Đã kiểm tra tổng tiền':groupDeliveryComplete?'Đầy đủ':'Cần bổ sung'" :invalid="!groupDeliveryComplete" :icon="MapPin" controls="gs-delivery-panel" :expanded="groupDeliveryOpen" @toggle="groupDeliveryOpen=!groupDeliveryOpen"/>
            <div v-if="v1Review&&quote" id="gs-delivery-panel" class="gs-reviewed-delivery dop-checkout-collapsible-items" :data-expanded="groupDeliveryOpen">
              <div class="gs-reviewed-heading"><h3>Thông tin nhận hàng</h3><button type="button" class="gs-button gs-review-edit" aria-label="Sửa thông tin nhận hàng / voucher" @click="editDelivery"><Pencil :size="14" aria-hidden="true"/> Sửa</button></div>
              <dl><div><dt>Người nhận</dt><dd>{{delivery.recipient}}</dd></div><div><dt>Điện thoại</dt><dd>{{delivery.phone}}</dd></div><div><dt>Địa chỉ</dt><dd>{{delivery.address}}</dd></div><div class="dop-checkout-desktop-heading"><dt>Ưu đãi</dt><dd>{{voucher||'Không dùng mã DOP'}}<template v-if="hasPartnerSale"> · Xem chi tiết bên bán</template></dd></div></dl>
            </div>
            </DopCheckoutCard>
            <p v-if="v1Review&&!checkoutOnline" class="gs-muted" role="status">Mất kết nối mạng. Kết nối lại và kiểm tra tổng tiền trước khi đặt hàng.</p>
            <form v-show="!v1Review||!quote" id="group-delivery" class="gs-form group-order-checkout" novalidate @submit.prevent="previewQuote">
              <DopCheckoutCard :enabled="v1Review" class="gs-checkout-wide">
            <DopCheckoutDisclosure v-if="v1Review&&!quote" :title="quote?'Kiểm tra & xác nhận đơn':'Thông tin nhận hàng'" :summary="quote?'Đã kiểm tra tổng tiền':groupDeliveryComplete?'Đầy đủ':'Cần bổ sung'" :invalid="!groupDeliveryComplete" :icon="MapPin" controls="gs-delivery-panel" :expanded="groupDeliveryOpen" @toggle="groupDeliveryOpen=!groupDeliveryOpen"/>
              <DopCheckoutPanelBody :id="quote&&v1Review?'gs-edit-delivery-panel':'gs-delivery-panel'" :enabled="v1Review" :expanded="groupDeliveryOpen" class="gs-checkout-wide">
              <p v-if="v1Review" class="gs-muted dop-checkout-mobile-note">{{hasSelfFulfilledSale?'Quầy tự vận hành giao và thu tiền cho phần của mình.':'DOP giao chung một lần.'}}</p>
              <div v-if="v1Review && savedAddresses.length" class="gs-checkout-wide gs-address-choice">
                <DopSelect class="dop-form-select" :model-value="addressId" :options="savedAddressSelectOptions" label="Địa chỉ đã lưu" size="lg" :disabled="!!quote||busy" @change="chooseGroupAddress(String($event))" />
              </div>
              <p v-if="v1Review && addressFailure" class="gs-muted gs-checkout-wide">Chưa tải được địa chỉ đã lưu. Bạn vẫn có thể nhập địa chỉ mới.</p>
              <DopFormField v-if="v1Review" id="gs-recipient" class="gs-field" label="Người nhận" required error-id="gs-err-name" :error="deliveryErrors.name" :state="busy?'pending':'idle'" v-slot="{attrs}">
                <input v-bind="attrs" v-model="delivery.recipient" :readonly="!!quote||busy" required @input="clearDeliveryField('name')" @blur="checkDeliveryField('name')" class="gs-input" maxlength="200" autocomplete="name"/>
              </DopFormField>
              <div v-else class="gs-field"><label for="gs-recipient"><span><span>Người nhận</span><span v-if="v1Review" aria-hidden="true" class="gs-required"> *</span></span></label><input id="gs-recipient" v-model="delivery.recipient" :readonly="!!quote" :required="v1Review" :aria-invalid="v1Review&&deliveryErrors.name?'true':undefined" :aria-describedby="v1Review&&deliveryErrors.name?'gs-err-name':undefined" @input="clearDeliveryField('name')" @blur="checkDeliveryField('name')" class="gs-input" maxlength="200" autocomplete="name"/><small v-if="v1Review&&deliveryErrors.name" id="gs-err-name" class="gs-field-error" role="alert">{{deliveryErrors.name}}</small></div>
              <DopFormField v-if="v1Review" id="gs-phone" class="gs-field" label="Số điện thoại" required error-id="gs-err-phone" :error="deliveryErrors.phone" :state="busy?'pending':'idle'" v-slot="{attrs}">
                <input v-bind="attrs" v-model="delivery.phone" :readonly="!!quote||busy" required @input="clearDeliveryField('phone')" @blur="checkDeliveryField('phone')" class="gs-input" maxlength="30" inputmode="tel" autocomplete="tel"/>
              </DopFormField>
              <div v-else class="gs-field"><label for="gs-phone"><span><span>Số điện thoại</span><span v-if="v1Review" aria-hidden="true" class="gs-required"> *</span></span></label><input id="gs-phone" v-model="delivery.phone" :readonly="!!quote" :required="v1Review" :aria-invalid="v1Review&&deliveryErrors.phone?'true':undefined" :aria-describedby="v1Review&&deliveryErrors.phone?'gs-err-phone':undefined" @input="clearDeliveryField('phone')" @blur="checkDeliveryField('phone')" class="gs-input" maxlength="30" inputmode="tel" autocomplete="tel"/><small v-if="v1Review&&deliveryErrors.phone" id="gs-err-phone" class="gs-field-error" role="alert">{{deliveryErrors.phone}}</small></div>
              <DopFormField v-if="v1Review" id="gs-address" class="gs-field gs-checkout-wide" label="Địa chỉ giao hàng" required error-id="gs-err-street" :error="deliveryErrors.street" :state="busy?'pending':'idle'" v-slot="{attrs}">
                <textarea v-bind="attrs" v-model="delivery.address" :readonly="!!quote||busy" required @input="clearDeliveryField('street')" @blur="checkDeliveryField('street')" class="gs-input" rows="2" maxlength="500" autocomplete="street-address"></textarea>
              </DopFormField>
              <div v-else class="gs-field gs-checkout-wide"><label for="gs-address"><span><span>Địa chỉ giao hàng</span><span v-if="v1Review" aria-hidden="true" class="gs-required"> *</span></span></label><textarea id="gs-address" v-model="delivery.address" :readonly="!!quote" :required="v1Review" :aria-invalid="v1Review&&deliveryErrors.street?'true':undefined" :aria-describedby="v1Review&&deliveryErrors.street?'gs-err-street':undefined" @input="clearDeliveryField('street')" @blur="checkDeliveryField('street')" class="gs-input" rows="2" maxlength="500" autocomplete="street-address"></textarea><small v-if="v1Review&&deliveryErrors.street" id="gs-err-street" class="gs-field-error" role="alert">{{deliveryErrors.street}}</small></div>
              </DopCheckoutPanelBody>
              </DopCheckoutCard>
              <details v-if="acceptsDopVoucher || voucherGroups.length" class="gs-compact-summary gs-checkout-wide" :class="{'gs-v1-voucher-disclosure':v1Review}">
                <summary><Ticket v-if="v1Review" class="gs-voucher-icon" :size="20" aria-hidden="true"/>{{ quote && voucher ? "Mã ưu đãi · "+voucher : "Mã ưu đãi" }}<ChevronDown v-if="v1Review" class="gs-voucher-chevron" :size="18" aria-hidden="true"/></summary>
                <p v-if="hasPartnerSale" class="gs-muted">Mỗi mã chỉ áp dụng cho món của bên phát hành.</p>
                <p v-if="acceptsDopVoucher" class="purchase-note">Voucher DOP chỉ tính món lẻ nguyên giá. <template v-if="quote?.voucherEligibleSubtotal!==undefined">Giá trị hợp lệ: {{formatMoney(quote.voucherEligibleSubtotal)}}.</template></p>
                <DopFormField v-if="acceptsDopVoucher && v1Review" id="gs-voucher-dop" class="gs-field" :data-voucher-issuer="'dop'" :label="hasPartnerSale ? 'Voucher DOP Mart' : 'Mã ưu đãi'" :state="!!quote||busy?'readonly':'idle'" v-slot="{attrs}">
                  <input v-bind="attrs" v-model="voucher" @input="editVoucher" :readonly="!!quote||busy" class="gs-input" maxlength="50" placeholder="Không bắt buộc"/>
                </DopFormField>
                <label v-else-if="acceptsDopVoucher">{{ hasPartnerSale ? 'Voucher DOP Mart' : 'Mã ưu đãi' }}<input v-model="voucher" @input="editVoucher" :readonly="!!quote" class="gs-input" maxlength="50" placeholder="Không bắt buộc"/></label>
                <div v-if="acceptsDopVoucher" class="gs-muted">
                  <span v-if="voucherMode==='auto'">{{ quote && voucher ? 'Tự động áp dụng '+voucher : quote ? 'Chưa có mã phù hợp' : 'Tự động chọn mã tốt nhất khi kiểm tra' }}</span>
                  <button v-if="!quote && voucherMode!=='auto'" type="button" class="gs-link" :disabled="!groupStage&&busy" @click="autoVoucher">Tự động chọn mã tốt nhất</button>
                  <button v-if="!quote && (voucher || voucherMode==='auto')" type="button" class="gs-link" :disabled="!groupStage&&busy" @click="removeVoucher">Không dùng voucher</button>
                </div>
                <div v-for="seller in voucherGroups" :key="seller.storeId!">
                  <DopFormField v-if="v1Review" :id="'gs-voucher-partner-' + seller.storeId" class="gs-field" data-voucher-issuer="partner" :label="'Voucher · ' + seller.name" :state="!!quote||busy?'readonly':'idle'" v-slot="{attrs}">
                    <input v-bind="attrs" v-model="partnerVoucherInput[seller.storeId!]" :readonly="!!quote||busy" class="gs-input" maxlength="50" placeholder="Không bắt buộc"/>
                  </DopFormField>
                  <label v-else>Voucher · {{ seller.name }}
                    <input v-model="partnerVoucherInput[seller.storeId!]" :readonly="!!quote" class="gs-input" maxlength="50" placeholder="Không bắt buộc"/>
                  </label>
                  <PartnerVoucherChooser v-if="v1Review || packTones" :store-id="seller.storeId!" :code="partnerVoucherInput[seller.storeId!]"
                    :disabled="!!quote||busy" :error="partnerVoucherError?.storeId===seller.storeId?partnerVoucherError?.message:undefined"
                    @pick="if(groupStage||!busy){partnerVoucherInput[seller.storeId!]=$event;partnerVoucherError=null}"
                    @clear="if(groupStage||!busy){partnerVoucherInput[seller.storeId!]='';partnerVoucherError=null}" />
                </div>
              </details>
              <div class="gs-checkout-wide gs-checkout-edit">
                <button v-if="quote&&!v1Review" type="button" class="gs-link" @click="editDelivery">Sửa thông tin nhận hàng / voucher</button>
                <p v-else class="gs-muted">{{ hasSelfFulfilledSale ? 'Ghi rõ tầng, bàn hoặc phòng để các bên giao đúng chỗ.' : 'Ghi rõ tầng, bàn hoặc phòng để DOP giao tận nơi.' }}</p>
              </div>
            </form>
            <DopCheckoutCard :enabled="v1Review">
            <DopCheckoutDisclosure v-if="v1Review" title="Phương thức thanh toán" summary="COD · Trưởng nhóm thanh toán" :icon="Banknote" controls="gs-payment-panel" :expanded="groupPaymentOpen" @toggle="groupPaymentOpen=!groupPaymentOpen"/>
            <div :id="v1Review?'gs-payment-panel':undefined" class="gs-checkout-cod" :data-confirmed="v1Review&&!!quote" :class="{'dop-checkout-collapsible-items':v1Review}" :data-expanded="v1Review?groupPaymentOpen:undefined">
              <h3 :class="{'dop-checkout-desktop-heading':v1Review}">Phương thức thanh toán</h3>
              <p class="gs-flow-cod"><LockKeyhole :size="16" aria-hidden="true"/> Trưởng nhóm thanh toán khi nhận hàng (COD).</p><p v-if="!groupStage||packTones" class="gs-muted">Giỏ cá nhân của trưởng nhóm sẽ được dọn khi đặt đơn thành công.</p>
            </div>
            </DopCheckoutCard>
            <DopCheckoutCard v-if="v1Review&&quote&&(acceptsDopVoucher||voucherGroups.length)" :enabled="true">
              <DopCheckoutDisclosure title="Voucher" :summary="quote.merchandiseDiscount?'Giảm '+formatMoney(quote.merchandiseDiscount):'Không dùng mã'" :icon="Ticket" controls="gs-reviewed-voucher-panel" :expanded="groupVoucherOpen" @toggle="groupVoucherOpen=!groupVoucherOpen"/>
              <div id="gs-reviewed-voucher-panel" class="dop-checkout-mobile-note dop-checkout-collapsible-items gs-reviewed-voucher" :data-expanded="groupVoucherOpen">
                <p v-if="acceptsDopVoucher" class="gs-muted">DOP Mart · {{voucher||'Không dùng mã'}}</p>
                <p v-for="part in quotePartnerOrders" :key="part.partnerStoreId!" class="gs-muted">{{part.sellerName}} · {{part.voucherCode||'Không dùng mã'}}</p>
                <button type="button" class="gs-link" @click="editGroupVoucher">Sửa voucher</button>
              </div>
            </DopCheckoutCard>
          </section>
          <section v-if="!reviewInline&&stage==='delivery'" class="gs-desk" aria-label="Thông tin nhận hàng">
            <h2>Nhận hàng</h2>
            <p v-if="hasSelfFulfilledSale" class="gs-muted">Quầy tự vận hành giao và thu tiền cho phần của mình.</p>
            <p v-if="stageFlow" class="gs-flow-lead">DOP giao chung một lần theo thông tin bên dưới.</p>
            <form id="group-delivery" class="gs-form group-order-checkout" @submit.prevent="previewQuote">
              <label>Người nhận<input v-model="delivery.recipient" class="gs-input" maxlength="200" autocomplete="name"/></label>
              <label>Số điện thoại<input v-model="delivery.phone" class="gs-input" maxlength="30" inputmode="tel" autocomplete="tel"/></label>
              <label>Địa chỉ giao hàng<textarea v-model="delivery.address" class="gs-input" rows="2" maxlength="500" autocomplete="street-address"></textarea></label>
              <details v-if="acceptsDopVoucher || voucherGroups.length" class="gs-compact-summary">
                <summary>{{ quote && voucher ? "Mã ưu đãi · "+voucher : "Mã ưu đãi" }}</summary>
                <p v-if="hasPartnerSale" class="gs-muted">Mỗi mã chỉ áp dụng cho món của bên phát hành.</p>
                <p v-if="acceptsDopVoucher" class="purchase-note">Voucher DOP chỉ tính món lẻ nguyên giá. <template v-if="quote?.voucherEligibleSubtotal!==undefined">Giá trị hợp lệ: {{formatMoney(quote.voucherEligibleSubtotal)}}.</template></p>
                <label v-if="acceptsDopVoucher">{{ hasPartnerSale ? 'Voucher DOP Mart' : 'Mã ưu đãi' }}<input v-model="voucher" @input="editVoucher" class="gs-input" maxlength="50" placeholder="Không bắt buộc"/></label>
                <div v-if="acceptsDopVoucher" class="gs-muted">
                  <span v-if="voucherMode==='auto'">{{ quote && voucher ? 'Tự động áp dụng '+voucher : quote ? 'Chưa có mã phù hợp' : 'Tự động chọn mã tốt nhất khi kiểm tra' }}</span>
                  <button v-if="!quote && voucherMode!=='auto'" type="button" class="gs-link" @click="autoVoucher">Tự động chọn mã tốt nhất</button>
                  <button v-if="!quote && (voucher || voucherMode==='auto')" type="button" class="gs-link" @click="removeVoucher">Không dùng voucher</button>
                </div>
                <label v-for="seller in voucherGroups" :key="seller.storeId!">Voucher · {{ seller.name }}
                  <input v-model="partnerVoucherInput[seller.storeId!]" class="gs-input" maxlength="50" placeholder="Không bắt buộc"/>
                </label>
              </details>
            </form>
          </section>
          <section v-if="!reviewInline&&stage==='payment'&&quote" class="gs-desk" data-testid="group-payment-panel">
            <h2>Thanh toán</h2>
            <p :class="stageFlow?'gs-flow-cod':undefined">Trưởng nhóm thanh toán khi nhận hàng.</p><p v-if="!groupStage||packTones" class="gs-muted">Giỏ cá nhân của trưởng nhóm sẽ được dọn khi đặt đơn thành công.</p>
            <div class="gs-compact-summary">
              <h3>Thông tin nhận</h3>
              <p class="gs-muted">{{delivery.recipient}} · {{delivery.phone}}<br/>{{delivery.address}}</p>
              <button type="button" class="gs-link" @click="quote=null">Sửa thông tin nhận hàng / voucher</button>
            </div>
            <div v-if="!reviewInline" class="gs-compact-summary">
              <div class="gs-pair"><span>Tạm tính</span><strong>{{formatMoney(quote.subtotal)}}</strong></div>
              <div class="gs-pair"><span>Phí giao hàng</span><strong>{{quote.shippingFee===0?'Miễn phí':formatMoney(quote.shippingFee)}}</strong></div>
              <div v-if="quote.merchandiseDiscount" class="gs-pair"><span>{{ voucher ? "Ưu đãi · "+voucher : "Ưu đãi sản phẩm" }}</span><strong>−{{formatMoney(quote.merchandiseDiscount)}}</strong></div>
              <div v-if="quote.shippingDiscount" class="gs-pair"><span>Ưu đãi vận chuyển</span><strong>−{{formatMoney(quote.shippingDiscount)}}</strong></div>
            </div>
          </section>
          <section v-if="group.status==='ORDERED'" class="gs-desk" role="status">
            <h2 ref="placedHeading" :tabindex="groupStage?-1:undefined">{{finished?'Đơn nhóm đã kết thúc':'Đã đặt đơn nhóm'}}</h2>
            <p class="gs-muted gs-room-order-code">Mã đơn: {{group.orderId}}</p>
            <template v-if="group.order">
              <p data-testid="group-order-status">Trạng thái: {{fulfillmentLabels[group.order.status] || group.order.status}}</p>
              <ul v-if="sellerCommerce && group.order.sellerOrders?.length" class="market-seller-quote" aria-label="Trạng thái theo từng bên bán">
                <li v-for="seller in group.order.sellerOrders" :key="seller.id">
                  <span>{{ seller.sellerName }}</span><strong>{{ seller.status === 'cancelled' ? 'Không thu tiền' : formatMoney(seller.total) }}</strong>
                  <small>{{ fulfillmentLabels[seller.status] || seller.status }}</small>
                </li>
              </ul>
              <div class="gs-compact-summary">
                <div class="gs-pair"><span>Tạm tính</span><strong>{{formatMoney(group.order.subtotal)}}</strong></div>
                <div class="gs-pair"><span>Phí giao hàng</span><strong>{{group.order.shippingFee===0?'Miễn phí':formatMoney(group.order.shippingFee)}}</strong></div>
                <div v-if="group.order.merchandiseDiscount" class="gs-pair"><span>Ưu đãi sản phẩm</span><strong>−{{formatMoney(group.order.merchandiseDiscount)}}</strong></div>
                <div v-if="group.order.shippingDiscount" class="gs-pair"><span>Ưu đãi vận chuyển</span><strong>−{{formatMoney(group.order.shippingDiscount)}}</strong></div>
                <div class="gs-pair"><span>{{group.order.status==='cancelled'?'Giá trị đơn trước khi hủy':recordedSellerCancellation?'Tổng lúc đặt':'Tổng thanh toán COD'}}</span><strong>{{formatMoney(group.order.total)}}</strong></div>
                <div v-if="nonCancelledTotal !== null" class="gs-pair" data-testid="group-non-cancelled-total">
                  <span>Tổng phần đơn không hủy</span><strong>{{formatMoney(nonCancelledTotal)}}</strong>
                </div>
                <p v-if="group.order.status==='cancelled'" class="gs-muted">Không cần thanh toán.</p>
              </div>
            </template>
            <div v-if="group.isOwner" class="gs-actions">
              <RouterLink :to="{name:'orders', query:{order:group.orderId || group.order?.id || undefined}}" class="gs-link">Xem đơn hàng</RouterLink>
            </div>
          </section>
          <section v-if="group.status==='EXPIRED'" class="gs-desk"><h2 id="gs-terminal-heading" tabindex="-1">Nhóm đã hết giờ</h2><p class="gs-muted">Không có đơn được tạo. Hãy nhờ trưởng nhóm mở phiên mới.</p></section>
          <section v-if="group.status==='CANCELLED'" class="gs-desk" role="status"><h2 id="gs-terminal-heading" tabindex="-1">Nhóm đã hủy</h2><p class="gs-muted">{{group.isOwner?'Bạn đã hủy nhóm. Không có đơn được tạo; giỏ cá nhân vẫn giữ nguyên.':'Trưởng nhóm đã hủy nhóm. Không có đơn được tạo.'}}</p></section>
          <section v-if="groupStage&&canExit" class="gs-exit" :aria-label="group.isOwner?'Hủy nhóm':'Rời nhóm'">
            <button v-if="!exitConfirm" type="button" class="gs-link" @click="exitConfirm=true">{{group.isOwner?'Hủy nhóm':'Rời nhóm'}}</button>
            <div v-else class="gs-compact-summary gs-exit-confirm" role="group" :aria-label="group.isOwner?'Xác nhận hủy nhóm':'Xác nhận rời nhóm'">
              <h2>{{group.isOwner?'Hủy nhóm này?':'Rời nhóm này?'}}</h2>
              <p class="gs-muted">{{group.isOwner?'Nhóm giải tán: món mọi người đã chọn trong nhóm sẽ bị xóa, không ai đặt đơn được nữa. Giỏ cá nhân giữ nguyên.':'Món bạn đã chọn trong nhóm sẽ bị bỏ. Bạn có thể vào lại bằng link mời khi nhóm còn mở.'}}</p>
              <div class="gs-exit-actions">
                <button type="button" class="gs-button gs-danger purchase-btn-danger" :disabled="busy||!synchronized" @click="exitGroup" :aria-busy="!groupStage&&pendingGroupAction==='exit'||undefined">{{!groupStage&&pendingGroupAction==='exit'?(group.isOwner?'Đang hủy nhóm…':'Đang rời nhóm…'):group.isOwner?'Xác nhận hủy nhóm':'Xác nhận rời nhóm'}}</button>
                <button type="button" class="gs-button" :disabled="busy" @click="exitConfirm=false">Giữ nhóm</button>
              </div>
            </div>
          </section>
        </div>
        <span v-if="groupStage&&!group.isOwner" class="sr-only" role="status">{{stage==='order'?'Đơn nhóm đã được đặt.':''}}</span>
        <section v-if="!finished||roomWorkspace" class="gs-roster" :class="{'dop-checkout-card':v1Review}" :style="v1Review&&reviewRosterTop!==null?{'--gs-review-top':reviewRosterTop+'px'}:undefined" data-testid="group-cart-panel" :aria-label="v1Review?'Đơn hàng nhóm':'Giỏ hàng đồng nghiệp'">
          <DopCheckoutDisclosure v-if="v1Review" title="Đơn hàng nhóm" :summary="group.members.length+' thành viên · '+groupQuantity+' món'" :icon="UsersRound" controls="group-cart-items" :expanded="groupProductsOpen" @toggle="groupProductsOpen=!groupProductsOpen"/>
          <div class="gs-roster-heading" :class="{'dop-checkout-desktop-heading':v1Review}">
            <h2 v-if="roomWorkspace">Thành viên <span>· {{readyCount}}/{{group.members.length}} đã chốt</span></h2>
            <h2 v-else><UsersRound :size="19" aria-hidden="true"/> {{v1Review?'Đơn hàng nhóm':'Giỏ hàng đồng nghiệp'}}</h2>
            <p v-if="!roomWorkspace" class="gs-muted">{{readyCount}}/{{group.members.length}} đã chốt · {{groupQuantity}} món<span class="sr-only"> · {{realtime?'Đồng bộ trực tiếp':'Đồng bộ định kỳ'}}</span></p>
            <span v-else class="sr-only" role="status">{{ !synchronized ? 'Đang kết nối lại' : realtime ? 'Đồng bộ trực tiếp' : 'Đồng bộ định kỳ' }}</span>
            <div v-if="!groupStage&&isOpen&&group.isMember" class="gs-foot-total gs-roster-total"><span>Tổng đơn nhóm</span><strong>{{formatMoney(groupTotal)}}</strong></div>
          </div>
          <button type="button" v-if="!roomWorkspace&&reviewing&&!wide&&!v1Review" class="gs-button" :aria-expanded="showCart" aria-controls="group-cart-items" @click="showCart=!showCart">{{showCart?'Ẩn chi tiết':'Xem '+groupQuantity+' món'}}</button>
          <div v-if="!v1Review" class="gs-ready-progress" role="progressbar" aria-label="Thành viên đã sẵn sàng" :aria-valuenow="readyCount" :aria-valuemax="group.members.length" :aria-valuemin="0">
            <span :style="{width:readyProgress+'%'}"></span>
          </div>
          <div v-if="v1Review||roomWorkspace||!reviewing||wide||showCart" id="group-cart-items" ref="reviewListEl" :class="{'gs-v1-review-items':v1Review,'dop-checkout-collapsible-items':v1Review}" :data-expanded="v1Review?groupProductsOpen:undefined" :tabindex="v1Review&&reviewListScrollable?0:undefined" :role="v1Review&&reviewListScrollable?'region':undefined" :aria-label="v1Review?'Sản phẩm từng thành viên':undefined" :aria-describedby="v1Review&&reviewListScrollable?'gs-review-scroll-hint':undefined">
            <div v-for="(member,index) in rosterMembers"
              :key="member.id" class="gs-member" :class="{'gs-room-member':roomWorkspace}" :data-tone="roomWorkspace ? index % 4 : undefined">
              <div v-if="roomWorkspace" class="gs-room-member-row">
                <span class="gs-room-avatar" aria-hidden="true">{{memberInitial(member.customer.name)}}</span>
                <div class="gs-room-member-copy">
                  <strong>{{member.customer.name}}<template v-if="member.isMe"> (bạn)</template></strong>
                  <small>{{member.customerId===group.ownerId?'Trưởng nhóm · ':''}}{{ memberItemCount(member) ? memberItemCount(member)+' món · '+formatMoney(memberItemTotal(member)) : 'Chưa có món' }}</small>
                </div>
                <span class="gs-ready" :class="{'gs-ready-on':member.readyAt}"><Check v-if="member.readyAt" :size="13" aria-hidden="true"/>{{member.readyAt?'Đã chốt':'Đang chọn'}}</span>
                <button v-if="!member.isMe&&(member.items.length||(canRemove&&member.customerId!==group.ownerId))"
                  class="gs-room-member-toggle" type="button" :aria-expanded="roomMemberDetails===member.id"
                  :aria-controls="'gs-room-detail-'+member.id" :aria-label="'Xem chi tiết của '+member.customer.name"
                  @click="roomMemberDetails=roomMemberDetails===member.id?'':member.id;removeTarget=''">
                  <ChevronDown :size="17" aria-hidden="true"/>
                </button>
              </div>
              <div v-if="openBasketWorkspace" class="gs-basket-heading gs-peer-heading">
                <button type="button" class="gs-basket-toggle" :aria-expanded="peerBasketsOpenSet.has(member.id)" :aria-controls="'gs-peer-basket-'+member.id" :aria-label="'Giỏ hàng của '+member.customer.name" @click="togglePeer(member.id)">
                  <span class="gs-basket-title"><strong>{{member.customer.name}}</strong><small>{{memberItemCount(member)}} món</small></span>
                  <span class="gs-basket-end"><span class="gs-ready" :class="{'gs-ready-on':member.readyAt}">{{member.readyAt?'Đã chốt':'Đang chọn'}}</span><strong class="gs-colleague-subtotal">{{formatMoney(memberItemTotal(member))}}</strong></span>
                  <ChevronDown :size="18" class="gs-basket-chevron" aria-hidden="true"/>
                </button>
                <button v-if="canRemove&&member.customerId!==group.ownerId" type="button" class="gs-button gs-member-remove gs-mobile-managed" :aria-label="'Xóa '+member.customer.name+' khỏi nhóm'" aria-haspopup="dialog" :disabled="busy||!!removingMember" @click="promptRemove(member.id)"><UserRoundMinus :size="17" aria-hidden="true"/><span>Xóa thành viên</span></button>
              </div>
              <div v-else-if="!roomWorkspace" class="gs-member-head" :class="{'gs-v1-review-member-head':v1Review}">
                <div class="gs-name"><strong>{{member.customer.name}}<small v-if="v1Review&&member.isMe" class="gs-v1-own-label">Bạn</small></strong><small>{{member.customerId===group.ownerId?'Trưởng nhóm':(v1Review||(!groupStage&&isOpen))?'Thành viên':''}}<template v-if="v1Review||(!groupStage&&isOpen)"> · {{memberItemCount(member)}} món</template></small></div>
                <strong v-if="v1Review" class="gs-v1-review-member-total">{{formatMoney(memberItemTotal(member))}}</strong>
                <div v-else-if="!groupStage&&isOpen" class="gs-colleague-status"><span class="gs-ready" :class="{'gs-ready-on':member.readyAt}"><Check v-if="member.readyAt" :size="14" aria-hidden="true"/>{{member.readyAt?'Đã chốt':'Đang chọn'}}</span><strong class="gs-colleague-subtotal">{{formatMoney(memberItemTotal(member))}}</strong></div>
                <span v-else class="gs-ready" :class="{'gs-ready-on':member.readyAt}"><Check v-if="member.readyAt" :size="14" aria-hidden="true"/>{{member.readyAt?'Đã chốt':'Đang chọn'}}</span>
              </div>
              <div :id="openBasketWorkspace?'gs-peer-basket-'+member.id:roomWorkspace?'gs-room-detail-'+member.id:undefined"
                :class="roomWorkspace?'gs-room-member-details':openBasketWorkspace?'gs-peer-basket-content':undefined"
                :style="roomWorkspace||openBasketWorkspace?undefined:contentsStyle"
                v-show="!openBasketWorkspace||peerBasketsOpenSet.has(member.id)"
                :hidden="roomWorkspace&&(member.isMe||roomMemberDetails!==member.id)">
              <template v-if="!groupStage&&isOpen">
                <div v-if="member.items.length" class="cart25-table-head" aria-hidden="true"><span>Sản phẩm</span><span>Đơn giá</span><span>Số lượng</span><span>Thành tiền</span></div>
                <article v-for="item in member.items" :key="item.id" class="cart25-row gs-line">
                  <div class="cart25-product"><span class="cart25-image gs-photo-tile"><CatalogProductArtwork class="gs-photo" :product="item.product"/></span>
                    <div class="cart25-product-copy"><strong class="cart25-product-name">{{item.product.name}}</strong><div class="gs-cart-copy-meta"><span class="cart25-item-unit-badge">{{item.product.unit}}</span><span v-if="hasPartnerSale" class="market-seller-chip">{{productSeller(item.product).name}}</span></div>
                    </div>
                  </div>
                  <div class="gs-line-calculation">
                    <div class="cart25-quantity gs-qty"><span class="gs-read-quantity">{{item.quantity}}</span></div>
                    <div class="gs-calc-prices"><div class="gs-calc-operand"><div class="cart25-unit-price"><strong>{{formatMoney(item.product.price)}}</strong></div><span class="gs-calc-sign" aria-hidden="true">×</span></div>
                    <div class="gs-calc-result" role="group" aria-label="Thành tiền"><span class="gs-calc-sign" aria-hidden="true">=</span><strong class="cart25-line-total gs-line-price">{{formatMoney(item.quantity*item.product.price)}}</strong></div></div>
                  </div>

                </article>
              </template>
              <template v-else>
              <div v-for="item in member.items" :key="item.id" class="gs-line">
                <span class="gs-photo-tile" :data-v2-tone="packTones ? 'pack' : undefined" :style="photoFrame(item.product)"><CatalogProductArtwork class="gs-photo" :product="item.product"/></span>
                <div class="gs-item-name"><strong>{{item.product.name}}</strong><span class="gs-muted">{{item.product.unit}}<template v-if="!v1Review"> · SL {{item.quantity}}</template></span><small v-if="v1Review" class="checkout-line-calculation gs-review-compact-calc">{{formatMoney(item.product.price)}} × {{item.quantity}} =</small><small v-else-if="!groupStage&&isOpen&&item.quantity>1" class="gs-unit-calculation">{{formatMoney(item.product.price)}} × {{item.quantity}}</small><span v-if="hasPartnerSale" class="market-seller-chip">{{ productSeller(item.product).name }}</span></div>
                <span v-if="v1Review" class="checkout-line-calculation gs-review-wide-calc">{{formatMoney(item.product.price)}} × {{item.quantity}} =</span>
                <strong class="gs-line-price">{{formatMoney(item.quantity*item.product.price)}}</strong>
              </div>
              </template>
              <p v-if="!member.items.length" class="gs-muted">Chưa chọn món</p>
              <template v-if="!openBasketWorkspace&&canRemove&&member.customerId!==group.ownerId">
                <button v-if="!groupStage" type="button" class="gs-button gs-member-remove" aria-haspopup="dialog" :disabled="busy||!!removingMember" @click="promptRemove(member.id)"><UserRoundMinus :size="15" aria-hidden="true"/> Xóa khỏi nhóm</button>
                <div v-else-if="removeTarget===member.id" class="gs-compact-summary gs-remove-confirm" role="group" :aria-label="'Xác nhận xóa '+member.customer.name+' khỏi nhóm'">
                  <p>Xóa {{member.customer.name}} khỏi nhóm? Món họ đã chọn sẽ bị bỏ.</p>
                  <div class="gs-exit-actions">
                    <button type="button" class="gs-button gs-danger purchase-btn-danger" :disabled="busy||!synchronized" @click="removeMember(member.id)" :aria-busy="!groupStage&&pendingGroupAction==='remove'||undefined">{{!groupStage&&pendingGroupAction==='remove'?'Đang xóa…':'Xóa khỏi nhóm'}}</button>
                    <button type="button" class="gs-button" :disabled="busy" @click="removeTarget=''">Giữ lại</button>
                  </div>
                </div>
                <button v-else type="button" class="gs-link" @click="removeTarget=member.id">Xóa khỏi nhóm</button>
              </template>
              </div>
            </div>
            <p v-if="!v1Review&&!roomWorkspace&&group.members.length<=1" class="gs-muted">Chưa có đồng nghiệp tham gia.</p>
          </div>
          <p v-if="v1Review && reviewListScrollable" id="gs-review-scroll-hint" class="gs-review-scroll-hint"><ChevronDown :size="15" aria-hidden="true"/> Cuộn danh sách để xem đủ {{group.members.length}} thành viên · {{groupQuantity}} món</p>
          <div v-if="!roomWorkspace&&!reviewInline&&!reviewing&&(groupStage||stage==='cart'||!group.isMember)&&(groupStage||!isOpen||!group.isMember)" class="gs-foot-total"><span>{{ recordedSellerCancellation ? 'Tổng lúc đặt' : 'Tổng đơn nhóm' }}</span><strong>{{formatMoney(group.order?.total??groupTotal)}}</strong></div>
          <div v-if="!roomWorkspace&&group.isOwner&&stage==='cart'" class="gs-checkout-footer">
            <span v-if="!groupStage">Còn {{group.members.length-readyCount}} thành viên chưa chốt · thanh toán khi cả nhóm chốt.</span>
            <template v-else><span>Thanh toán sau khi cả nhóm chốt.</span><button type="button" class="gs-button gs-primary" disabled>Tiếp tục thanh toán</button></template>
          </div>
          <template v-if="v1Review">
            <p v-if="quote && quote.subtotal!==groupTotal" class="gs-muted" role="status">Giá vừa được cập nhật. Tổng thanh toán theo báo giá hệ thống bên dưới.</p>
            <div v-if="quote" class="gs-v1-review-costs">
              <div class="gs-pair"><span>Tạm tính</span><strong>{{formatMoney(quote.subtotal)}}</strong></div>
              <div class="gs-pair"><span>Phí giao hàng</span><strong>{{quote.shippingFee===0?'Miễn phí':formatMoney(quote.shippingFee)}}</strong></div>
              <div v-if="quote.merchandiseDiscount" class="gs-pair"><span>{{!hasPartnerSale&&voucher?'Ưu đãi · '+voucher:'Ưu đãi sản phẩm'}}</span><strong class="gs-v1-savings">−{{formatMoney(quote.merchandiseDiscount)}}</strong></div>
              <div v-if="quote.shippingDiscount" class="gs-pair"><span>Ưu đãi vận chuyển</span><strong class="gs-v1-savings">−{{formatMoney(quote.shippingDiscount)}}</strong></div>
            </div>
            <details v-if="quote&&hasPartnerSale&&quote.sellerOrders?.length" class="gs-v1-seller-costs" open>
              <summary>Thanh toán theo bên bán</summary>
              <div v-for="part in quote.sellerOrders" :key="part.partnerStoreId??'dop'" class="gs-pair">
                <span>{{part.sellerName}}<small v-if="part.voucherCode"> · {{part.voucherCode}}<template v-if="part.discount"> · giảm {{formatMoney(part.discount)}}</template></small></span><strong>{{formatMoney(part.total)}}</strong>
              </div>
            </details>
            <div class="purchase-action-bar purchase-mobile-rail gs-v1-review-rail" :data-reviewed="!!quote">
              <div class="purchase-rail-amount"><small>{{quote?'Tổng thanh toán (COD)':'Tạm tính cả nhóm'}}</small><strong>{{formatMoney(quote?.total??groupTotal)}}</strong></div>
              <DopAsyncButton v-if="stage==='delivery'" ref="reviewAction" type="submit" form="group-delivery" class="gs-button gs-primary purchase-btn purchase-btn-primary"
                :label="busy?'Đang kiểm tra…':'Kiểm tra tổng tiền'" :reserve-labels="reserveQuoteLabels" :phase="busy?'checking':'idle'" :disabled="reviewBusy"/>
              <DopAsyncButton v-else class="gs-button gs-primary purchase-btn purchase-btn-primary" :label="group.checkoutInProgress||busy?'Đang xử lý…':'Xác nhận đặt hàng (COD)'"
                :reserve-labels="reserveCheckoutLabels" :phase="group.checkoutInProgress||busy?'pending':'idle'" :disabled="reviewBusy" @click="checkout"/>
            </div>
          </template>
        </section>
        <section v-if="roomWorkspace" class="gs-room-summary" :class="{'gs-room-summary--checkout':reviewInline}"
          :aria-label="stage==='order'?(recordedSellerCancellation?'Tổng lúc đặt':'Tổng đơn nhóm'):quote?'Tổng thanh toán (COD)':'Tạm tính cả nhóm'">
          <div class="gs-room-summary-value">
            <span>{{stage==='order'?(recordedSellerCancellation?'Tổng lúc đặt':'Tổng đơn nhóm'):quote?'Tổng thanh toán (COD)':'Tạm tính cả nhóm'}}</span>
            <strong>{{formatMoney(group.order?.total??quote?.total??groupTotal)}}</strong>
            <div v-if="v1Review&&quote?.voucherRecommendation?.requiresConfirmation&&quote.voucherRecommendation.code!==voucher&&quote.voucherRecommendation.total<quote.total&&voucherMode==='auto'" class="gs-muted">
              {{quote.voucherRecommendation.code}} · giảm {{formatMoney(quote.voucherRecommendation.discount)}} · giới hạn lượt
              <button type="button" class="gs-link" :disabled="busy" @click="acceptLimitedVoucher(quote!.voucherRecommendation!.code)">Dùng mã này</button>
            </div>
            <small v-if="quote&&stage==='payment'&&quote.discount">{{ voucher ? (voucherMode==='auto' ? "Tự động áp " : "Đã áp ")+voucher+" · " : "Đã trừ ưu đãi " }}{{formatMoney(quote.discount)}}</small>
          </div>
          <p v-if="stageRoom&&group.isOwner">Chờ {{group.members.length-readyCount}} thành viên chốt để thanh toán.</p>
          <p v-else-if="stageRoom">{{readyCount}}/{{group.members.length}} đã chốt · Trưởng nhóm thanh toán.</p>
          <p v-else-if="stage==='order'">
            {{group.order?.status==='cancelled'?'Đơn đã hủy · Không cần thanh toán.':group.order ? (fulfillmentLabels[group.order.status]||group.order.status) : 'Đã đặt đơn nhóm.'}}
          </p>
          <p v-else-if="!group.isOwner">Trưởng nhóm thanh toán khi nhận hàng.</p>
          <template v-else-if="reviewInline">
            <details v-if="reviewItems.length" class="gs-review-items">
              <summary>
                <span>Chi tiết {{groupQuantity}} món và phí</span><ChevronDown :size="16" aria-hidden="true" />
              </summary>
              <ul>
                <template v-for="sellerGroup in sellerGroups" :key="sellerGroup.storeId ? 'seller:' + sellerGroup.storeId : 'dop'">
                  <li v-if="sellerGroup.name" class="market-seller-group">
                    <strong>{{ sellerGroup.name }}</strong><small>{{ sellerGroup.selfFulfilled ? 'Gian hàng tự giao' : 'DOP Mart giao' }}</small>
                  </li>
                  <li v-for="item in sellerGroup.lines" :key="item.id">
                    <span><strong>{{item.product.name}}</strong><small>{{item.product.unit}} · SL {{item.quantity}}</small></span>
                    <strong>{{formatMoney(item.quantity*item.product.price)}}</strong>
                  </li>
                </template>
              </ul>
              <dl class="gs-review-breakdown">
                <div class="gs-pair"><dt>Tạm tính</dt><dd>{{formatMoney(quote?.subtotal??groupTotal)}}</dd></div>
                <div class="gs-pair"><dt>Phí giao hàng</dt><dd>{{!quote?'Sau khi kiểm tra':quote.shippingFee===0?'Miễn phí':formatMoney(quote.shippingFee)}}</dd></div>
                <div v-if="quote?.merchandiseDiscount" class="gs-pair"><dt>Ưu đãi sản phẩm</dt><dd>−{{formatMoney(quote.merchandiseDiscount)}}</dd></div>
                <div v-if="quote?.shippingDiscount" class="gs-pair"><dt>Ưu đãi vận chuyển</dt><dd>−{{formatMoney(quote.shippingDiscount)}}</dd></div>
              </dl>
            </details>
            <button v-if="stage==='delivery'" ref="reviewAction" type="submit" form="group-delivery"
              class="gs-button gs-primary" :disabled="reviewBusy">Kiểm tra tổng tiền <ArrowRight :size="17" aria-hidden="true" /></button>
            <button v-else type="button" class="gs-button gs-primary" :disabled="reviewBusy" @click="checkout">
              <ShoppingBag :size="16" aria-hidden="true" />{{group.checkoutInProgress||busy?'Đang xử lý…':'Xác nhận đặt hàng (COD)'}}
            </button>
          </template>
          <RouterLink v-if="finished&&group.isOwner" to="/group-orders" class="gs-button">Lịch sử đơn nhóm</RouterLink>
        </section>
      </div>
    </template>
    <template v-if="group && !placedBoard && !focusState && !roomWorkspace && !v1Review && (!finished || group.isOwner) && (!group.isMember ? isOpen : stage!=='cart')" #footer>
      <div v-if="group.isMember&&!finished&&stage!=='cart'" class="gs-foot-total"><span>{{stage==='payment'?'Tổng thanh toán (COD)':recordedSellerCancellation?'Tổng lúc đặt':'Tổng đơn nhóm'}}</span><strong>{{formatMoney(group.order?.total??quote?.total??groupTotal)}}</strong></div>
      <button v-if="!group.isMember" type="button" class="gs-button gs-primary" :disabled="busy||!synchronized||!isOpen" @click="joinGroup">Tham gia nhóm</button>
      <button v-else-if="canEdit&&stage!=='cart'" type="button" class="gs-button gs-primary" :disabled="busy||!groupQuantity" @click="closeGroup"><LockKeyhole :size="16" aria-hidden="true"/>{{readyConfirm?'Xác nhận chốt':'Chốt phần của tôi'}}</button>
      <button v-else-if="stage==='delivery'" type="submit" form="group-delivery" class="gs-button gs-primary" :disabled="reviewBusy">Kiểm tra tổng tiền</button>
      <button v-else-if="stage==='payment'" type="button" class="gs-button gs-primary" :disabled="reviewBusy" @click="checkout"><ShoppingBag :size="16" aria-hidden="true"/>{{group.checkoutInProgress||busy?'Đang xử lý…':'Xác nhận đặt hàng (COD)'}}</button>
      <RouterLink v-else-if="finished&&group.isOwner" to="/group-orders" class="gs-button gs-primary">Lịch sử đơn nhóm</RouterLink>
    </template>
    <V1ConfirmationDialog v-if="!groupStage" :open="!!(exitConfirm&&group&&!localExitCompleted)" key="exit-confirm"
      :title="group?.isOwner?'Xác nhận hủy nhóm':'Xác nhận rời nhóm'"
      :message="group?.isOwner?'Nhóm sẽ giải tán và toàn bộ món đã chọn trong nhóm bị xóa. Giỏ cá nhân giữ nguyên.':'Món bạn đã chọn trong nhóm sẽ bị bỏ. Bạn có thể vào lại khi nhóm còn mở.'"
      :confirm-label="group?.isOwner?'Xác nhận hủy nhóm':'Xác nhận rời nhóm'" cancel-label="Giữ nhóm"
      :busy="busy" :can-confirm="canExit&&synchronized&&!exitIntent" :error="failure"
      :status="!synchronized?'Đang kết nối lại để xác nhận trạng thái nhóm.':''"
      @cancel="toggleExit" @confirm="exitGroup" />
    <V1ConfirmationDialog v-if="!groupStage" :open="localExitCompleted" key="exit-complete"
      title="Nhóm đã hủy" message="Đã hủy nhóm thành công. Không có đơn hàng được tạo; giỏ cá nhân vẫn giữ nguyên."
      success confirm-label="OK, về trang chủ" :busy="exitAckBusy" @confirm="acknowledgeCancellation" />
    <V1ConfirmationDialog v-if="!groupStage" :open="!!(removeTarget&&group)" key="remove-member"
      :title="'Xác nhận xóa '+removeName+' khỏi nhóm'" :message="'Món '+removeName+' đã chọn trong nhóm sẽ bị bỏ. Giỏ cá nhân của thành viên vẫn giữ nguyên.'"
      confirm-label="Xóa khỏi nhóm" cancel-label="Giữ lại" :busy="busy" :can-confirm="canRemove&&!removingMember"
      :error="failure" :status="!synchronized?'Đang kết nối lại để xác nhận trạng thái nhóm.':''"
      @cancel="removeTarget=''" @confirm="removeMember(removeTarget)" />
    <GroupReadyDialog v-if="!groupStage || (readyPopup&&readyConfirm&&group)" :open="!!(readyPopup&&readyConfirm&&group)" :owner="!!group?.isOwner"
      :last="readyCount===(group?.members?.length??0)-1" :quantity="readyDialogQty" :subtotal="readyDialogSubtotal"
      :busy="busy" :can-confirm="canEdit&&!!groupQuantity" :error="readyError"
      @cancel="dismissReadyConfirm" @confirm="confirmReady" />
  </GroupStudioShell>
</template>

<style scoped>
.gs-invite-row { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:8px; }
.gs-member { display:grid; gap:8px; padding-block:12px; border-top:1px solid var(--gs-line); }
.gs-member-head { display:flex; justify-content:space-between; align-items:center; gap:8px; }
.gs-name { display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 8px; min-width:0; overflow-wrap:anywhere; }
.gs-name small { color:var(--gs-muted); font-size:.78rem; }
.gs-ready { display:inline-flex; align-items:center; gap:5px; padding:3px 8px; border-radius:24px; background:var(--gs-control); font-size:.79rem; white-space:nowrap; }
.gs-ready-on { background:var(--gs-selected); }
.gs-line:not(.cart25-row) { display:grid; grid-template-columns:64px minmax(0,1fr) max-content; align-items:center; gap:10px; min-width:0; }
.gs-line .gs-photo { width:64px; height:64px; }
.gs-photo :deep(img) { filter:none; object-fit:contain; padding:4px; }
.gs-item-name { display:grid; min-width:0; overflow-wrap:anywhere; gap:2px; }
.gs-item-name strong { font-size:.91rem; }
.gs-line-price { white-space:nowrap; font-size:.91rem; font-variant-numeric:tabular-nums; }
.gs-qty:not(.cart25-quantity) { grid-column:2/4; justify-self:start; }
.gs-roster-heading { display:grid; gap:4px; }
.gs-own-member .gs-line + .gs-line:not(.cart25-row) { border-top:1px solid var(--gs-line); padding-top:8px; }
.gs-delivery-error { border-inline-start:3px solid var(--gs-line); padding-inline-start:10px; }
@media (min-width:1100px) {
  .gs-line-edit:not(.cart25-row) { grid-template-columns:64px minmax(0,1fr) max-content max-content; }
  .gs-line-edit:not(.cart25-row) .gs-qty { grid-column:auto; }
}
@media (max-width:640px) {
  .gs-line:not(.cart25-row) { grid-template-columns:52px minmax(0,1fr) max-content; }
  .gs-line .gs-photo { width:52px; height:52px; }
  /* Keep product, extended price and quantity visible without a third row. */
  .gs-line-edit:not(.cart25-row) {
    grid-template-columns:52px minmax(120px,1fr) minmax(0,max-content);
    gap:4px 8px;
  }
  .gs-line-edit:not(.cart25-row) .gs-photo { grid-area:1 / 1 / 3; }
  .gs-line-edit:not(.cart25-row) .gs-item-name { grid-area:1 / 2 / 2 / 4; }
  .gs-line-edit:not(.cart25-row) .gs-qty { grid-area:2 / 2; }
  .gs-line-edit:not(.cart25-row) .gs-line-price {
    grid-area:2 / 3;
    justify-self:end;
    text-align:end;
    white-space:normal;
    overflow-wrap:anywhere;
  }
}

/* V1 receipt follows the normal full-width commerce content area, regardless of member count. The isolated V3 stylesheet keeps its own compact layout. */
.gs-placed-board { display:grid;gap:clamp(14px,1.8vw,22px);min-width:0;width:100%;max-width:none;margin-inline:0; }
.gs-placed-overview { display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.05fr) minmax(228px,.9fr);gap:12px;align-items:start;padding:clamp(12px,1.4vw,18px);border:1px solid var(--commerce-line);border-radius:var(--commerce-panel-radius);background:var(--commerce-paper);min-width:0; }
.gs-placed-track { display:grid;align-content:start;gap:10px;min-width:0; }
.gs-placed-title { display:grid;gap:5px;justify-items:start;min-width:0;align-self:center; }
.gs-placed-kicker { display:flex;align-items:center;gap:6px;font-size:.75rem;font-weight:700;letter-spacing:.04em;color:var(--commerce-success); }
.gs-placed-title h1 { margin:0;font-size:clamp(1.15rem,1.9vw,1.65rem);line-height:1.2;overflow-wrap:anywhere; }
.gs-placed-code { display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 7px;min-width:0;color:var(--commerce-muted);font-size:.78rem;overflow-wrap:anywhere; }
.gs-placed-code strong { font-size:.78rem; }
.gs-placed-timeline-wrap { min-width:0; }
.gs-placed-timeline-wrap:not([data-status="cancelled"]) :deep(.customer212-tracking-message) { display:none; }
.gs-placed-actions { display:flex;flex-wrap:wrap;gap:6px;justify-content:start; }
.gs-placed-actions > .gs-button { min-height:44px;padding-inline:10px;font-size:.82rem; }
.gs-placed-payment { display:grid;align-content:start;gap:5px;padding:11px 13px;border:1px solid var(--commerce-line);border-radius:var(--commerce-control-radius);background:var(--commerce-neutral);min-width:0; }
.gs-placed-total { display:grid;gap:3px; }
.gs-placed-total span,.gs-placed-total small { color:var(--commerce-muted);font-size:.78rem; }
.gs-placed-total strong { color:var(--commerce-action);font-size:clamp(1.35rem,2vw,1.85rem);font-weight:700;font-variant-numeric:tabular-nums;line-height:1.2; }
.gs-placed-cost-detail summary { display:flex;justify-content:space-between;align-items:center;gap:8px;min-height:44px;font-size:.8rem;font-weight:700;cursor:pointer;color:var(--commerce-ink);list-style:none;border-top:1px solid var(--commerce-line);margin-top:4px; }
.gs-placed-cost-detail summary::-webkit-details-marker { display:none; }
.gs-placed-cost-detail[open] summary svg { transform:rotate(180deg); }
.gs-placed-cost { display:grid;margin:0;padding-top:7px;gap:6px; }
.gs-placed-cost div { display:flex;justify-content:space-between;gap:8px;align-items:start;font-size:.8rem; }
.gs-placed-cost dt { min-width:0;color:var(--commerce-muted); }
.gs-placed-cost dd { margin:0;white-space:nowrap;font-weight:700;font-variant-numeric:tabular-nums; }
.gs-placed-sellers,.gs-placed-legacy { padding:14px;border:1px solid var(--commerce-line);border-radius:var(--commerce-panel-radius);background:var(--commerce-paper);display:grid;gap:10px;min-width:0; }
.gs-placed-fallback-line { display:flex;align-items:start;justify-content:space-between;gap:10px;border-top:1px solid var(--commerce-line);padding-block-start:10px;font-size:.85rem; }
.gs-placed-fallback-line strong { white-space:nowrap; }
.gs-cart-sync { font-size:.83rem;color:var(--commerce-muted); }
.gs-cart-sync .gs-link { min-height:var(--commerce-touch, 44px);margin-inline-start:4px; }
.gs-button.gs-danger {
  background: color-mix(in srgb, var(--error) 9%, var(--commerce-paper));
  border-color: color-mix(in srgb, var(--error) 46%, var(--commerce-line));
  color: color-mix(in srgb, var(--error) 88%, var(--commerce-ink));
}
.gs-button.gs-danger:hover:not(:disabled) {
  background: var(--error);
  border-color: var(--error);
  color: var(--commerce-paper);
}
/* V1 placed order: one page heading, a packing workspace and a single
   payment/tracking sidebar. Keep the normal page gutters on every screen. */
.gs-placed-workspace :deep(.gs-inner) { padding-block-start:10px; }
.gs-placed-v1 { grid-template-columns:minmax(0,1fr) minmax(300px,clamp(300px,27vw,396px));gap:clamp(14px,1.5vw,22px);align-items:start; }
.gs-placed-v1 .gs-placed-overview { display:contents; }
.gs-placed-v1 .gs-placed-left,.gs-placed-v1 .gs-placed-summary { min-width:0;padding:16px;border:1px solid var(--commerce-line);border-radius:var(--commerce-panel-radius);background:var(--commerce-paper); }
.gs-placed-v1 .gs-placed-left { display:grid;grid-column:1;grid-row:1;gap:18px;align-content:start; }
.gs-placed-v1 .gs-placed-title { align-self:start;gap:5px;padding:0 0 16px;border-bottom:1px solid var(--commerce-line); }
.gs-placed-v1 .gs-placed-title h1 { font:var(--commerce-page-title-font);line-height:1.2; }
.gs-placed-v1 .gs-placed-code { font-size:.84rem;gap:5px 8px; }
.gs-placed-v1 .gs-placed-code strong { font-size:.84rem; }
.gs-placed-v1 .gs-placed-summary { grid-column:2;grid-row:1;display:grid;align-content:start;gap:14px;position:sticky;top:calc(var(--commerce-sticky-height,70px) + 12px); }
.gs-placed-v1 .gs-placed-summary-heading { margin:0;font:var(--commerce-panel-title-font); }
/* Only the enclosing summary is a card; the status, total and disclosure
   share its canvas and are divided by a single rule instead of inset cards. */
.gs-placed-v1 .gs-placed-track { gap:8px; }
.gs-placed-v1 .gs-placed-timeline-wrap :deep(.customer212-tracking) { background:transparent;border:0;border-radius:0;padding:0; }
.gs-placed-v1 .gs-placed-payment { padding:14px 0 0;background:transparent;border:0;border-top:1px solid var(--commerce-line);border-radius:0;gap:8px; }
.gs-placed-v1 .gs-placed-total { gap:4px; }
.gs-placed-v1 .gs-placed-total strong { font-size:clamp(24px,2vw,28px);font-weight:800; }
.gs-placed-v1 .gs-placed-actions { display:grid;grid-template-columns:minmax(0,1fr);gap:8px; }
.gs-placed-v1 .gs-placed-actions > .gs-button { width:100%;justify-content:center;min-height:46px;font-size:.9rem; }
.gs-placed-v1 .gs-placed-main { min-width:0;display:grid;align-content:start;gap:14px; }
.gs-placed-v1 #gs-placed-members-slot { min-width:0; }
.gs-placed-v1 .gs-placed-sellers,.gs-placed-v1 .gs-placed-legacy { min-width:0;padding:0;border:0;border-radius:0;background:transparent; }
@media(max-width:900px) {
  .gs-placed-v1 { grid-template-columns:minmax(0,1fr);grid-template-rows:none;gap:14px; }
  .gs-placed-v1 .gs-placed-left,.gs-placed-v1 .gs-placed-summary { padding:12px; }
  .gs-placed-v1 .gs-placed-left { grid-column:1;grid-row:1;gap:14px; }
  .gs-placed-v1 .gs-placed-title { padding-bottom:12px; }
  .gs-placed-v1 .gs-placed-summary { grid-column:1;grid-row:2;position:static;gap:10px; }
  .gs-placed-v1 .gs-placed-summary-heading { font:var(--commerce-panel-title-font); }
  .gs-placed-v1 .gs-placed-payment { gap:5px;padding:10px 0 0; }
  .gs-placed-v1 .gs-placed-total strong { font-size:24px; }
}
@media(max-width:900px){
  .gs-placed-overview { grid-template-columns:minmax(0,1fr) minmax(0,1fr); }
  .gs-placed-payment { grid-column:1/-1; }
  .gs-placed-total { grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:2px 8px; }
  .gs-placed-total small { grid-column:1/-1; }
}
@media(max-width:600px){
  .gs-placed-overview { grid-template-columns:minmax(0,1fr);padding:12px;gap:9px; }
  .gs-placed-title h1 { font-size:1.25rem; }
  .gs-placed-total strong { font-size:1.35rem; }
  .gs-placed-actions > .gs-button { flex:1 1 130px; }
}
</style>
