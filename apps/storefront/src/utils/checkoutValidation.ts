export type DeliveryFields = {name:string;phone:string;street:string};
export type DeliveryErrors = Partial<Record<keyof DeliveryFields,string>>;
// Saved addresses deliberately accept formatted office numbers. Normalize only
// the supported separators for checkout; never rewrite the saved address itself.
export function normalizeCheckoutPhone(value:string):string|null {
  const phone=value.trim();
  if(phone.length>30||!/^\+?[0-9()\s.-]{8,30}$/.test(phone))return null;
  const digits=phone.replace(/\D/g,'');
  if(digits.length<8||digits.length>16)return null;
  return (phone.startsWith('+')?'+':'')+digits;
}
export function validateDelivery(form:DeliveryFields, normalizePhone=false):DeliveryErrors {
  const errors:DeliveryErrors={};
  if(!form.name.trim() || form.name.trim().length>200)errors.name='Nhập họ và tên người nhận.';
  if(normalizePhone ? !normalizeCheckoutPhone(form.phone) : (!/^\+?[0-9\s.-]{8,16}$/.test(form.phone.trim()) || form.phone.replace(/\D/g,'').length<8))errors.phone='Nhập số điện thoại hợp lệ.';
  if(!form.street.trim() || form.street.trim().length>500)errors.street='Nhập địa chỉ nhận hàng đầy đủ.';
  return errors;
}

export function deliveryMatchesAddress(form:DeliveryFields,address:{recipient:string;phone:string;address:string}){
  return form.name.trim()===address.recipient.trim()&&form.phone.trim()===address.phone.trim()&&form.street.trim()===address.address.trim();
}
export function firstInvalidDeliveryField(form:DeliveryFields, normalizePhone=false):keyof DeliveryFields|undefined{
  const errors=validateDelivery(form,normalizePhone);
  return (['name','phone','street'] as const).find(field=>!!errors[field]);
}

// An Enter key on a native radio may implicitly submit the associated checkout
// form. Preserve arrows/Space for radio selection and the real submit CTA.
export function preventCheckoutRadioSubmit(event:KeyboardEvent) {
  if(event.isComposing)return;
  if(event.target instanceof HTMLInputElement&&event.target.type==='radio')event.preventDefault();
}
