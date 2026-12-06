export type DeliveryFields = {name:string;phone:string;street:string};
export type DeliveryErrors = Partial<Record<keyof DeliveryFields,string>>;
export function validateDelivery(form:DeliveryFields):DeliveryErrors {
  const errors:DeliveryErrors={};
  if(!form.name.trim() || form.name.trim().length>200)errors.name='Nhập họ và tên người nhận.';
  if(!/^\+?[0-9\s.-]{8,16}$/.test(form.phone.trim()) || form.phone.replace(/\D/g,'').length<8)errors.phone='Nhập số điện thoại hợp lệ.';
  if(!form.street.trim() || form.street.trim().length>500)errors.street='Nhập địa chỉ nhận hàng đầy đủ.';
  return errors;
}

export function deliveryMatchesAddress(form:DeliveryFields,address:{recipient:string;phone:string;address:string}){
  return form.name.trim()===address.recipient.trim()&&form.phone.trim()===address.phone.trim()&&form.street.trim()===address.address.trim();
}
export function firstInvalidDeliveryField(form:DeliveryFields):keyof DeliveryFields|undefined{
  const errors=validateDelivery(form);
  return (['name','phone','street'] as const).find(field=>!!errors[field]);
}
