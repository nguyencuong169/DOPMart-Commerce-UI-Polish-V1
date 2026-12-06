import {describe,it,expect} from 'vitest';
import {calculateCartTotals,catalogBasketSummary} from '../src/utils/cartTotals';
import {PRODUCTS} from '../src/data/mockData';
const p=PRODUCTS[0]; const item={id:p.id,qty:2,checked:true,stock:45};
describe('cart totals',()=>{
 it('caps quantity at stock',()=>expect(calculateCartTotals([{...item,qty:100}],PRODUCTS,null).enriched[0].qty).toBe(45));
 it('requires the FREESHIP minimum and never discounts merchandise',()=>{
   expect(calculateCartTotals([item],PRODUCTS,{code:'FREESHIP',amount:20000}).grandTotal).toBe(p.price*2+15000);
   const qualifying=calculateCartTotals([{...item,qty:14}],PRODUCTS,{code:'FREESHIP',amount:20000});
   expect(qualifying.shippingDiscount).toBe(15000);expect(qualifying.grandTotal).toBe(p.price*14);
 });
 it('excludes zero stock',()=>expect(calculateCartTotals([{...item,stock:0}],PRODUCTS,null).grandTotal).toBe(0));
 it('ignores missing product IDs',()=>expect(calculateCartTotals([{...item,id:'missing'}],PRODUCTS,null).grandTotal).toBe(0));
 it('excludes unchecked items',()=>expect(calculateCartTotals([{...item,checked:false}],PRODUCTS,null).grandTotal).toBe(0));
 it('calculates subtotal',()=>expect(calculateCartTotals([item],PRODUCTS,null).subtotal).toBe(p.price*2));
 it('caps coupon',()=>expect(calculateCartTotals([item],PRODUCTS,{amount:1e9}).grandTotal).toBe(15000));
 it('uses updated inventory and price instead of stale cart product',()=>{
   const current={...p,price:21000,inventory:{quantity:1}};
   const total=calculateCartTotals([{...item,product:p}],[current],null);
   expect(total.enriched[0].qty).toBe(1);expect(total.subtotal).toBe(21000);
 });
 it('excludes a newly sold-out product',()=>expect(calculateCartTotals([{...item,product:p}],[{...p,inventory:{quantity:0}}],null).enriched).toEqual([]));
});

it('shows all basket lines including unchecked items, without shipping and discounts',()=>{
  expect(catalogBasketSummary([{...item,checked:false}],PRODUCTS)).toEqual({subtotal:p.price*2,reviewRequired:false});
});
it('flags the basket for review if stock or product data changed',()=>{
  expect(catalogBasketSummary([{...item,product:p}],[{...p,inventory:{quantity:1}}])).toEqual({subtotal:p.price,reviewRequired:true});
  expect(catalogBasketSummary([{...item,id:'missing'}],PRODUCTS).reviewRequired).toBe(true);
});
