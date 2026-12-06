import { describe, it, expect } from 'vitest';
import { validateDelivery,firstInvalidDeliveryField,deliveryMatchesAddress } from '../src/utils/checkoutValidation';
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
