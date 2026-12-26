import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GUEST_CART_KEY, readGuestCart, stockLimit, mergeQuantity } from '../src/utils/guestCart';
const {storage,fakeStorage,session}=vi.hoisted(()=>{
  const storage=new Map<string,string>();
  const fakeStorage={getItem:(key:string)=>storage.get(key)??null,setItem:(key:string,value:string)=>{storage.set(key,value);},removeItem:(key:string)=>{storage.delete(key);}};
  vi.stubGlobal('localStorage',fakeStorage);
  const session=new Map<string,string>();
  vi.stubGlobal('sessionStorage',{getItem:(key:string)=>session.get(key)??null,setItem:(key:string,value:string)=>session.set(key,value),removeItem:(key:string)=>session.delete(key)});
  return {storage,fakeStorage,session};
});
const server=vi.hoisted(()=>({request:vi.fn(),push:vi.fn()}));
vi.mock('../src/services/customer',async()=>{const {ref}=await import('vue');return {remote:true,connected:ref(false),sessionReady:ref(true),busy:ref(false),checkoutOwner:ref('qa-owner'),sessionRevision:()=>1,request:server.request};});
vi.mock('../src/router',async()=>{const {ref}=await import('vue');return {router:{currentRoute:ref({name:'storefront',query:{}}),push:server.push}};});
import { actions, claimGuestCart } from '../src/runtime/storefront';
import { commerce, checkoutState } from '../src/stores/commerce';
import { products } from '../src/stores/catalog';
import { PRODUCTS } from './fixtures/catalog';
import { connected } from '../src/services/customer';

describe('guest shopping and product navigation',()=>{
  beforeEach(()=>{
    connected.value=false;storage.clear();session.clear();commerce.cart=[];server.request.mockReset();server.push.mockReset();
    products.splice(0,products.length,{...PRODUCTS[0],inventory:{quantity:3}});
  });
  it('adds, updates and removes without authentication or remote writes',async()=>{
    const id=products[0].id;
    expect(await actions.addToCart(id)).toBe(true);
    expect(await actions.addToCart(id,2)).toBe(true);
    expect(await actions.addToCart(id)).toBe(false);
    expect(commerce.cart[0].qty).toBe(3);
    expect(readGuestCart(fakeStorage)[0].qty).toBe(3);
    await actions.changeCart(id,-1);expect(commerce.cart[0].qty).toBe(2);
    await actions.removeCartItem(id);expect(readGuestCart(fakeStorage)).toEqual([]);
    expect(server.request).not.toHaveBeenCalled();
    expect(server.push).not.toHaveBeenCalled();
  });
  it('reduces a stale guest quantity by the requested amount without clamping to stock',async()=>{
    const id=products[0].id;
    products[0].inventory={quantity:10};
    await actions.addToCart(id,5);
    products[0].inventory={quantity:2,availableQuantity:2};
    await actions.changeCart(id,-1);
    expect(commerce.cart[0].qty).toBe(4);
    expect(readGuestCart(fakeStorage)[0].qty).toBe(4);
    await actions.changeCart(id,1);
    expect(commerce.cart[0].qty).toBe(4);
    products[0].inventory={quantity:0,availableQuantity:0};
    await actions.changeCart(id,-1);
    expect(readGuestCart(fakeStorage)[0].qty).toBe(3);
    await actions.changeCart(id,-3);
    expect(readGuestCart(fakeStorage)).toEqual([]);
    expect(server.request).not.toHaveBeenCalled();
  });
  it('navigates to the product URL directly without an installed handler',()=>{
    actions.openDetail(products[0].id);
    expect(server.push).toHaveBeenCalledWith({name:'pdp',query:{id:products[0].id}});
  });
  it('merges saved quantities into the authenticated cart with stock limit',async()=>{
    const id=products[0].id;
    await actions.addToCart(id,2);
    connected.value=true;
    let quantity=1;
    server.request.mockImplementation(async(path:string,method?:string,body?:{quantity:number})=>{
      if(method==='PUT'){quantity=body!.quantity;return {};}
      return [{productId:id,quantity}];
    });
    expect(await claimGuestCart()).toBe(true);
    expect(quantity).toBe(3);
    expect(commerce.cart[0].qty).toBe(3);
    expect(readGuestCart(fakeStorage)).toEqual([]);
  });
  it('requires review if a guest checkout merges into an existing account cart',async()=>{
    const id=products[0].id;await actions.addToCart(id);connected.value=true;let quantity=1;
    server.request.mockImplementation(async(_path:string,method?:string,body?:{quantity:number})=>{if(method==='PUT'){quantity=body!.quantity;return {};}return [{productId:id,quantity}];});
    expect(await claimGuestCart(true)).toBe(false);expect(commerce.cart[0].qty).toBe(2);
  });
  it('preserves the unchecked guest selection on login',async()=>{
    const id=products[0].id;await actions.addToCart(id);actions.toggleCartItemCheck(id);
    connected.value=true;let quantity=0;
    server.request.mockImplementation(async(_path:string,method?:string,body?:{quantity:number})=>{if(method==='PUT'){quantity=body!.quantity;return {};}return quantity?[{productId:id,quantity}]:[];});
    expect(await claimGuestCart()).toBe(true);expect(commerce.cart[0].checked).toBe(false);
  });
  it('preserves an unchecked new guest line when the transfer commits, its response/read fail, and the cart is reopened',async()=>{
    const id=products[0].id;
    await actions.addToCart(id);actions.toggleCartItemCheck(id);connected.value=true;
    let quantity=0,unavailable=false,writes=0;
    server.request.mockImplementation(async(_path:string,method?:string,body?:{quantity:number})=>{
      if(method==='PUT'){quantity=body!.quantity;writes++;unavailable=true;throw Error('response lost');}
      if(unavailable)throw Error('read unavailable');
      return quantity?[{productId:id,quantity}]:[];
    });
    await expect(claimGuestCart()).rejects.toThrow();
    expect(quantity).toBe(1);expect(readGuestCart(fakeStorage)[0].checked).toBe(false);
    // The persisted attempt is in this tab, but a reopened cart loses its in-memory selection.
    commerce.cart=[];unavailable=false;
    await expect(claimGuestCart(false,true)).resolves.toBe(true);
    expect(writes).toBe(1);expect(readGuestCart(fakeStorage)).toEqual([]);
    expect(commerce.cart[0].qty).toBe(1);expect(commerce.cart[0].checked).toBe(false);
  });
  it('allows a guest to continue to checkout',async()=>{
    await actions.addToCart(products[0].id);actions.proceedToCheckout();
    expect(checkoutState.view).toBe('checkout');
    expect(server.push).not.toHaveBeenCalledWith({name:'login',query:{redirect:'/checkout'}});
  });
  it('validates local storage and bounds quantity against stock',()=>{
    fakeStorage.setItem(GUEST_CART_KEY,JSON.stringify([{id:'p1',qty:200,stock:120},{id:'bad',qty:-3,stock:5}]));
    expect(readGuestCart(fakeStorage)).toEqual([{id:'p1',qty:99,stock:99,checked:true}]);
    expect(mergeQuantity(2,3,4)).toBe(4);
    expect(stockLimit({inventory:{quantity:0}})).toBe(0);
  });
});
