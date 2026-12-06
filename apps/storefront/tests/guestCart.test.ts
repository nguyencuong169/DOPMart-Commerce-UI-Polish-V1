import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GUEST_CART_KEY, readGuestCart, stockLimit, mergeQuantity } from '../src/utils/guestCart';
const {storage,fakeStorage}=vi.hoisted(()=>{
  const storage=new Map<string,string>();
  const fakeStorage={getItem:(key:string)=>storage.get(key)??null,setItem:(key:string,value:string)=>{storage.set(key,value);},removeItem:(key:string)=>{storage.delete(key);}};
  vi.stubGlobal('localStorage',fakeStorage);
  return {storage,fakeStorage};
});
const server=vi.hoisted(()=>({request:vi.fn(),push:vi.fn()}));
vi.mock('../src/services/customer',async()=>{const {ref}=await import('vue');return {remote:true,connected:ref(false),busy:ref(false),request:server.request};});
vi.mock('../src/router',async()=>{const {ref}=await import('vue');return {router:{currentRoute:ref({name:'storefront',query:{}}),push:server.push}};});
import { actions, claimGuestCart } from '../src/runtime/storefront';
import { commerce } from '../src/stores/commerce';
import { products } from '../src/stores/catalog';
import { PRODUCTS } from '../src/data/mockData';
import { connected } from '../src/services/customer';

describe('guest shopping and product navigation',()=>{
  beforeEach(()=>{
    connected.value=false;storage.clear();commerce.cart=[];server.request.mockReset();server.push.mockReset();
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
  it('validates local storage and bounds quantity against stock',()=>{
    fakeStorage.setItem(GUEST_CART_KEY,JSON.stringify([{id:'p1',qty:200,stock:120},{id:'bad',qty:-3,stock:5}]));
    expect(readGuestCart(fakeStorage)).toEqual([{id:'p1',qty:99,stock:99,checked:true}]);
    expect(mergeQuantity(2,3,4)).toBe(4);
    expect(stockLimit({inventory:{quantity:0}})).toBe(0);
  });
});
