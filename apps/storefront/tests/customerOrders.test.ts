import { describe, it, expect } from 'vitest';
import { normalizeOrderStatus, orderProgress, planRebuy, summarizeRebuy, matchesOrderStatus, orderStatusMessage } from '../src/utils/customerOrders';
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

describe('V2.12 order tracking',()=>{
  it('selects only active orders and normalizes completed',()=>{
    expect(['pending','confirmed','shipping','delivered','completed','cancelled','unknown'].filter(s=>matchesOrderStatus(s,'active'))).toEqual(['pending','confirmed','shipping']);
    expect(matchesOrderStatus('completed','delivered')).toBe(true);
    expect(matchesOrderStatus('unknown','all')).toBe(true);
  });
  it('uses explicit server status without pretending cancelled or unknown orders are active',()=>{
    expect(orderStatusMessage('cancelled')).toContain('đã được hủy');
    expect(orderStatusMessage('unknown')).toContain('Chưa có thông tin');
    expect(orderStatusMessage('shipping')).toContain('đang trên đường');
  });
});

describe('V2.16 reorder review',()=>{
  it('uses current prices, excludes unchecked and unavailable lines, and caps quantities',()=>{
    const [first,second]=PRODUCTS;
    const plan=planRebuy([{id:first.id,qty:5},{id:second.id,qty:2},{id:'missing',qty:3}],[
      {...first,price:12000,inventory:{quantity:4}},
      {...second,price:15000,inventory:{quantity:6}},
    ],[{id:first.id,qty:2,stock:4,checked:true}]);
    expect(plan[0]).toMatchObject({requested:5,quantity:2,unitPrice:12000});
    expect(summarizeRebuy(plan,[second.id])).toMatchObject({quantity:2,subtotal:24000});
    expect(summarizeRebuy(plan,[first.id,second.id])).toMatchObject({quantity:0,subtotal:0,selected:[]});
    expect(summarizeRebuy(plan).subtotal).toBe(54000);
  });
  it('shares the integer stock limit with cart mutations',()=>{
    const product={...PRODUCTS[0],inventory:{quantity:3.8}};
    expect(planRebuy([{id:product.id,qty:5}],[product],[])[0].quantity).toBe(3);
  });
});
