import { reactive, watch } from 'vue';
import { normalizeVoucher } from '../utils/savedVouchers';
import type { CheckoutAttempt } from '../utils/checkoutAttempt';
import type { DeliveryFields } from '../utils/checkoutValidation';

// Delivery and transaction data stay in memory. Only voucher choices are
// restored per tab; every price and eligibility decision comes from a new quote.
export const checkoutDraft=reactive<{delivery:DeliveryFields|null;voucher:string|null;voucherMode?: "auto"|"manual"|"none";sellerVouchers?:Record<string,string>;usePrepaid?:boolean;attempt:CheckoutAttempt|null}>({delivery:null,voucher:null,attempt:null});
const v1=typeof __STOREFRONT_DESIGN__==='undefined'||__STOREFRONT_DESIGN__==='v1';
const voucherPrefix='dopmart.checkout.vouchers.v1.';
let voucherOwner='';
const safeCode=(raw:unknown)=>typeof raw==='string'&&raw.length<=50?normalizeVoucher(raw):'';
function safeSellerCodes(raw:unknown):Record<string,string>|undefined{
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return undefined;
  const result:Record<string,string>=Object.create(null);
  for(const [id,value] of Object.entries(raw).slice(0,100)){
    const code=safeCode(value);
    if(id.length>0&&id.length<=200&&code)result[id]=code;
  }
  return Object.keys(result).length?result:undefined;
}
// Independent group drafts: a verified room owner and room ID scope each tab.
const groupPrefix='dopmart.group.vouchers.v1.';
type GroupVoucherSelection={mode:"auto"|"manual"|"none";code:string;sellers?:Record<string,string>};
const groupOwnerPrefix=(owner:string)=>groupPrefix+encodeURIComponent(owner)+':';
const groupKey=(owner:string,room:string)=>groupOwnerPrefix(owner)+encodeURIComponent(room);
export function readGroupVoucherSelection(owner:string,room:string):GroupVoucherSelection|null{
  if(!v1||!owner||!room)return null;
  try{
    const value=JSON.parse(sessionStorage.getItem(groupKey(owner,room))??'null');
    if(!value||typeof value!=='object')return null;
    const code=safeCode(value.code);
    const mode=value.mode==='manual'&&code?'manual':value.mode==='none'?'none':'auto';
    return {mode,code:mode==='manual'?code:'',sellers:safeSellerCodes(value.sellers)};
  }catch{return null;}
}
export function saveGroupVoucherSelection(owner:string,room:string,selection:GroupVoucherSelection){
  if(!v1||!owner||!room)return;
  try{
    const code=selection.mode==='manual'?safeCode(selection.code):'';
    const sellers=safeSellerCodes(selection.sellers);
    sessionStorage.setItem(groupKey(owner,room),JSON.stringify({mode:selection.mode,code,sellers}));
  }catch{/* Storage is optional; a fresh server quote is always required. */}
}
export function clearGroupVoucherSelection(owner?:string,room?:string){
  if(!v1)return;
  try{
    if(owner&&room){sessionStorage.removeItem(groupKey(owner,room));return;}
    const prefix=owner?groupOwnerPrefix(owner):groupPrefix;
    for(let i=sessionStorage.length-1;i>=0;i--){
      const key=sessionStorage.key(i);if(key?.startsWith(prefix))sessionStorage.removeItem(key);
    }
  }catch{/* Other accounts cannot read this owner's selections. */}
}
function persistVoucherSelection(){
  if(!v1||!voucherOwner)return;
  try{
    const gift=checkoutDraft.usePrepaid===true;
    const mode=gift?'none':checkoutDraft.voucherMode;
    const code=mode==='manual'?safeCode(checkoutDraft.voucher):'';
    const sellers=gift?undefined:safeSellerCodes(checkoutDraft.sellerVouchers);
    if(!mode&&!code&&!sellers&&!gift){sessionStorage.removeItem(voucherPrefix+voucherOwner);return;}
    sessionStorage.setItem(voucherPrefix+voucherOwner,JSON.stringify({mode,code,sellers,gift:checkoutDraft.usePrepaid}));
  }catch{/* If storage is not available, normal in-memory navigation still works. */}
}
// Called only after a stable customer ID is obtained from /commerce/profile.
export function restoreVoucherSelection(owner:string){
  if(!v1||!owner||owner===voucherOwner)return;
  if(voucherOwner){
    checkoutDraft.voucher=null;delete checkoutDraft.voucherMode;delete checkoutDraft.sellerVouchers;delete checkoutDraft.usePrepaid;
  }
  voucherOwner=owner;
  try{
    const stored=sessionStorage.getItem(voucherPrefix+owner);
    if(!stored)return;
    const value=JSON.parse(stored);
    if(!value||typeof value!=='object')return;
    const gift=value.gift===true;
    const code=safeCode(value.code);
    const mode=value.mode==='manual'&&code?'manual':value.mode==='none'?'none':'auto';
    checkoutDraft.voucherMode=gift?'none':mode;
    checkoutDraft.voucher=!gift&&mode==='manual'?code:null;
    checkoutDraft.usePrepaid=typeof value.gift==='boolean'?value.gift:undefined;
    checkoutDraft.sellerVouchers=gift?undefined:safeSellerCodes(value.sellers);
  }catch{/* Malformed or denied storage cannot create a quote. */}
}
if(v1)watch(()=>[checkoutDraft.voucher,checkoutDraft.voucherMode,Object.entries(checkoutDraft.sellerVouchers??{}).map(([k,v])=>`${k}=${v}`).sort().join('&'),checkoutDraft.usePrepaid],persistVoucherSelection,{flush:'post'});
export function saveDeliveryDraft(fields:DeliveryFields){
  checkoutDraft.delivery={name:fields.name,phone:fields.phone,street:fields.street};
}
export function clearCheckoutDraft(){
  if(v1&&voucherOwner){try{sessionStorage.removeItem(voucherPrefix+voucherOwner);}catch{/* no-op */}}
  // Keep the verified owner while the current account remains logged in.
  checkoutDraft.delivery=null;checkoutDraft.voucher=null;delete checkoutDraft.voucherMode;delete checkoutDraft.sellerVouchers;delete checkoutDraft.usePrepaid;checkoutDraft.attempt=null;}

export function chooseCheckoutVoucher(code:string|null){checkoutDraft.voucher=code;checkoutDraft.voucherMode=code?"manual":"none";if(code)checkoutDraft.usePrepaid=false;}

export function chooseCheckoutPartnerVoucher(storeId:string,code:string|null){
  const codes={...checkoutDraft.sellerVouchers};
  if(code){codes[storeId]=code;checkoutDraft.usePrepaid=false;}else delete codes[storeId];
  if(Object.keys(codes).length)checkoutDraft.sellerVouchers=codes;else delete checkoutDraft.sellerVouchers;
}
