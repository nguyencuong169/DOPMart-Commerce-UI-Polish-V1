import { describe,it,expect } from 'vitest';
import { purchasePlan,pairPlan,groupHomePurchasePlan,groupPurchaseState, type GroupPurchaseObservation } from '../src/utils/productPurchase';
import { PRODUCTS } from './fixtures/catalog';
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

describe('HOME-01 physical stock across legacy and canonical units',()=>{
  const small={id:'small',productId:primary.id,name:'Gói lẻ',multiplier:1,price:1000,oldPrice:null,imagePath:null,isDefault:false,sortOrder:0};
  const pack={...small,id:'pack',name:'Lốc 4',multiplier:4,price:3900,isDefault:true,sortOrder:1};
  const sku={...primary,units:[small,pack],inventory:{quantity:10}};
  const row=(id:string,unitId:string|undefined,qty:number,multiplier:number):CartItem=>({...line(id,qty),productId:sku.id,unitId,unitMultiplier:multiplier});
  it('sums aliases of the default unit without counting them twice or using stale multipliers',()=>{
    const cart=[row(sku.id,undefined,1,2),row(sku.id+':pack','pack',1,4)];
    expect(purchasePlan(sku,cart,1,pack)).toMatchObject({inCart:2,limit:2,maxAdd:0,canAdd:false});
    expect(purchasePlan(sku,cart,1,small)).toMatchObject({inCart:0,maxAdd:2,canAdd:true});
  });
  it('uses current multiplier in both directions, not the stored pack multiplier',()=>{
    const cart=[row(sku.id+':small','small',1,1),row(sku.id+':pack','pack',1,2)];
    expect(purchasePlan({...sku,inventory:{quantity:5}},cart,1,small)).toMatchObject({canAdd:false,limit:1});
    expect(purchasePlan({...sku,units:[small,{...pack,multiplier:2}],inventory:{quantity:5}},cart,1,small)).toMatchObject({canAdd:true,maxAdd:2});
  });
  it('blocks increases when a previous unit disappeared, and caps aggregate aliases at 99',()=>{
    expect(purchasePlan(sku,[row(sku.id+':old','old',1,2)],1,small)).toMatchObject({canAdd:false,canBuy:false});
    expect(purchasePlan(sku,[{...row(sku.id+':old','old',1,2),productId:undefined}],1,small)).toMatchObject({canAdd:false,canBuy:false});
    const large={...sku,inventory:{quantity:1000}};
    expect(purchasePlan(large,[row(sku.id,undefined,50,4),row(sku.id+':pack','pack',49,4)],1,pack)).toMatchObject({inCart:99,canAdd:false});
  });
  it('treats combo IDs as opaque, rather than splitting by colon',()=>{
    const combo={...primary,id:'combo:special',category:'combo',inventory:{quantity:2}};
    expect(purchasePlan(combo,[line(combo.id,2)],1)).toMatchObject({inCart:2,canAdd:false,canBuy:true});
  });
});


describe('HOME-01 H20 authoritative shared group stock',()=>{
  const single={id:'single',productId:primary.id,name:'Gói',multiplier:1,price:9000,oldPrice:null,imagePath:null,isDefault:true,sortOrder:0};
  const pack={...single,id:'pack',name:'Lốc 6',multiplier:6,price:48000,isDefault:false,sortOrder:1};
  const sku={...primary,units:[single,pack],inventory:{quantity:20,availableQuantity:20}};
  const row=(mine:boolean,quantity:number,unit=single,stock=20):GroupPurchaseObservation=>({
    mine,productId:sku.id,unitId:unit.id,unitMultiplier:unit.multiplier,quantity,availableUnitStock:Math.floor(stock/unit.multiplier),
    product:{name:sku.name,active:true,unit:unit.name,price:unit.price,inventory:{quantity:stock+2,reservedQuantity:2}},
  });
  const mine={...line(sku.id+':single',1),productId:sku.id,unitId:'single'};
  it('separates my stepper from the whole group and recovers capacity after another member decreases',()=>{
    expect(groupHomePurchasePlan(sku,[mine],[row(true,1),row(false,19)],1,single)).toMatchObject({inCart:1,usedBase:20,maxAdd:0,canAdd:false});
    expect(groupHomePurchasePlan(sku,[mine],[row(true,1),row(false,18)],1,single)).toMatchObject({inCart:1,usedBase:19,maxAdd:1,canAdd:true});
  });
  it('uses base availability across packs without mistaking a pack count for physical stock',()=>{
    const observed=row(true,1,pack,6);
    expect(groupPurchaseState(sku,[observed]).conflict).toContain('availableBase');
    expect(groupHomePurchasePlan({...sku,inventory:{quantity:8,availableQuantity:6}},[],[observed],1,single)).toMatchObject({conflict:'',maxAdd:0,canAdd:false});
    expect(groupHomePurchasePlan({...sku,inventory:{quantity:9,availableQuantity:7}},[],[row(true,1,pack,7)],1,single)).toMatchObject({conflict:'',maxAdd:1,canAdd:true});
  });
  it('locks stale selected terms, removed units and unavailable product despite unchanged price',()=>{
    const disabled=row(true,1);disabled.product!.active=false;
    const renamed=row(true,1);renamed.product!.name='Mới';
    for(const observed of [disabled,renamed,{...row(true,1),unitId:'removed',unitMultiplier:null}]){
      expect(groupHomePurchasePlan(sku,[mine],[observed],1,single).canAdd).toBe(false);
      expect(groupPurchaseState(sku,[observed]).conflict).not.toBe('');
    }
  });
  it('caps each shopper at 99, not all members together, and does not infer base stock from rounded pack stock',()=>{
    const large={...sku,inventory:{quantity:200,availableQuantity:200}};
    expect(groupHomePurchasePlan(large,[mine],[row(true,1,single,200),row(false,99,single,200)],1,single)).toMatchObject({inCart:1,maxAdd:98,canAdd:true});
    const raw=row(true,1,pack,18);delete raw.product!.inventory;
    // 18..23 physical units are compatible with 3 packs. Do not infer 18.
    expect(groupPurchaseState(sku,[raw]).conflict).toBe('');
  });
});
