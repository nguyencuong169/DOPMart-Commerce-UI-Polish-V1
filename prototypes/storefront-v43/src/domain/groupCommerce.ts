import { isGroupFinished } from '../../../../apps/storefront/src/utils/groupLifecycle.ts'

type Group = {
 id:string; inviteCode:string; status:string; expiresAt:string; revision?:number
 isOwner?:boolean; isMember?:boolean; checkoutInProgress?:boolean
 order?:{status:string}|null
 members?:{isMe?:boolean;readyAt?:string|null}[]
}
export { isGroupFinished }
export const groupIsOpen=(g:Group|null,now=Date.now())=>!!g&&g.status==='OPEN'&&Date.parse(g.expiresAt)>now
export const canEditGroup=(g:Group|null,now=Date.now())=>groupIsOpen(g,now)&&!!g?.isMember&&!!g.members?.some(m=>m.isMe&&!m.readyAt)
export const canCheckoutGroup=(g:Group|null)=>!!g?.isOwner&&!!g.isMember&&g.status==='LOCKED'&&!g.checkoutInProgress
export const acceptsGroupSnapshot=(current:Group|null,next:Group,code:string)=>next.inviteCode===code&&
 (!current||current.id!==next.id||(next.revision??0)>=(current.revision??0))
type Shopping = {code:string;mode:'personal'|'group'}
const key='dop-v43-group-shopping'
export function readGroupShopping(storage:Pick<Storage,'getItem'>):Shopping|null{
 try{
  const data=JSON.parse(storage.getItem(key)||'null')
  if(!data||typeof data.code!=='string'||!/^[A-Za-z0-9_-]{1,200}$/.test(data.code))return null
  return {code:data.code,mode:data.mode==='group'?'group':'personal'}
 }catch{return null}
}
export function writeGroupShopping(storage:Pick<Storage,'setItem'|'removeItem'>,value:Shopping|null){
 try{if(value)storage.setItem(key,JSON.stringify(value));else storage.removeItem(key)}catch{/* Storage is optional. */}
}
export function groupClock(g:Group,now=Date.now()){
 const sec=Math.max(0,Math.ceil((Date.parse(g.expiresAt)-now)/1000))
 return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')
}
export const groupDeliveryPhone=(value:string)=>/^\+?[0-9\s.-]{8,16}$/.test(value.trim())&&value.replace(/\D/g,'').length>=8

// Accept the V43 URL, the old storefront URL, or a bare invitation code.
// Parse only the code; never navigate to a pasted origin.
export function parseGroupInvite(raw:string){
 const value=raw.trim()
 const code=value.match(/(?:#tham-gia|\/group-order)\/([A-Za-z0-9_-]{1,200})(?:[?#/]|$)/)?.[1]??value
 return /^[A-Za-z0-9_-]{1,200}$/.test(code)?code:null
}
