import { describe,it,expect } from 'vitest';
import { purchasePlan,pairPlan } from '../src/utils/productPurchase';
import { PRODUCTS } from '../src/data/mockData';
import type { CartItem } from '../src/types';
const primary={...PRODUCTS[0],inventory:{quantity:5}};
const other={...PRODUCTS[1],inventory:{quantity:3}};
const line=(id:string,qty:number):CartItem=>({id,qty,stock:99,checked:true});
describe('PDP purchase planning',()=>{
  it('adds the requested amount and calculates its actual price',()=>{
    const plan=purchasePlan(primary,[],2);
    expect(plan).toMatchObject({inCart:0,maxAdd:5,addQuantity:2,checkoutQuantity:2,addSubtotal:primary.price*2,checkoutSubtotal:primary.price*2,canAdd:true,canBuy:true});
  });
  it('shows the full buy-now total when the product is already in the cart',()=>{
    const plan=purchasePlan(primary,[line(primary.id,2)],2);
    expect(plan).toMatchObject({inCart:2,maxAdd:3,addQuantity:2,checkoutQuantity:4,checkoutSubtotal:primary.price*4});
  });
  it('can check out an already reserved cart quantity at the stock limit without adding more',()=>{
    expect(purchasePlan(primary,[line(primary.id,5)],1)).toMatchObject({canAdd:false,canBuy:true,addQuantity:0,checkoutQuantity:5});
  });
  it('blocks purchase if existing quantity exceeds the latest stock',()=>{
    expect(purchasePlan(primary,[line(primary.id,6)],1)).toMatchObject({canAdd:false,canBuy:false});
  });
  it('blocks sold-out products and clamps requested quantity to remaining stock',()=>{
    expect(purchasePlan({...primary,inventory:{quantity:0}},[],1).canBuy).toBe(false);
    expect(purchasePlan(primary,[line(primary.id,4)],100).addQuantity).toBe(1);
  });
  it('checks stock for both complementary products and uses their actual prices',()=>{
    expect(pairPlan(primary,other,[])).toEqual({canAdd:true,subtotal:primary.price+other.price});
    expect(pairPlan(primary,other,[line(other.id,3)]).canAdd).toBe(false);
    expect(pairPlan(primary,primary,[]).canAdd).toBe(false);
  });
});
