import { ref, computed, watch } from 'vue';
import * as customer from '../services/customer';
import { products, combos, homeComboPurchaseReason, refreshProducts, loadCombos } from './catalog';
import { reviewedSaleTerms, observedGroupSaleTerms } from '../utils/reviewedSaleTerms';
import type { CartItem } from '../types';
import { groupHomePurchasePlan, groupBasketProjection, type GroupPurchaseObservation } from '../utils/productPurchase';
import { groupBrowseLabel, isGroupFinished } from '../utils/groupLifecycle';

type Snapshot = { isOwner?:boolean; order?:{status:string}|null; id:string; inviteCode:string; name:string; status:string; expiresAt:string; isMember:boolean; revision?:number; members:{isMe?:boolean;readyAt?:string|null;items:Omit<GroupPurchaseObservation,'mine'>[]}[] };
type GroupHistory = {id:string;inviteCode:string;name:string;status:string;expiresAt:string;isOwner:boolean;order?:{status:string;total:number;sellerOrders?:{status:string;total:number}[]}|null};
export const groupHistory=ref<GroupHistory[]>([]);
export const groupMenuVisible=computed(()=>!!activeGroup.value&&!isGroupFinished(activeGroup.value));
const v1NetworkGuard=__STOREFRONT_DESIGN__==='v1';
const groupOnline=ref(!v1NetworkGuard||typeof navigator==='undefined'||navigator.onLine);
let networkEpoch=0;
let historySequence=0,appliedHistorySequence=0;
export async function refreshGroupHistory():Promise<boolean>{
 if(!customer.connected.value||!groupOnline.value)return false;
 const session=customer.sessionRevision(),sequence=++historySequence,epoch=networkEpoch;
 try{
  const rows=await customer.request<GroupHistory[]>('/commerce/group-orders');
  if(!customer.connected.value||session!==customer.sessionRevision()||!groupOnline.value||epoch!==networkEpoch)return false;
  if(sequence>appliedHistorySequence){groupHistory.value=rows;appliedHistorySequence=sequence;}
  return true;
 }catch{return false;}
}
const key='dop_group_shopping_v1';
export const activeGroup=ref<Snapshot|null>(null);
function persistedTarget(): {code?:string;mode?:string;target?:string} {
 try{return JSON.parse(localStorage.getItem(key)||'null')??{};}catch{return {};}
}
const initialTarget=persistedTarget();
const groupTarget=ref(initialTarget.mode==='group'?(initialTarget.target||initialTarget.code||''):'');
export const shoppingMode=computed(()=>groupTarget.value?'group':'personal');
export const shoppingForGroup=computed(()=>shoppingMode.value==='group');
export const shoppingGroupCode=computed(()=>groupTarget.value);
export const groupBusy=ref(false);
export const groupFresh=ref(false);
// Only the mounted room owns this marker; never store delivery fields here.
export const groupCheckoutRoom=ref<string|null>(null);
const browseTime=ref(Date.now());
export const browseGroup=computed(()=>{
 const group=activeGroup.value;
 const label=group&&groupFresh.value?groupBrowseLabel(group,browseTime.value):'';
 return group&&label?{code:group.inviteCode,label}:null;
});
let browseExpiry:ReturnType<typeof setTimeout>|undefined;
watch(activeGroup,(group)=>{
 clearTimeout(browseExpiry);
 browseTime.value=Date.now();
 if(group?.status==='OPEN'){
  const delay=Date.parse(group.expiresAt)-browseTime.value;
  if(delay>0)browseExpiry=setTimeout(()=>{browseTime.value=Date.now();void refreshGroup();},delay+20);
 }
},{flush:'sync'});
let generation=0;
let pendingCode='';
let restoreTask:Promise<void>|undefined;
export const groupRestoring=ref(false);
let stream:AbortController|undefined;
let pageOwnedStreamId:string|null=null;
let refreshSequence=0;
let settledRefreshSequence=0;
let reconnect:ReturnType<typeof setTimeout>|undefined;
let reconnectDelay=1000;
function stopStream(){
 stream?.abort();stream=undefined;
 if(reconnect!==undefined)clearTimeout(reconnect);
 reconnect=undefined;
}
export function setGroupPageStreamOwner(id:string|null){
 pageOwnedStreamId=id;
 const active=activeGroup.value;
 if(id&&active?.id===id){stopStream();return;}
 if(!id&&groupOnline.value&&active&&!stream&&reconnect===undefined&&customer.connected.value&&['OPEN','LOCKED','ORDERED'].includes(active.status)){
  startStream(active.id);
 }
}
function startStream(id:string){
 stopStream();
 if(pageOwnedStreamId===id||!groupOnline.value)return;
 const controller=new AbortController();
 stream=controller;
 void customer.streamGroupEvents(id,controller.signal,kind=>{
  if(controller.signal.aborted)return;
  reconnectDelay=1000;
  if(kind==='sync')void refreshGroup();
 }).catch(()=>{}).finally(()=>{
  if(stream!==controller)return;
  stream=undefined;groupFresh.value=false;
  if(activeGroup.value?.id!==id||!customer.connected.value)return;
  reconnect=setTimeout(()=>{
   reconnect=undefined;
   if(activeGroup.value?.id!==id||!customer.connected.value)return;
   startStream(id);void refreshGroup();
  },reconnectDelay);
  reconnectDelay=Math.min(15000,reconnectDelay*2);
 });
}
export const myGroupMember=computed(()=>activeGroup.value?.members.find(m=>m.isMe));
export const groupCount=computed(()=>myGroupMember.value?.items.reduce((n,i)=>n+i.quantity,0)??0);
export function canAddGroup(){const g=activeGroup.value;return !!(customer.connected.value&&groupOnline.value&&groupFresh.value&&g?.isMember&&g.status==='OPEN'&&Date.parse(g.expiresAt)>Math.max(browseTime.value,Date.now())&&myGroupMember.value&&!myGroupMember.value.readyAt);}
export const canShopForGroup=computed(()=>!!groupTarget.value&&activeGroup.value?.inviteCode===groupTarget.value&&!groupRestoring.value&&canAddGroup());
function save(){
 try{
  const code=activeGroup.value?.inviteCode||pendingCode;
  if(code||groupTarget.value)localStorage.setItem(key,JSON.stringify({code,mode:shoppingMode.value,target:groupTarget.value}));
  else localStorage.removeItem(key);
 }catch{}
}
function discardGroup(code:string){
 if(activeGroup.value?.inviteCode===code){
  generation++;stopStream();activeGroup.value=null;groupFresh.value=false;
 }
 if(pendingCode===code)pendingCode='';
 if(groupTarget.value===code)groupTarget.value='';
 save();
}
/** After leaving a group, drop its local state (stream, target, snapshot). */
export function forgetGroup(code:string){discardGroup(code);}
export function setShoppingMode(mode:'personal'|'group'){
 if(mode==='group'&&!canAddGroup())return false;
 groupTarget.value=mode==='group'?activeGroup.value!.inviteCode:'';
 save();return true;
}
export function rememberGroup(next:Snapshot,{select=false}:{select?:boolean}={}){
 if(!next.isMember||!customer.connected.value)return;
 if(activeGroup.value?.id===next.id&&(next.revision??0)<(activeGroup.value.revision??0))return;
 if(activeGroup.value?.id!==next.id){if(!select&&activeGroup.value)return;generation++;stopStream();}
 if(isGroupFinished(next)){discardGroup(next.inviteCode);void refreshGroupHistory();return;}
 // An authoritative placed order ends its shopping mode, not its tracking.
 // Never clear a different room's selection or switch on an unverified read.
 if(v1NetworkGuard&&next.status==='ORDERED'&&groupTarget.value===next.inviteCode)groupTarget.value='';
 activeGroup.value=next;groupFresh.value=groupOnline.value;
 if(next.status==='ORDERED'&&!groupHistory.value.some(g=>g.id===next.id))void refreshGroupHistory();
 if(!stream&&reconnect===undefined&&pageOwnedStreamId!==next.id&&['OPEN','LOCKED','ORDERED'].includes(next.status))startStream(next.id);
 if(!['OPEN','LOCKED','ORDERED'].includes(next.status))stopStream();
 save();
}
export async function refreshGroup(code=activeGroup.value?.inviteCode??pendingCode){
 if(!code||!customer.connected.value||!groupOnline.value)return;
 const version=generation,sequence=++refreshSequence,epoch=networkEpoch;
 try{const next=await customer.request<Snapshot>('/commerce/group-orders/invite/'+encodeURIComponent(code));
 if(version!==generation||!customer.connected.value||!groupOnline.value||epoch!==networkEpoch)return;
 if(next.inviteCode!==code)return;
 // A newer SSE read may still be in flight when a confirmed write's read returns.
 // In V1 accept that authorized snapshot unless a newer read has already settled.
 // Membership loss and errors still require the latest request.
 if(sequence!==refreshSequence&&(__STOREFRONT_DESIGN__!=='v1'||sequence<settledRefreshSequence||
    !next.isMember||activeGroup.value?.inviteCode!==code))return;
 settledRefreshSequence=sequence;
 if(!next.isMember){discardGroup(code);return;}
 if(!activeGroup.value||activeGroup.value.inviteCode===code)rememberGroup(next);
 }catch(error){
  if(version!==generation||sequence!==refreshSequence||epoch!==networkEpoch)return;
  settledRefreshSequence=sequence;
  groupFresh.value=false;
  if((error as {status?:number}).status===404)discardGroup(code);
 }
}
export function restoreGroup(){
 if(restoreTask)return restoreTask;
 if(!customer.connected.value||!groupOnline.value)return Promise.resolve();
 groupRestoring.value=true;
 restoreTask=(async()=>{
  try{
   const saved=persistedTarget();
   const code=saved.code||(saved.mode==='group'?saved.target:'');
   if(!code)return;
   pendingCode=code;
   await refreshGroup(code);
   if(pendingCode===code)pendingCode='';
  }finally{groupRestoring.value=false;}
 })().finally(()=>{restoreTask=undefined;});
 return restoreTask;
}
function defaultUnitId(productId:string) {
 const units=products.find(p=>p.id===productId)?.units;
 return units?.find(u=>u.isDefault)?.id??units?.[0]?.id??'';
}

// For the browsing UI only. Legacy empty IDs mean the default unit.
/** Snapshot lines for one destination; other members count against shared stock. */
export function groupSnapshotLines(code:string,mine=true):CartItem[]{
 if(activeGroup.value?.inviteCode!==code)return [];
 return activeGroup.value.members.filter(m=>Boolean(m.isMe)===mine).flatMap(m=>m.items.map(row=>{
  const product=products.find(p=>p.id===row.productId);
  const unitId=row.unitId||defaultUnitId(row.productId);
  const unit=product?.units?.find(u=>u.id===unitId);
  return {id:unitId?`${row.productId}:${unitId}`:row.productId,productId:row.productId,unitId,
    unitMultiplier:__STOREFRONT_DESIGN__==='v1' && row.unitMultiplier!==undefined ? row.unitMultiplier??undefined : unit?.multiplier??1,unitPrice:row.product?.price??unit?.price??product?.price,
    qty:row.quantity,checked:true,stock:product?.inventory?.availableQuantity??product?.inventory?.quantity??0};
 }));
}
export const groupCartLines=computed<CartItem[]>(()=>groupSnapshotLines(groupTarget.value));

// Only the selected, fresh, authorized room contributes Home purchase evidence.
// Do not merge selected-pack prices into the global catalogue.
export const homeGroupObservations=computed<GroupPurchaseObservation[]>(()=>{
 const room=activeGroup.value;
 if(!groupFresh.value || !customer.connected.value || !room?.isMember || room.inviteCode!==groupTarget.value)return [];
 return room.members.flatMap(member=>member.items.map(row=>({...row,mine:!!member.isMe})));
});
export const homeGroupPurchaseBasket=computed(()=>{
  const basket=groupBasketProjection(products,homeGroupObservations.value);
  // A separately refreshed public artwork definition can already prove
  // that a combo in the group no longer matches the product snapshot.
  const mismatches=combos.flatMap(definition=>{
    const id=definition.id.startsWith('combo:')?definition.id:'combo:'+definition.id;
    const signature=basket.catalog.get(id)?.comboPurchase?.signature;
    return basket.rowsById.has(id)&&signature&&definition.offerSignature&&signature!==definition.offerSignature
      ? [JSON.stringify([id,signature,definition.offerSignature])] : [];
  }).sort().join('|');
  return {...basket,conflicts:[basket.conflicts,mismatches].filter(Boolean).join('|')};
});
export const homeGroupCatalogConflicts=computed(()=>{
  const conflict=homeGroupPurchaseBasket.value.conflicts;
  return conflict?JSON.stringify([activeGroup.value?.id,conflict]):'';
});

export async function changeGroupProduct(id:string,delta:number,unitId:string|undefined,target:string,verifyHomeIncrease=false,saleTerms?:string,validRoute?:()=>boolean){
 if(!target||target!==groupTarget.value||groupBusy.value||groupRestoring.value||!canShopForGroup.value)return false;
 const group=activeGroup.value;
 if(!group||!Number.isSafeInteger(delta)||delta===0)return false;
 // Freeze the terms shown when the user clicked, not whichever combo
 // happens to be in the catalogue after the asynchronous group preflight.
 const session=customer.sessionRevision(),roomGeneration=generation;
 const stillHomeContext=()=>!verifyHomeIncrease||(session===customer.sessionRevision()&&roomGeneration===generation&&target===groupTarget.value&&activeGroup.value?.id===group.id);
 const reviewed=verifyHomeIncrease&&delta>0?products.find(p=>p.id===id):undefined;
 const signature=reviewed?.category==='combo'?reviewed.comboPurchase?.signature:undefined;
 const terms=reviewed?.category==='combo'?JSON.stringify([reviewed.price,reviewed.oldPrice,reviewed.name,reviewed.comboItems,signature]):undefined;
 let attempted:{unitId:string;quantity:number}|undefined;
 groupBusy.value=true;
 try{
  await refreshGroup(target);
  if(activeGroup.value?.id!==group.id||target!==groupTarget.value||!canShopForGroup.value||!stillHomeContext())return false;
  const defaultId=defaultUnitId(id),requested=unitId||defaultId;
  const mine=myGroupMember.value?.items??[];
  const row=mine.find(i=>i.productId===id&&(i.unitId??'')===requested)
    ??(requested===defaultId?mine.find(i=>i.productId===id&&!i.unitId):undefined);
  const old=row?.quantity??0,quantity=old+delta;
  if(quantity<0||quantity>99)return false;
  if(verifyHomeIncrease&&delta>0){
    const product=products.find(p=>p.id===id);
    if(!product || (requested && !product.units?.some(u=>u.id===requested)))return false;
    if(saleTerms&&reviewedSaleTerms(product,requested)!==saleTerms){await refreshProducts();return false;}
    if(product.category==='combo' && ((product.id.startsWith('combo:')&&!signature) || homeComboPurchaseReason(product) ||
      JSON.stringify([product.price,product.oldPrice,product.name,product.comboItems,product.comboPurchase?.signature])!==terms))return false;
    const plan=groupHomePurchasePlan(product,groupCartLines.value,homeGroupObservations.value,delta,product.units?.find(u=>u.id===requested),homeGroupPurchaseBasket.value);
    if(plan.maxAdd<delta)return false;
  }
  if((v1NetworkGuard&&(!groupOnline.value||!canShopForGroup.value))||(validRoute&&!validRoute()))return false;
  attempted={unitId:row?.unitId??requested,quantity};
  await customer.request('/commerce/group-orders/'+encodeURIComponent(group.id)+'/items/'+encodeURIComponent(id),'PUT',{unitId:row?.unitId??requested,quantity,expectedQuantity:old,...(signature?{expectedOfferSignature:signature}:{}),...(saleTerms?{expectedSaleTerms:saleTerms}:{})});
  if(!stillHomeContext())return false;
  await refreshGroup(target);
  if(!verifyHomeIncrease)return true;
  if(!stillHomeContext()||!groupFresh.value)return false;
  const confirmed=myGroupMember.value?.items.find(i=>i.productId===id&&(i.unitId??'')===(row?.unitId??requested));
  const confirmedQuantity=(confirmed?.quantity??0)===quantity;
  if(confirmedQuantity&&((signature&&confirmed?.product?.comboPurchase?.signature!==signature)||(saleTerms&&observedGroupSaleTerms(confirmed)!==saleTerms))){
    // The write may have committed before a subsequent admin edit. The
    // acknowledgement is not confirmation that the reviewed offer is still
    // current. Show the new terms and ask the shopper to review, never replay.
    await Promise.all([refreshProducts(),...(signature?[loadCombos(true)]:[])]);
    return false;
  }
  return confirmedQuantity;
 }catch(error){
    if(!stillHomeContext())return false;
    await refreshGroup(target);
    if(saleTerms&&attempted&&stillHomeContext()&&groupFresh.value){
      const status=(error as {status?:number})?.status;
      const uncertain=!status||status===408||status>=500;
      const confirmed=myGroupMember.value?.items.find(i=>i.productId===id&&(i.unitId??'')===attempted!.unitId);
      if(uncertain&&confirmed?.quantity===attempted.quantity&&observedGroupSaleTerms(confirmed)===saleTerms)return true;
    }
    // No write replay on a changed or uncertain combo offer. Reconcile the
    // public terms/artwork so a new explicit click sees the current offer.
    if(verifyHomeIncrease&&delta>0&&(reviewed?.category==='combo'||saleTerms))await Promise.all([refreshProducts(),...(reviewed?.category==='combo'?[loadCombos(true)]:[])]);
    return false;
 }finally{groupBusy.value=false;}
}
watch(customer.connected,(connected,wasConnected)=>{
 if(connected){void restoreGroup();void refreshGroupHistory();}
 else if(wasConnected){groupHistory.value=[];generation++;stopStream();pendingCode='';activeGroup.value=null;groupFresh.value=false;groupTarget.value='';save();}
},{flush:'sync',immediate:true});

// The selected group is a persistent shopping destination. A connectivity
// change must pause it immediately, not silently switch writes to personal.
if(v1NetworkGuard&&typeof window!=='undefined'&&typeof navigator!=='undefined'){
  window.addEventListener('offline',()=>{
    networkEpoch++;groupOnline.value=false;groupFresh.value=false;stopStream();
  });
  window.addEventListener('online',()=>{
    networkEpoch++;groupOnline.value=true;
    if(customer.connected.value){
      if(activeGroup.value)void refreshGroup();
      else if(restoreTask)void restoreTask.finally(()=>{
        if(groupOnline.value&&customer.connected.value&&!activeGroup.value)void restoreGroup();
      });
      else void restoreGroup();
      void refreshGroupHistory();
    }
  });
}
