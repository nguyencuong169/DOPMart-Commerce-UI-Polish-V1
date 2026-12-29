import { describe, expect, it } from 'vitest';
import { consumeGuestPurchase, restoreGuestPurchase, saveSharedGuestCheckout, finishSharedGuestCheckout, readSharedGuestCheckout, type GuestAttempt } from '../src/utils/guestCheckout';
import { GUEST_CART_KEY, readGuestCart } from '../src/utils/guestCart';

function memoryStorage(){const values=new Map<string,string>();return {getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{values.set(k,v);},removeItem:(k:string)=>values.delete(k)};}
const attempt:GuestAttempt={key:'a'.repeat(64),lines:[{productId:'a',unitId:'u',quantity:2}],delivery:{method:'pickup'},reviewToken:'review',expectedTotal:24000};
const basket=[{id:'a:u',productId:'a',unitId:'u',qty:4,stock:9,checked:true},{id:'b',productId:'b',qty:1,stock:9,checked:false}];

describe('guest receipt consumption',()=>{
 it('subtracts once even if the pending capability was not cleared before reload',()=>{
  const session=memoryStorage(),cart=memoryStorage();cart.setItem(GUEST_CART_KEY,JSON.stringify(basket));
  const remaining=consumeGuestPurchase(session,cart,attempt);
  expect(remaining.map(x=>[x.id,x.qty,x.checked])).toEqual([['a:u',2,true],['b',1,false]]);
  expect(consumeGuestPurchase(session,cart,attempt)).toEqual(remaining);
 });
 it('does not subtract again when local cart changes after the first write',()=>{
  const session=memoryStorage(),cart=memoryStorage();cart.setItem(GUEST_CART_KEY,JSON.stringify(basket));
  consumeGuestPurchase(session,cart,attempt);
  cart.setItem(GUEST_CART_KEY,JSON.stringify(basket.map(x=>x.id==='a:u'?{...x,qty:5}:x)));
  expect(()=>consumeGuestPurchase(session,cart,attempt)).toThrow(/Giỏ khách đã thay đổi/);
  expect(readGuestCart(cart)[0].qty).toBe(5);
 });
 it('restores the exact consumed guest basket on a cancelled replay only if unchanged',()=>{
  const session=memoryStorage(),cart=memoryStorage();cart.setItem(GUEST_CART_KEY,JSON.stringify(basket));
  consumeGuestPurchase(session,cart,attempt);
  expect(restoreGuestPurchase(session,cart,attempt)[0].qty).toBe(4);
  expect(restoreGuestPurchase(session,cart,attempt)[0].qty).toBe(4);
  consumeGuestPurchase(session,cart,attempt);
  cart.setItem(GUEST_CART_KEY,JSON.stringify(basket.map(x=>x.id==='a:u'?{...x,qty:5}:x)));
  expect(()=>restoreGuestPurchase(session,cart,attempt)).toThrow(/giỏ khách cũng đã thay đổi/);
  expect(readGuestCart(cart)[0].qty).toBe(5);
 });
 it('keeps the original basket when storage fails and retries only the saved consumption',()=>{
  const session=memoryStorage(),cart=memoryStorage();cart.setItem(GUEST_CART_KEY,JSON.stringify(basket));
  expect(()=>consumeGuestPurchase(session,{getItem:cart.getItem,setItem:()=>{throw Error('quota');}},attempt)).toThrow(/Chưa lưu được giỏ khách/);
  expect(readGuestCart(cart)[0].qty).toBe(4);
  expect(consumeGuestPurchase(session,cart,attempt)[0].qty).toBe(2);
  expect(consumeGuestPurchase(session,cart,attempt)[0].qty).toBe(2);
 });
});

it('shared receipt can be resolved in another tab exactly once without sharing the private key',()=>{
 const cart=memoryStorage();cart.setItem(GUEST_CART_KEY,JSON.stringify(basket));
 const id='b'.repeat(64);
 saveSharedGuestCheckout(cart,{id,proof:'c'.repeat(64),lines:attempt.lines});
 expect(finishSharedGuestCheckout(cart as unknown as Storage,id,true)[0].qty).toBe(2);
 expect(readSharedGuestCheckout(cart)).toBeNull();
 expect(finishSharedGuestCheckout(cart as unknown as Storage,id,true)[0].qty).toBe(2);
});
