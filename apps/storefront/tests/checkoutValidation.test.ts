import { describe, it, expect } from 'vitest';
import { validateDelivery,firstInvalidDeliveryField,deliveryMatchesAddress,normalizeCheckoutPhone } from '../src/utils/checkoutValidation';
import { needsCartQuantityReview } from '../src/utils/cartTotals';

describe('purchase validation', () => {
  const valid = { name: 'Nguyễn Văn A', phone: '0912345678', street: 'Văn phòng, Hà Nội' };
  it('accepts complete delivery details', () => expect(validateDelivery(valid)).toEqual({}));
  it('rejects missing recipient and address', () => expect(validateDelivery({...valid, name:' ', street:''})).toHaveProperty('name'));
  it('rejects invalid phone and empty address', () => {
    expect(validateDelivery({...valid, phone:'--------', street:' '})).toEqual({phone:expect.any(String),street:expect.any(String)});
  });
  it('checks stale quantity against stock and the cart limit', () => {
    expect(needsCartQuantityReview(3,2)).toBe(true);
    expect(needsCartQuantityReview(100,200)).toBe(true);
    expect(needsCartQuantityReview(2,2)).toBe(false);
  });
});

describe('checkout delivery recovery',()=>{
  it('finds the first incomplete field in the visual input order',()=>{
    expect(firstInvalidDeliveryField({name:'',phone:'xx',street:''})).toBe('name');
    expect(firstInvalidDeliveryField({name:'A',phone:'xx',street:''})).toBe('phone');
    expect(firstInvalidDeliveryField({name:'A',phone:'0912345678',street:''})).toBe('street');
    expect(firstInvalidDeliveryField({name:'A',phone:'0912345678',street:'Văn phòng'})).toBeUndefined();
  });
  it('only retains a selected saved address while the current fields match it',()=>{
    const address={recipient:'A',phone:'0912345678',address:'Văn phòng'};
    const form={name:'A ',phone:'0912345678',street:'Văn phòng'};
    expect(deliveryMatchesAddress(form,address)).toBe(true);
    expect(deliveryMatchesAddress({...form,street:'Văn phòng khác'},address)).toBe(false);
    expect(deliveryMatchesAddress({...form,phone:'0987654321'},address)).toBe(false);
  });
});

 describe('V1 checkout phone formatting',()=>{
  it.each([['(028) 1234 5678','02812345678'],['+84 (912) 345-678','+84912345678'],['090 123 4567','0901234567'],['1234567890123456','1234567890123456']])('normalizes %s without changing the saved address',(phone,expected)=>{
    const form={name:'QA',phone,street:'Tầng 14'};
    expect(normalizeCheckoutPhone(phone)).toBe(expected);
    expect(validateDelivery(form,true)).toEqual({});
    expect(firstInvalidDeliveryField(form,true)).toBeUndefined();
    expect(deliveryMatchesAddress(form,{recipient:form.name,phone,address:form.street})).toBe(true);
    expect(form.phone).toBe(phone);
  });
  it.each(['12------','090ABC123456','12+34567890','12345678901234567','(123)'])('rejects invalid phone %s',(phone)=>{
    expect(normalizeCheckoutPhone(phone)).toBeNull();
    expect(validateDelivery({name:'QA',phone,street:'Tầng 14'},true)).toHaveProperty('phone');
  });
  it('does not change the shared legacy profile/address validator',()=>{
    expect(validateDelivery({name:'QA',phone:'(028) 1234 5678',street:'Tầng 14'})).toHaveProperty('phone');
  });
});
