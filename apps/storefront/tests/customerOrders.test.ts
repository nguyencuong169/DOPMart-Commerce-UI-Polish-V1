import { describe, it, expect } from 'vitest';
import { normalizeOrderStatus, orderProgress, planRebuy } from '../src/utils/customerOrders';
import { PRODUCTS } from '../src/data/mockData';
describe('customer order experience',()=>{
  it('normalizes server states and keeps confirmed visible',()=>{
    expect(normalizeOrderStatus('completed')).toEqual({key:'delivered',label:'Đã giao'});
    expect(normalizeOrderStatus('confirmed').label).toBe('Đã xác nhận');
    expect(orderProgress('cancelled')).toBe(-1);
    expect(orderProgress('shipping')).toBe(2);
  });
  it('caps purchase at remaining available inventory',()=>{
    const product={...PRODUCTS[0],inventory:{quantity:5}};
    expect(planRebuy([{id:product.id,qty:4}],[product],[{id:product.id,qty:3,stock:5,checked:true}])[0]).toMatchObject({requested:4,quantity:2});
  });
  it('skips missing and sold-out products',()=>{
    const product={...PRODUCTS[0],inventory:{quantity:0}};
    expect(planRebuy([{id:product.id,qty:3},{id:'missing',qty:2}],[product],[]).map(p=>p.quantity)).toEqual([0,0]);
  });
  it('combines repeated lines and adheres to cart limit',()=>{
    const product={...PRODUCTS[0],inventory:{quantity:200}};
    expect(planRebuy([{id:product.id,qty:80},{id:product.id,qty:40}],[product],[])).toMatchObject([{requested:120,quantity:99}]);
  });
});
