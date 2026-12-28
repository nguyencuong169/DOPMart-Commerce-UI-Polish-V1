import { describe, expect, it } from 'vitest';
import { isGuestQuote, isGuestReceipt, readGuestReceipt } from '../src/utils/guestCheckout';
const first={productId:'sku',unitId:'unit',quantity:2};
const second={productId:'combo:qa',unitId:'',quantity:1};
const lines=[first,second];
const quote={subtotal:30000,shippingFee:0,total:30000,reviewToken:'qa-review',
  items:[{...first,name:'Món QA',unitPrice:12000},{...second,name:'Combo QA',unitPrice:6000}]};
describe('guest response integrity',()=>{
  it('accepts only the full quoted basket, matching identity, quantity and payable total',()=>{
    expect(isGuestQuote(quote,lines)).toBe(true);
    expect(isGuestQuote({...quote,items:[...quote.items].reverse()},lines)).toBe(true);
    for(const bad of [null,{}, {...quote,items:[]},{...quote,items:[quote.items[0],quote.items[0]]},
      {...quote,items:[{...quote.items[0],unitId:'changed'},quote.items[1]]},
      {...quote,items:[{...quote.items[0],quantity:1},quote.items[1]]},
      {...quote,items:[{...quote.items[0],unitPrice:-1},quote.items[1]]},
      {...quote,shippingFee:1},{...quote,total:29999},{...quote,subtotal:29999,total:29999},{...quote,reviewToken:''}])
      expect(isGuestQuote(bad,lines)).toBe(false);
  });
  it('rejects incomplete or invalid order and status receipts, including persisted invalid results',()=>{
    const receipt={id:'order-1',method:'pickup',status:'pending',total:24000};
    for(const status of ['pending','confirmed','shipping','completed','cancelled'])expect(isGuestReceipt({...receipt,status})).toBe(true);
    for(const bad of [null,{}, {status:'pending'},{...receipt,id:''},{...receipt,method:['pickup']},{...receipt,total:-1},
      {...receipt,total:'24000'},{...receipt,status:'unexpected'},{...receipt,expiresAt:'invalid'}]){
      expect(isGuestReceipt(bad)).toBe(false);
      expect(readGuestReceipt({getItem:()=>JSON.stringify(bad)})).toBeNull();
    }
    expect(readGuestReceipt({getItem:()=>JSON.stringify(receipt)})).toEqual(receipt);
  });
});
