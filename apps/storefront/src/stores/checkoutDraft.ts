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
function persistVoucherSelection(){
  if(!v1||!voucherOwner)return;
  try{
    const gift=checkoutDraft.usePrepaid===true;
    const mode=gift?'none':checkoutDraft.voucherMode;
    const code=mode==='manual'?safeCode(checkoutDraft.voucher):'';
    const sellers=gift?undefined:safeSellerCodes(checkoutDraft.sellerVouchers);
    if(!mode&&!code&&!sellers&&!gift){sessionStorage.removeItem(voucherPrefix+voucherOwner);return;}
    sessionStorage.setItem(voucherPrefix+voucherOwner,JSON.stringify({mode,code,sellers,gift}));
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
    checkoutDraft.usePrepaid=gift;
    checkoutDraft.sellerVouchers=gift?undefined:safeSellerCodes(value.sellers);
  }catch{/* Malformed or denied storage cannot create a quote. */}
}
if(v1)watch(()=>[checkoutDraft.voucher,checkoutDraft.voucherMode,checkoutDraft.sellerVouchers,checkoutDraft.usePrepaid],persistVoucherSelection,{deep:true,flush:'post'});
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
