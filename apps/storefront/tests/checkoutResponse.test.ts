import {describe,expect,it} from 'vitest';
import {isCheckoutQuote,isCheckoutReceipt} from '../src/utils/checkoutResponse';

const quote={subtotal:50000,shippingFee:0,discount:5000,merchandiseDiscount:5000,shippingDiscount:0,total:45000,reviewToken:'verified',appliedVoucherCode:'DOP5K'};
const receipt={id:'order-1',checkoutKey:'key-1',createdAt:'2026-12-30T12:00:00Z',status:'pending',total:45000,payment:'cod',items:[{productId:'snack',quantity:2,unitPrice:25000}]};

describe('checkout response integrity',()=>{
  it('accepts a verified quote and exact receipt',()=>{
    expect(isCheckoutQuote(quote)).toBe(true);
    expect(isCheckoutReceipt(receipt,'key-1')).toBe(true);
  });
  it.each([null,{}, {...quote,reviewToken:''},{...quote,reviewToken:undefined},{...quote,total:44000},{...quote,discount:6000},{...quote,subtotal:-1},{...quote,shippingFee:1.5}])('rejects an incomplete or inconsistent quote %#',value=>{
    expect(isCheckoutQuote(value)).toBe(false);
  });
  it.each([null,{}, {...receipt,id:''},{...receipt,checkoutKey:'another'}, {...receipt,createdAt:'bad'}, {...receipt,total:-1},{...receipt,items:null},{...receipt,items:[{productId:'snack',quantity:0}]}])('rejects an incomplete or mismatched receipt %#',value=>{
    expect(isCheckoutReceipt(value,'key-1')).toBe(false);
  });
});
