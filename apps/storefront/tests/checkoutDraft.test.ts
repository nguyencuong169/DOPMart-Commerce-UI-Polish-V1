import {describe,it,expect,afterEach,vi} from 'vitest';
import { nextTick } from 'vue';
import {checkoutDraft,saveDeliveryDraft,clearCheckoutDraft,restoreVoucherSelection,chooseCheckoutVoucher,chooseCheckoutPartnerVoucher} from '../src/stores/checkoutDraft';
afterEach(async()=>{clearCheckoutDraft();await nextTick();vi.unstubAllGlobals();});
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

it('persists only scoped voucher choices and restores a different issuer independently',async()=>{
  const memory=new Map<string,string>();
  vi.stubGlobal('sessionStorage',{getItem:(k:string)=>memory.get(k),setItem:(k:string,v:string)=>memory.set(k,v),removeItem:(k:string)=>memory.delete(k)});
  const prefix='dopmart.checkout.vouchers.v1.';
  restoreVoucherSelection('customer-a');
  chooseCheckoutVoucher('DOP10');
  chooseCheckoutPartnerVoucher('partner-a','DOP10');
  saveDeliveryDraft({name:'QA',phone:'0900000000',street:'QA'});
  checkoutDraft.attempt={key:'opaque',fingerprint:'private'};
  await nextTick();
  expect(JSON.parse(memory.get(prefix+'customer-a')!)).toEqual({mode:'manual',code:'DOP10',sellers:{'partner-a':'DOP10'},gift:false});
  restoreVoucherSelection('customer-b');
  await nextTick();
  expect(checkoutDraft.voucher).toBeNull();
  expect(checkoutDraft.sellerVouchers).toBeUndefined();
  expect(memory.has(prefix+'customer-b')).toBe(false);
  restoreVoucherSelection('customer-a');
  expect(checkoutDraft.voucher).toBe('DOP10');
  expect(checkoutDraft.sellerVouchers?.['partner-a']).toBe('DOP10');
  // Gift replaces all promotion selections on restoration.
  memory.set(prefix+'customer-gift',JSON.stringify({mode:'manual',code:'DOP10',sellers:{'partner-a':'DOP10'},gift:true}));
  restoreVoucherSelection('customer-gift');
  expect(checkoutDraft.usePrepaid).toBe(true);
  expect(checkoutDraft.voucher).toBeNull();
  expect(checkoutDraft.sellerVouchers).toBeUndefined();
  clearCheckoutDraft();await nextTick();
  expect(memory.has(prefix+'customer-gift')).toBe(false);
});
