import {describe,it,expect,afterEach} from 'vitest';
import {checkoutDraft,saveDeliveryDraft,clearCheckoutDraft} from '../src/stores/checkoutDraft';
afterEach(clearCheckoutDraft);
describe('session-only checkout draft',()=>{
  it('copies delivery fields without keeping the original form reference',()=>{
    const form={name:'A',phone:'0912345678',street:'Văn phòng',save:false};
    saveDeliveryDraft(form);
    form.street='Nhà';
    expect(checkoutDraft.delivery).toEqual({name:'A',phone:'0912345678',street:'Văn phòng'});
  });
  it('clears recipient and unverified voucher together after purchase or sign out',()=>{
    saveDeliveryDraft({name:'A',phone:'0912345678',street:'Văn phòng'});
    checkoutDraft.voucher='DOP10K';
    checkoutDraft.attempt={key:'key',fingerprint:'details'};
    clearCheckoutDraft();
    expect(checkoutDraft).toEqual({delivery:null,voucher:null,attempt:null});
  });
});
