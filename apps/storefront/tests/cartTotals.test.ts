import {describe,it,expect} from 'vitest';
import {calculateCartTotals} from '../src/utils/cartTotals';
import {PRODUCTS} from '../src/data/mockData';
const p=PRODUCTS[0]; const item={id:p.id,qty:2,checked:true,stock:45};
describe('cart totals',()=>{
 it('caps quantity at stock',()=>expect(calculateCartTotals([{...item,qty:100}],PRODUCTS,null).enriched[0].qty).toBe(45));
 it('does not discount merchandise with FREESHIP',()=>expect(calculateCartTotals([item],PRODUCTS,{code:'FREESHIP',amount:20000}).grandTotal).toBe(p.price*2));
 it('excludes zero stock',()=>expect(calculateCartTotals([{...item,stock:0}],PRODUCTS,null).grandTotal).toBe(0));
 it('ignores missing product IDs',()=>expect(calculateCartTotals([{...item,id:'missing'}],PRODUCTS,null).grandTotal).toBe(0));
 it('excludes unchecked items',()=>expect(calculateCartTotals([{...item,checked:false}],PRODUCTS,null).grandTotal).toBe(0));
 it('calculates subtotal',()=>expect(calculateCartTotals([item],PRODUCTS,null).subtotal).toBe(p.price*2));
 it('caps coupon',()=>expect(calculateCartTotals([item],PRODUCTS,{amount:1e9}).grandTotal).toBe(0));
});
