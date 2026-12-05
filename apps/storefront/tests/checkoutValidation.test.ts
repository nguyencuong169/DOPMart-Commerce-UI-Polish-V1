import { describe, it, expect } from 'vitest';
import { validateDelivery } from '../src/utils/checkoutValidation';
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
