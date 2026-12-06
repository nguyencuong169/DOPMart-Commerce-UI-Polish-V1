import {describe,it,expect} from 'vitest';
import {checkoutFingerprint,canRetryCheckout} from '../src/utils/checkoutAttempt';
const delivery={name:'Nguyễn A',phone:'0912345678',street:'Văn phòng'};
describe('V2.26 safe checkout retry',()=>{
  it('allows an exact retry with the original transaction key',()=>{
    const fingerprint=checkoutFingerprint(delivery,'DOP10K','cart1');
    const attempt={key:'original-key',fingerprint};
    expect(canRetryCheckout(attempt,checkoutFingerprint({...delivery,name:' Nguyễn A '},'DOP10K','cart1'))).toBe(true);
    expect(canRetryCheckout(null,'new')).toBe(true);
  });
  it('rejects changed address, coupon or cart after an ambiguous response',()=>{
    const attempt={key:'original-key',fingerprint:checkoutFingerprint(delivery,'DOP10K','cart1')};
    expect(canRetryCheckout(attempt,checkoutFingerprint({...delivery,street:'Địa chỉ khác'},'DOP10K','cart1'))).toBe(false);
    expect(canRetryCheckout(attempt,checkoutFingerprint(delivery,'','cart1'))).toBe(false);
    expect(canRetryCheckout(attempt,checkoutFingerprint(delivery,'DOP10K','cart2'))).toBe(false);
  });
});
