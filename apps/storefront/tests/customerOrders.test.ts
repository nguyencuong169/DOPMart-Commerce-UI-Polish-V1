import { describe, it, expect } from 'vitest';
import { normalizeOrderStatus, orderProgress, planRebuy, summarizeRebuy, matchesOrderStatus, orderStatusMessage } from '../src/utils/customerOrders';
import { PRODUCTS } from './fixtures/catalog';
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

describe('reorder preserves saved sale units',()=>{
  const p={...PRODUCTS[0],inventory:{quantity:9},units:[
    { id:'box',productId:PRODUCTS[0].id,name:'Hộp 110ml',multiplier:1,price:7000,oldPrice:null,imagePath:null,isDefault:false,sortOrder:0 },
    { id:'pack',productId:PRODUCTS[0].id,name:'Lốc 4 hộp',multiplier:4,price:27400,oldPrice:null,imagePath:null,isDefault:true,sortOrder:1 },
  ]};
  it('keeps single and pack separate and allocates shared base stock only once',()=>{
    const items=[{id:p.id,qty:2,unitId:'pack',unitMultiplier:4},{id:p.id,qty:3,unitId:'box',unitMultiplier:1}];
    const cart=[{id:p.id+':box',productId:p.id,unitId:'box',qty:1,unitMultiplier:1,stock:8,checked:true}];
    const plan=planRebuy(items,[p],cart);
    expect(plan.map(r=>[r.unitId,r.quantity,r.unitPrice])).toEqual([['pack',2,27400],['box',0,7000]]);
    expect(summarizeRebuy(plan).subtotal).toBe(54800);
    const omitted=[p.id+':pack'];
    expect(summarizeRebuy(planRebuy(items,[p],cart,omitted),omitted).selected[0]).toMatchObject({unitId:'box',quantity:3});
  });
  it('offers a remaining box without silently converting a short or discontinued pack',()=>{
    const items=[{id:p.id,qty:1,unitId:'pack',unitMultiplier:4},{id:p.id,qty:1,unitId:'box',unitMultiplier:1}];
    expect(planRebuy(items,[{...p,inventory:{quantity:3}}],[]).map(r=>r.quantity)).toEqual([0,1]);
    expect(planRebuy(items,[{...p,units:p.units.slice(0,1)}],[])[0]).toMatchObject({quantity:0,unavailableUnit:true});
    expect(planRebuy([{id:p.id,qty:1,unitId:'pack',unitMultiplier:6}],[p],[])[0]).toMatchObject({quantity:0,unavailableUnit:true});
  });
  it('resolves legacy snapshots only when the unit is unambiguous',()=>{
    expect(planRebuy([{id:p.id,qty:1,unitName:'Hộp 110ml',unitMultiplier:1}],[p],[])[0]).toMatchObject({unitId:'box',quantity:1});
    expect(planRebuy([{id:p.id,qty:1}],[p],[])[0]).toMatchObject({quantity:0,unavailableUnit:true});
  });
  it('caps sale units, not the underlying number of individual boxes',()=>{
    expect(planRebuy([{id:p.id,qty:25,unitId:'pack',unitMultiplier:4}],[{...p,inventory:{quantity:100}}],[])[0].quantity).toBe(25);
  });
});
