import { reviewedSaleTerms } from '../src/utils/reviewedSaleTerms';
import { describe,it,expect } from 'vitest';
import { purchasePlan,pairPlan,personalBrowsePurchasePlan,groupHomePurchasePlan,groupBasketProjection,groupPurchaseState,groupRoomBasketProjection,groupRoomLineLimit, type GroupPurchaseObservation } from '../src/utils/productPurchase';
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

describe('HOME-01 H21 whole group physical demand and reviewed combo terms',()=>{
  const unit=(id:string,productId:string,multiplier=1,isDefault=true)=>({id,productId,name:id,multiplier,price:10000,oldPrice:null,imagePath:null,isDefault,sortOrder:0});
  const a={...primary,id:'h21-a',inventory:{quantity:8,availableQuantity:8},units:[unit('single','h21-a',1,false),unit('pack','h21-a',4)]};
  const b={...other,id:'h21-b',inventory:{quantity:9},units:[unit('single-b','h21-b')]};
  const c={...other,id:'h21-c',inventory:{quantity:20},units:[unit('single-c','h21-c')]};
  const combo=(id:string,parts:{product:typeof a|typeof b;qty:number}[],signature='a'.repeat(64))=>({...primary,id,category:'combo',unit:'gói',price:15000,oldPrice:18000,units:undefined,inventory:{quantity:2},
    comboItems:parts.map(p=>({productId:p.product.id,qty:p.qty})),
    comboPurchase:{signature,components:parts.map(({product,qty})=>{
      const u=product.units.find(x=>x.isDefault)!;
      return {productId:product.id,qty,unitId:u.id,multiplier:u.multiplier,availableBase:product.inventory.quantity,name:product.name,unitName:u.name,unitPrice:u.price,lineNet:7500};
    })}});
  const offer=combo('combo:h21-one',[{product:a,qty:2},{product:b,qty:1}]);
  const second=combo('combo:h21-two',[{product:a,qty:1},{product:b,qty:1}],'b'.repeat(64));
  const catalog=[a,b,c,offer,second];
  const row=(p:typeof offer|typeof a|typeof b,qty:number,selected?:ReturnType<typeof unit>):GroupPurchaseObservation=>({mine:false,productId:p.id,quantity:qty,unitId:selected?.id??'',unitMultiplier:selected?.multiplier,product:{...p,active:true, ...(selected?{price:selected.price,unit:selected.name,oldPrice:selected.oldPrice}:{})}});
  const plan=(p:typeof offer|typeof a|typeof b,rows:GroupPurchaseObservation[],selected?:ReturnType<typeof unit>)=>groupHomePurchasePlan(p,[],rows,1,selected,groupBasketProjection(catalog,rows));
  it('expands a combo default pack ×4 and blocks a smallest-unit SKU and intersecting combo',()=>{
    const rows=[row(offer,1)];
    expect(plan(a,rows,a.units[0])).toMatchObject({usedBase:8,maxAdd:0,canAdd:false});
    expect(plan(second,rows)).toMatchObject({maxAdd:0,canAdd:false});
    expect(plan(c,rows,c.units[0])).toMatchObject({canAdd:true});
    expect(plan(a,[],a.units[0])).toMatchObject({maxAdd:8,canAdd:true});
  });
  it('blocks combo after four-packs or several members taking the physical stock',()=>{
    const rows=[row(a,1,a.units[1]),row(a,4,a.units[0])];
    expect(plan(offer,rows).canAdd).toBe(false);
    expect(plan(second,rows).canAdd).toBe(false);
    expect(plan(c,rows).canAdd).toBe(true);
  });
  it('uses remaining quota across members without replacing the current shopper quantity',()=>{
    const limited={...offer,comboItems:second.comboItems,comboPurchase:second.comboPurchase,inventory:{quantity:1}};
    const rows=[row(limited,1)];
    const result=groupHomePurchasePlan(limited,[],rows,1,undefined,groupBasketProjection([a,b,c,limited],rows));
    expect(result).toMatchObject({inCart:0,usedBase:1,maxAdd:0,canAdd:false});
  });
  it('holds all increases when a previously selected unrelated item was disabled, even if omitted from catalogue',()=>{
    const disabled={...row(a,1,a.units[0]),product:{...row(a,1,a.units[0]).product,active:false}};
    expect(groupHomePurchasePlan(c,[],[disabled],1,c.units[0],groupBasketProjection([b,c], [disabled]))).toMatchObject({canAdd:false,reason:'Giỏ nhóm có món không khả dụng'});
    expect(plan(c,[]).canAdd).toBe(true);
  });
  it('fails closed if a managed combo is missing its reviewed offer projection',()=>{
    const old={...offer,comboPurchase:undefined};
    expect(groupHomePurchasePlan(old,[],[],1,undefined,groupBasketProjection([a,b,old],[])).canAdd).toBe(false);
    const missing={...row(offer,1),product:{...row(offer,1).product,comboPurchase:undefined}};
    expect(plan(a,[missing],a.units[0]).canAdd).toBe(false);
  });
  it('detects same-price replacement and default unit signature changes; rejects an inconsistent raw combo even if IDs match',()=>{
    const changed=combo(offer.id,[{product:c,qty:2},{product:b,qty:1}],'c'.repeat(64));
    const rows=[row(changed,1)];
    expect(groupPurchaseState(offer,rows).conflict).toContain('comboComposition');
    expect(plan(offer,rows).canAdd).toBe(false);
    const sameSku={...offer,comboPurchase:{...offer.comboPurchase,signature:'d'.repeat(64)}};
    expect(plan(offer,[row(sameSku,1)]).conflict).toContain('comboSignature');
  });
});

describe('C03 Catalog personal physical stock',()=>{
  const a={...primary,inventory:{quantity:2,availableQuantity:2}};
  const b={...other,inventory:{quantity:10,availableQuantity:10}};
  const combo={...a,id:'combo:c03',category:'combo',price:16000,units:[],comboItems:[{productId:a.id,qty:2},{productId:b.id,qty:1}],
    comboPurchase:{signature:'a'.repeat(64),components:[{productId:a.id,qty:2,unitId:'',multiplier:1,name:a.name,unitName:a.unit,unitPrice:a.price,lineNet:8000,availableBase:2},{productId:b.id,qty:1,unitId:'',multiplier:1,name:b.name,unitName:b.unit,unitPrice:b.price,lineNet:8000,availableBase:10}]}};
  const catalog=[a,b,combo];
  it('counts combo components in both directions and permits exact stock',()=>{
    expect(personalBrowsePurchasePlan(a,[line(combo.id,1)],catalog,1).maxAdd).toBe(0);
    expect(personalBrowsePurchasePlan(combo,[line(a.id,1)],catalog,1).maxAdd).toBe(0);
    expect(personalBrowsePurchasePlan(combo,[],catalog,1).maxAdd).toBe(1);
    const another={...combo,id:'combo:other'};
    expect(personalBrowsePurchasePlan(another,[line(combo.id,1)],[...catalog,another],1).maxAdd).toBe(0);
  });
  it('unrelated or removed lines do not freeze a different product',()=>{
    expect(personalBrowsePurchasePlan(b,[line(a.id,8),line('missing-sku',3)],catalog,1).maxAdd).toBe(10);
    expect(personalBrowsePurchasePlan(a,[],catalog,1).maxAdd).toBe(2);
  });
  it('honors current pack multiplier, not saved multiplier',()=>{
    const pack={id:'pack',productId:a.id,multiplier:2,name:'Lốc 2',price:16000,oldPrice:null,imagePath:null,isDefault:true,sortOrder:0};
    const packed={...a,units:[pack]};
    expect(personalBrowsePurchasePlan(packed,[{...line(combo.id,1),unitMultiplier:1}],[packed,b,combo],1,pack).maxAdd).toBe(0);
    expect(personalBrowsePurchasePlan(packed,[],[packed,b,combo],1,pack).maxAdd).toBe(1);
  });
});

describe('C03 reviewed ordinary sale',()=>{
  it('includes the selected pack (not the default pack price) and its own oldPrice',()=>{
    const box={id:'box',productId:primary.id,multiplier:1,name:'Hộp',price:9000,oldPrice:null,imagePath:null,isDefault:false,sortOrder:0};
    const pack={...box,id:'pack',multiplier:4,name:'Lốc',price:33000,oldPrice:40000,isDefault:true};
    const p={...primary,price:33000,oldPrice:40000,units:[box,pack]};
    expect(JSON.parse(reviewedSaleTerms(p,'box')!)).toEqual([p.id,p.name,null,'box','Hộp',1,9000,null]);
    expect(reviewedSaleTerms({...p,inventory:{quantity:1}},'box')).toBe(reviewedSaleTerms(p,'box'));
    expect(reviewedSaleTerms({...p,units:[{...box,name:'Hộp mới'},pack]},'box')).not.toBe(reviewedSaleTerms(p,'box'));
    expect(reviewedSaleTerms({...p,units:[pack]},'box')).toBeUndefined();
  });
});

describe('GROUP-02 authoritative room projection',()=>{
  const sku=primary.id;
  const row=(mine:boolean,quantity:number,multiplier=1,available=10):GroupPurchaseObservation=>({
    mine,quantity,productId:sku,unitId:multiplier===1?'single':'pack4',unitMultiplier:multiplier,availableUnitStock:Math.floor(available/multiplier),
    product:{id:sku,active:true,unit:multiplier===1?'Lon':'Lốc 4',price:12000,inventory:{quantity:available+2,reservedQuantity:2}},
  });
  const limit=(item:GroupPurchaseObservation,rows:GroupPurchaseObservation[])=>groupRoomLineLimit(item,groupRoomBasketProjection(rows));
  it('uses exact remaining base stock across peers, packages and reserved stock',()=>{
    const single=row(true,1),pack=row(true,1,4),peer=row(false,1,4);
    expect(limit(pack,[pack,peer,single])).toMatchObject({stock:2,limit:1,reason:'Giỏ nhóm đã đủ'});
    expect(limit(single,[pack,peer,single])).toMatchObject({stock:10,limit:2,reason:''});
    const full=row(true,2);
    expect(limit(full,[pack,peer,full])).toMatchObject({limit:2,reason:'Giỏ nhóm đã đủ'});
    expect(limit(full,[pack,full])).toMatchObject({limit:6,reason:''});
  });
  it('never derives base stock from rounded packs or an unknown multiplier',()=>{
    const pack=row(true,1,4,9),single=row(true,1,1,9);
    expect(limit(single,[pack,single])).toMatchObject({limit:5});
    expect(limit(single,[pack,single,{...row(false,1,4),unitMultiplier:null}])).toMatchObject({limit:1,reason:'Kiểm tra tồn nhóm'});
    const bad={...pack,availableUnitStock:3};
    expect(limit(pack,[bad])).toMatchObject({limit:1,reason:'Kiểm tra tồn nhóm'});
  });
  it('retains the existing quantity at a stale overdraw and caps valid additions at 99',()=>{
    const pack=row(true,3,4);
    expect(limit(pack,[pack])).toMatchObject({limit:3,reason:'Kiểm tra tồn nhóm'});
    const many=row(true,99,1,500);
    expect(limit(many,[many])).toMatchObject({limit:99,reason:'Tối đa 99'});
  });
  it('shares the same physical ledger between retail packs and managed combo components',()=>{
    const pack=row(true,1,4), peer=row(false,2);
    const combo:GroupPurchaseObservation={mine:true,productId:'combo:qa',quantity:1,product:{
      id:'combo:qa',active:true,category:'combo',inventory:{quantity:2},comboItems:[{productId:sku,qty:1},{productId:other.id,qty:1}],
      comboPurchase:{signature:'a'.repeat(64),components:[
        {productId:sku,qty:1,unitId:'pack4',multiplier:4,availableBase:10,name:'Nước',unitName:'Lốc',unitPrice:44000,lineNet:10000},
        {productId:other.id,qty:1,unitId:'other',multiplier:1,availableBase:30,name:'Snack',unitName:'Gói',unitPrice:10000,lineNet:10000},
      ]},
    }};
    const full=[pack,peer,combo];
    expect(limit(pack,full)).toMatchObject({limit:1,reason:'Giỏ nhóm đã đủ'});
    expect(limit(combo,full)).toMatchObject({limit:1,reason:'Giỏ nhóm đã đủ'});
    expect(limit(combo,[peer,combo])).toMatchObject({limit:2,reason:''});
    expect(limit(pack,[pack,combo])).toMatchObject({limit:1,reason:'Giỏ nhóm đã đủ'});
  });
});
