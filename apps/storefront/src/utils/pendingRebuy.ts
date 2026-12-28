// A tab remembers the original reviewed add, not a fresh delta to recompute on retry.
export type RebuySelection = {productId:string;unitId:string;quantity:number;unitMultiplier:number;unitPrice:number;comboSignature?:string};
export type RebuyAttempt = {requestId:string;orderId:string;groupId:string|null;groupCode:string;lines:RebuySelection[]};
const prefix='dopmart.rebuy.pending.v1.';
const valid=(v:unknown):v is RebuyAttempt=>{
  if(!v||typeof v!=='object')return false;
  const a=v as RebuyAttempt;
  return typeof a.requestId==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(a.requestId)&&
    typeof a.orderId==='string'&&!!a.orderId&&(a.groupId===null||typeof a.groupId==='string')&&typeof a.groupCode==='string'&&
    Array.isArray(a.lines)&&a.lines.length>0&&a.lines.length<=100&&a.lines.every(l=>l&&typeof l.productId==='string'&&typeof l.unitId==='string'&&
      Number.isSafeInteger(l.quantity)&&l.quantity>0&&l.quantity<=99&&Number.isSafeInteger(l.unitMultiplier)&&l.unitMultiplier>0&&Number.isSafeInteger(l.unitPrice)&&l.unitPrice>=0);
};
export function pendingRebuy(owner:string):RebuyAttempt|null{
  if(!owner)return null;
  try{const a:unknown=JSON.parse(sessionStorage.getItem(prefix+owner)??'null');return valid(a)?a:null;}catch{return null;}
}
export function saveRebuy(owner:string,attempt:RebuyAttempt):boolean{
  if(!owner||!valid(attempt))return false;
  try{sessionStorage.setItem(prefix+owner,JSON.stringify(attempt));return pendingRebuy(owner)?.requestId===attempt.requestId;}catch{return false;}
}
export function finishRebuy(owner:string,requestId:string){
  if(pendingRebuy(owner)?.requestId!==requestId)return;
  try{sessionStorage.removeItem(prefix+owner);}catch{/* A stale key can only replay the same result. */}
}
