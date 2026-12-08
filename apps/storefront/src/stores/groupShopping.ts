import { ref, computed, watch } from 'vue';
import * as customer from '../services/customer';

type Snapshot = { id:string; inviteCode:string; name:string; status:string; expiresAt:string; isMember:boolean; revision?:number; members:{isMe?:boolean;readyAt?:string|null;items:{productId:string;quantity:number}[]}[] };
const key='dop_group_shopping_v1';
export const activeGroup=ref<Snapshot|null>(null);
export const shoppingMode=ref<'personal'|'group'>('personal');
export const groupBusy=ref(false);
export const groupFresh=ref(false);
let generation=0;
let pendingCode='';
export const myGroupMember=computed(()=>activeGroup.value?.members.find(m=>m.isMe));
export const groupCount=computed(()=>myGroupMember.value?.items.reduce((n,i)=>n+i.quantity,0)??0);
export function canAddGroup(){const g=activeGroup.value;return !!(customer.connected.value&&groupFresh.value&&g?.isMember&&g.status==='OPEN'&&Date.parse(g.expiresAt)>Date.now()&&myGroupMember.value&&!myGroupMember.value.readyAt);}
function save(){try{if(activeGroup.value)localStorage.setItem(key,JSON.stringify({code:activeGroup.value.inviteCode,mode:shoppingMode.value}));else localStorage.removeItem(key);}catch{}}
export function setShoppingMode(mode:'personal'|'group'){if(mode==='group'&&!canAddGroup())return;shoppingMode.value=mode;save();}
export function rememberGroup(next:Snapshot,activate=false){
 if(!next.isMember||!customer.connected.value)return;
 if(activeGroup.value?.id===next.id&&(next.revision??0)<(activeGroup.value.revision??0))return;
 if(activeGroup.value?.id!==next.id){if(!activate&&activeGroup.value)return;generation++;shoppingMode.value='personal';}
 activeGroup.value=next;groupFresh.value=true;
 if(activate&&canAddGroup())shoppingMode.value='group';
 save();
}
export async function refreshGroup(code=activeGroup.value?.inviteCode??pendingCode){
 if(!code||!customer.connected.value)return;
 const version=generation;
 try{const next=await customer.request<Snapshot>('/commerce/group-orders/invite/'+encodeURIComponent(code));
 if(version!==generation||!customer.connected.value)return;
 if(!next.isMember){groupFresh.value=false;return;}
 if(!activeGroup.value||activeGroup.value.inviteCode===code)rememberGroup(next);
 }catch{if(version===generation)groupFresh.value=false;}
}
export async function restoreGroup(){
 if(!customer.connected.value)return;
 try{const saved=JSON.parse(localStorage.getItem(key)||'null');if(!saved?.code)return;pendingCode=saved.code;await refreshGroup(saved.code);if(activeGroup.value&&saved.mode==='group')setShoppingMode('group');}catch{}
}
export async function addGroupProduct(id:string,qty:number){
 if(groupBusy.value)return false;
 groupBusy.value=true;
 try{const group=activeGroup.value;if(!group)return false;
 await refreshGroup(group.inviteCode);
 if(activeGroup.value?.id!==group.id||shoppingMode.value!=='group'||!canAddGroup())return false;
 const old=myGroupMember.value?.items.find(i=>i.productId===id)?.quantity??0;
 await customer.request('/commerce/group-orders/'+encodeURIComponent(group.id)+'/items/'+encodeURIComponent(id),'PUT',{quantity:old+qty,expectedQuantity:old});
 await refreshGroup(group.inviteCode);return true;
 }catch{await refreshGroup();return false;}finally{groupBusy.value=false;}
}
watch(customer.connected,(connected)=>{if(connected){void restoreGroup();}else{generation++;pendingCode='';activeGroup.value=null;groupFresh.value=false;shoppingMode.value='personal';save();}});
