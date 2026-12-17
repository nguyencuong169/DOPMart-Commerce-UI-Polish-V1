import { ref, computed, watch } from 'vue';
import * as customer from '../services/customer';
import { products } from './catalog';
import { groupBrowseLabel, isGroupFinished } from '../utils/groupLifecycle';

type Snapshot = { isOwner?:boolean; order?:{status:string}|null; id:string; inviteCode:string; name:string; status:string; expiresAt:string; isMember:boolean; revision?:number; members:{isMe?:boolean;readyAt?:string|null;items:{productId:string;unitId?:string;quantity:number}[]}[] };
type GroupHistory = {id:string;inviteCode:string;name:string;status:string;expiresAt:string;isOwner:boolean;order?:{status:string;total:number}|null};
export const groupHistory=ref<GroupHistory[]>([]);
export const groupMenuVisible=computed(()=>!!activeGroup.value&&!isGroupFinished(activeGroup.value));
export async function refreshGroupHistory(){if(!customer.connected.value)return;try{const rows=await customer.request<GroupHistory[]>('/commerce/group-orders');if(customer.connected.value)groupHistory.value=rows;}catch{}}
const key='dop_group_shopping_v1';
export const activeGroup=ref<Snapshot|null>(null);
export const shoppingMode=ref<'personal'|'group'>('personal');
export const groupBusy=ref(false);
export const groupFresh=ref(false);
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
let refreshSequence=0;
let reconnect:ReturnType<typeof setTimeout>|undefined;
let reconnectDelay=1000;
function stopStream(){
 stream?.abort();stream=undefined;
 if(reconnect!==undefined)clearTimeout(reconnect);
 reconnect=undefined;
}
function startStream(id:string){
 stopStream();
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
export function canAddGroup(){const g=activeGroup.value;return !!(customer.connected.value&&groupFresh.value&&g?.isMember&&g.status==='OPEN'&&Date.parse(g.expiresAt)>Date.now()&&myGroupMember.value&&!myGroupMember.value.readyAt);}
function save(){try{if(activeGroup.value)localStorage.setItem(key,JSON.stringify({code:activeGroup.value.inviteCode,mode:shoppingMode.value}));else localStorage.removeItem(key);}catch{}}
export function forgetGroup(id:string){if(activeGroup.value?.id!==id)return;generation++;stopStream();pendingCode='';activeGroup.value=null;groupFresh.value=false;shoppingMode.value='personal';save();}
export function setShoppingMode(mode:'personal'|'group'){if(mode==='group'&&!canAddGroup())return;shoppingMode.value=mode;save();}
export function rememberGroup(next:Snapshot,{select=false}:{select?:boolean}={}){
 if(!next.isMember||!customer.connected.value)return;
 if(activeGroup.value?.id===next.id&&(next.revision??0)<(activeGroup.value.revision??0))return;
 if(activeGroup.value?.id!==next.id){if(!select&&activeGroup.value)return;generation++;stopStream();shoppingMode.value='personal';}
 if(isGroupFinished(next)){if(activeGroup.value?.id===next.id)forgetGroup(next.id);else if(!activeGroup.value&&pendingCode===next.inviteCode){pendingCode='';shoppingMode.value='personal';save();}void refreshGroupHistory();return;}
 activeGroup.value=next;groupFresh.value=true;
 if(next.status!=='OPEN')shoppingMode.value='personal';
 if(next.status==='ORDERED'&&!groupHistory.value.some(g=>g.id===next.id))void refreshGroupHistory();
 if(!stream&&reconnect===undefined&&['OPEN','LOCKED','ORDERED'].includes(next.status))startStream(next.id);
 if(!['OPEN','LOCKED','ORDERED'].includes(next.status))stopStream();
 save();
}
export async function refreshGroup(code=activeGroup.value?.inviteCode??pendingCode){
 if(!code||!customer.connected.value)return;
 const version=generation,sequence=++refreshSequence;
 try{const next=await customer.request<Snapshot>('/commerce/group-orders/invite/'+encodeURIComponent(code));
 if(version!==generation||sequence!==refreshSequence||!customer.connected.value)return;
 if(next.inviteCode!==code)return;
 if(!next.isMember){if(activeGroup.value)forgetGroup(activeGroup.value.id);else{pendingCode='';shoppingMode.value='personal';save();}return;}
 if(!activeGroup.value||activeGroup.value.inviteCode===code)rememberGroup(next);
 }catch(error){
  if(version!==generation||sequence!==refreshSequence)return;
  groupFresh.value=false;
  if((error as {status?:number}).status===404){
   if(activeGroup.value?.inviteCode===code)forgetGroup(activeGroup.value.id);
   else if(!activeGroup.value&&pendingCode===code){pendingCode='';save();}
  }
 }
}
export function restoreGroup(){
 if(restoreTask)return restoreTask;
 if(!customer.connected.value)return Promise.resolve();
 groupRestoring.value=true;
 restoreTask=(async()=>{try{const saved=JSON.parse(localStorage.getItem(key)||'null');if(!saved?.code)return;pendingCode=saved.code;if(saved.mode==='group')shoppingMode.value='group';await refreshGroup(saved.code);if(activeGroup.value?.inviteCode===saved.code&&saved.mode==='group'&&canAddGroup()){shoppingMode.value='group';save();}}catch{}finally{groupRestoring.value=false;}})().finally(()=>{restoreTask=undefined;});
 return restoreTask;
}
export async function addGroupProduct(id:string,qty:number,unitId?:string){
 if(groupBusy.value||groupRestoring.value)return false;
 groupBusy.value=true;
 try{const group=activeGroup.value;if(!group)return false;
 await refreshGroup(group.inviteCode);
 if(activeGroup.value?.id!==group.id||shoppingMode.value!=='group'||!canAddGroup())return false;
 const units=products.find(p=>p.id===id)?.units;
 const defaultId=units?.find(u=>u.isDefault)?.id??units?.find(u=>u.multiplier===1)?.id??'';
 const requested=unitId??defaultId;
 const mine=myGroupMember.value?.items??[];
 const row=mine.find(i=>i.productId===id&&(i.unitId??'')===requested)
   ??(requested===defaultId?mine.find(i=>i.productId===id&&!i.unitId):undefined);
 const old=row?.quantity??0;
 await customer.request('/commerce/group-orders/'+encodeURIComponent(group.id)+'/items/'+encodeURIComponent(id),'PUT',{unitId:row?.unitId??requested,quantity:old+qty,expectedQuantity:old});
 await refreshGroup(group.inviteCode);return true;
 }catch{await refreshGroup();return false;}finally{groupBusy.value=false;}
}
watch(customer.connected,(connected,wasConnected)=>{if(connected){void restoreGroup();void refreshGroupHistory();}else if(wasConnected){groupHistory.value=[];generation++;stopStream();pendingCode='';activeGroup.value=null;groupFresh.value=false;shoppingMode.value='personal';save();}},{flush:'sync',immediate:true});
