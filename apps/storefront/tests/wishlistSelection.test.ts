import { describe,it,expect } from 'vitest';
import { PRODUCTS } from '../src/data/mockData';
import { filterWishProducts,planWishlistSelection } from '../src/utils/wishlistSelection';
const first={...PRODUCTS[0],inventory:{quantity:2},oldPrice:PRODUCTS[0].price+1000};
const second={...PRODUCTS[1],inventory:{quantity:0},oldPrice:PRODUCTS[1].price};
const third={...PRODUCTS[2],inventory:{quantity:10},oldPrice:undefined};
const items=[first,second,third];
describe('V2.12 wishlist selection',()=>{
 it('filters by real price difference and capacity',()=>{
  expect(filterWishProducts(items,'sale',[]).map(p=>p.id)).toEqual([first.id]);
  expect(filterWishProducts(items,'available',[{id:first.id,qty:2,stock:2,checked:true}]).map(p=>p.id)).toEqual([third.id]);
 });
 it('deduplicates selections and skips missing or unavailable items',()=>{
  const result=planWishlistSelection([first.id,first.id,second.id,third.id,'missing'],items,[]);
  expect(result.eligible.map(p=>p.id)).toEqual([first.id,third.id]);
  expect(result.total).toBe(first.price+third.price);
  expect(result.skipped).toBe(2);
 });
});
