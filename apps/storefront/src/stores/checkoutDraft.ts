import { reactive } from 'vue';
import type { DeliveryFields } from '../utils/checkoutValidation';

// Session-only draft: intentionally not written to localStorage.
export const checkoutDraft=reactive<{delivery:DeliveryFields|null;voucher:string|null}>({delivery:null,voucher:null});
export function saveDeliveryDraft(fields:DeliveryFields){
  checkoutDraft.delivery={name:fields.name,phone:fields.phone,street:fields.street};
}
export function clearCheckoutDraft(){checkoutDraft.delivery=null;checkoutDraft.voucher=null;}
