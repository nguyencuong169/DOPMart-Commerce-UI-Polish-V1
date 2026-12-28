import { reactive } from 'vue';
import type { CheckoutAttempt } from '../utils/checkoutAttempt';
import type { DeliveryFields } from '../utils/checkoutValidation';

// Session-only draft: intentionally not written to localStorage.
export const checkoutDraft=reactive<{delivery:DeliveryFields|null;voucher:string|null;voucherMode?: "auto"|"manual"|"none";sellerVouchers?:Record<string,string>;usePrepaid?:boolean;attempt:CheckoutAttempt|null}>({delivery:null,voucher:null,attempt:null});
export function saveDeliveryDraft(fields:DeliveryFields){
  checkoutDraft.delivery={name:fields.name,phone:fields.phone,street:fields.street};
}
export function clearCheckoutDraft(){checkoutDraft.delivery=null;checkoutDraft.voucher=null;delete checkoutDraft.voucherMode;delete checkoutDraft.sellerVouchers;delete checkoutDraft.usePrepaid;checkoutDraft.attempt=null;}

export function chooseCheckoutVoucher(code:string|null){checkoutDraft.voucher=code;checkoutDraft.voucherMode=code?"manual":"none";if(code)checkoutDraft.usePrepaid=false;}

export function chooseCheckoutPartnerVoucher(storeId:string,code:string|null){
  const codes={...checkoutDraft.sellerVouchers};
  if(code){codes[storeId]=code;checkoutDraft.usePrepaid=false;}else delete codes[storeId];
  if(Object.keys(codes).length)checkoutDraft.sellerVouchers=codes;else delete checkoutDraft.sellerVouchers;
}
