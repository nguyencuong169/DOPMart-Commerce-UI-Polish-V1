import {describe,it,expect,afterEach,vi} from 'vitest';
import { nextTick } from 'vue';
import {checkoutDraft,saveDeliveryDraft,clearCheckoutDraft,restoreVoucherSelection,chooseCheckoutVoucher,chooseCheckoutPartnerVoucher,readGroupVoucherSelection,saveGroupVoucherSelection,clearGroupVoucherSelection} from '../src/stores/checkoutDraft';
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

it('group voucher selections are scoped by owner and room, malformed data cannot restore a quote',()=>{
  const memory=new Map<string,string>();
  vi.stubGlobal('sessionStorage',{getItem:(k:string)=>memory.get(k),setItem:(k:string,v:string)=>memory.set(k,v),removeItem:(k:string)=>memory.delete(k),get length(){return memory.size},key:(i:number)=>[...memory.keys()][i]});
  saveGroupVoucherSelection('owner','room-a',{mode:'manual',code:' dop10 ',sellers:{partner:'same'}});
  saveGroupVoucherSelection('owner','room-b',{mode:'auto',code:'AUTO',sellers:{partner:'OTHER'}});
  saveGroupVoucherSelection('other','room-a',{mode:'none',code:''});
  expect(readGroupVoucherSelection('owner','room-a')).toEqual({mode:'manual',code:'DOP10',sellers:{partner:'SAME'}});
  expect(readGroupVoucherSelection('owner','room-b')).toEqual({mode:'auto',code:'',sellers:{partner:'OTHER'}});
  expect(readGroupVoucherSelection('other','room-a')).toEqual({mode:'none',code:'',sellers:undefined});
  expect(readGroupVoucherSelection('owner','unknown')).toBeNull();
  clearGroupVoucherSelection('owner','room-a');expect(readGroupVoucherSelection('owner','room-a')).toBeNull();
  expect(readGroupVoucherSelection('owner','room-b')).not.toBeNull();
  clearGroupVoucherSelection('owner');expect(readGroupVoucherSelection('owner','room-b')).toBeNull();
  expect(readGroupVoucherSelection('other','room-a')).not.toBeNull();
  const storedKey=[...memory.keys()].find(key=>key.includes('dopmart.group.vouchers.v1.other:room-a'))!;
  memory.set(storedKey,JSON.stringify({mode:'manual',code:'x'.repeat(51),sellers:[],delivery:{name:'private'},quote:{total:1}}));
  expect(readGroupVoucherSelection('other','room-a')).toEqual({mode:'auto',code:'',sellers:undefined});
  clearGroupVoucherSelection();expect(readGroupVoucherSelection('other','room-a')).toBeNull();
});

it('distinguishes untouched tender from explicit COD on per-tab restore',async()=>{
  const memory=new Map<string,string>();
  vi.stubGlobal('sessionStorage',{getItem:(k:string)=>memory.get(k),setItem:(k:string,v:string)=>memory.set(k,v),removeItem:(k:string)=>memory.delete(k)});
  const prefix='dopmart.checkout.vouchers.v1.';
  memory.set(prefix+'unselected',JSON.stringify({mode:'auto',code:''}));
  memory.set(prefix+'explicit-cod',JSON.stringify({mode:'auto',code:'',gift:false}));
  restoreVoucherSelection('unselected');expect(checkoutDraft.usePrepaid).toBeUndefined();
  restoreVoucherSelection('explicit-cod');expect(checkoutDraft.usePrepaid).toBe(false);
});
