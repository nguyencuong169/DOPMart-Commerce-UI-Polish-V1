import { recordedUnitArtwork } from '../src/utils/productArtwork';
import { describe, it, expect } from 'vitest';
import { normalizeOrderStatus, orderProgress, planRebuy, summarizeRebuy, matchesOrderStatus, orderStatusMessage, accountRebuyCards, accountRebuyCardsFromSummary, orderRebuyItems, compactOrderDate, compactOrderReference, orderReferenceSearch } from '../src/utils/customerOrders';
import type { Order } from '../src/stores/orders';
import { PRODUCTS } from './fixtures/catalog';
describe('customer order experience',()=>{
  it('formats a compact V1 order timestamp in the office timezone without changing the recorded moment',()=>{
    expect(compactOrderDate('2026-12-31T17:00:15Z','fallback')).toBe('00:00 01/01/2027');
    expect(compactOrderDate('invalid','timestamp unavailable')).toBe('timestamp unavailable');
  });
  it('uses a compact order reference only for display and accepts the displayed suffix in search',()=>{
    const uuid='c0ef5f3d-9e4e-4663-8497-4cc8ea24a51a';
    const cuid='cmjrrv5h800005t4bpfk3o1z2';
    expect(compactOrderReference(uuid)).toBe('…ea24a51a');
    expect(compactOrderReference(cuid)).toBe('…pfk3o1z2');
    expect(compactOrderReference('history-001')).toBe('history-001');
    expect(orderReferenceSearch('#'+compactOrderReference(uuid))).toBe('ea24a51a');
    expect(orderReferenceSearch('...pfk3o1z2')).toBe('pfk3o1z2');
    expect(orderReferenceSearch(uuid)).toBe(uuid);
    expect(orderReferenceSearch('#history-001')).toBe('history-001');
    expect(orderReferenceSearch(' Trà chanh #1 ')).toBe('Trà chanh #1');
  });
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

describe('Claude V2 Account reorder cards',()=>{
  const product = {...PRODUCTS[0],inventory:{quantity:4},units:[
    {id:'box',productId:PRODUCTS[0].id,name:'Hộp',multiplier:1,price:7000,oldPrice:null,imagePath:null,isDefault:true,sortOrder:0},
    {id:'pack',productId:PRODUCTS[0].id,name:'Lốc 4 hộp',multiplier:4,price:26000,oldPrice:null,imagePath:'/pack.webp',isDefault:false,sortOrder:1},
  ]};
  const line=(unitId:string,qty=1)=>({id:product.id,unitId,qty});
  const order=(id:string,day:number,items:Order['items'],statusKey='delivered'):Order=>({
    id,isoDate:'2026-12-'+day,dateLabel:'',statusKey,status:'',statusNote:'',items,total:0,
  });
  it('ranks real repeat buys across delivered orders, preserving exact units and their source orders',()=>{
    const cards=accountRebuyCards([
      order('old',10,[line('pack')]),
      order('latest',15,[line('box'),line('pack')], 'completed'),
      order('pending',20,[line('pack'),line('box')], 'pending'),
    ],[product],[]);
    expect(cards.map(card=>[card.orderId,card.row.unitId,card.row.quantity,card.purchases])).toEqual([
      ['latest','pack',1,2],
      ['latest','box',1,1],
    ]);
    expect(cards[0].artwork.imagePath).toBe('/pack.webp');
    const target=cards[0].row.key, all=[line('box'),line('pack')];
    const excluded=planRebuy(all,[product],[]).map(row=>row.key).filter(key=>key!==target);
    expect(summarizeRebuy(planRebuy(all,[product],[],excluded),excluded).selected).toMatchObject([{unitId:'pack',quantity:1}]);
  });
  it('bounded server summary preserves all-delivered frequency, latest source and live stock ranking',()=>{
    const history:Order[]=[];
    for(let i=0;i<25;i++) history.push({...order('old-pack-'+i,1,[line('pack')]),isoDate:new Date(Date.UTC(2025,0,i+1)).toISOString()});
    for(let i=0;i<21;i++) history.push({...order('recent-box-'+i,1,[line('box')]),isoDate:new Date(Date.UTC(2026,0,i+1)).toISOString()});
    history[24]!.items=[{id:product.id,qty:2,unitId:'pack',unitMultiplier:4},{id:product.id,qty:1,unitName:'Lốc 4 hộp',unitMultiplier:4}];
    const summary=[
      {orderId:'recent-box-20',createdAt:history[45]!.isoDate,purchases:21,item:line('box')},
      {orderId:'old-pack-24',createdAt:history[24]!.isoDate,purchases:25,item:{id:product.id,qty:3,unitId:'pack',unitMultiplier:4}},
    ];
    const abundant={...product,inventory:{quantity:30}};
    expect(accountRebuyCardsFromSummary(summary,[abundant],[])).toEqual(accountRebuyCards(history,[abundant],[]));
    expect(accountRebuyCardsFromSummary(summary,[abundant],[])[0]).toMatchObject({orderId:'old-pack-24',purchases:25,row:{unitId:'pack',quantity:3}});
    const scarce={...product,inventory:{quantity:3}};
    expect(accountRebuyCardsFromSummary(summary,[scarce],[])).toEqual(accountRebuyCards(history,[scarce],[]));
    expect(accountRebuyCardsFromSummary(summary,[scarce],[])[0].row.unitId).toBe('box');
  });
  it('does not synthesize items for unsold stock or flatten combo components',()=>{
    const combo={comboId:'snack',name:'Combo',quantity:1,unitPrice:10000};
    const bought=order('combo',12,[{...line('box'),sourceComboId:'snack'},line('pack')]);
    expect(orderRebuyItems({...bought,combos:[combo]}).map(row=>[row.id,row.unitId])).toEqual([
      ['combo:snack',undefined],[product.id,'pack'],
    ]);
    expect(orderRebuyItems({...bought,items:[line('box')],combos:[combo]})).toMatchObject([{id:'combo:snack'}]);
    expect(accountRebuyCards([order('low',12,[line('pack')])],[{...product,inventory:{quantity:3}}],[])[0].row).toMatchObject({unitId:'pack',quantity:0});
    expect(accountRebuyCards([order('removed',12,[{id:'gone',qty:1}])],[product],[])).toHaveLength(0);
  });
});

describe('recorded order unit artwork',()=>{
  const base={...PRODUCTS[0],imagePath:'uploads/products/test/base.webp',
    units:[{id:'can',productId:PRODUCTS[0].id,name:'Lon',multiplier:1,price:10000,oldPrice:null,imagePath:'uploads/products/test/can.webp',isDefault:true,sortOrder:0},
      {id:'pack',productId:PRODUCTS[0].id,name:'Lốc 6',multiplier:6,price:50000,oldPrice:null,imagePath:'uploads/products/test/pack.webp',isDefault:false,sortOrder:1}]};
  it('uses an exact recorded sale unit and rejects a changed multiplier or missing image',()=>{
    expect(recordedUnitArtwork(base,{unitId:'pack',unitMultiplier:6}).imagePath).toBe('uploads/products/test/pack.webp');
    expect(recordedUnitArtwork(base,{unitId:'pack',unitMultiplier:4}).imagePath).toBeNull();
    expect(recordedUnitArtwork({...base,units:base.units.map(u=>({...u,imagePath:null}))},{unitId:'pack',unitMultiplier:6}).imagePath).toBeNull();
    expect(recordedUnitArtwork(base,{unitId:'deleted',unitName:'Lốc 6'}).imagePath).toBeNull();
  });
  it('recognizes unique legacy names and never guesses a historical pack',()=>{
    expect(recordedUnitArtwork(base,{unitName:'Lốc 6',unitMultiplier:6}).imagePath).toBe('uploads/products/test/pack.webp');
    expect(recordedUnitArtwork(base,{}).imagePath).toBeNull();
    expect(recordedUnitArtwork({...base,units:[]},{unitMultiplier:1}).imagePath).toBe(base.imagePath);
    expect(recordedUnitArtwork({...base,units:[]},{unitMultiplier:6}).imagePath).toBeNull();
  });
});

describe('received-only account recommendations', () => {
  const part = (id: string, status: string, partnerStoreId: string | null) => ({id,status,partnerStoreId,sellerName:id,subtotal:100,shippingFee:0,discount:0,total:100,voucherCode:null});
  const combo = {comboId:'c1',name:'Combo',quantity:1,unitPrice:100};
  const order = {sellerOrders:[part('dop','completed',null),part('partner','cancelled','p1')],
    items:[{id:'delivered',qty:1,sellerOrderId:'dop'},{id:'cancelled',qty:1,sellerOrderId:'partner'},
      {id:'unknown',qty:1},{id:'component',qty:1,sellerOrderId:'dop',sourceComboId:'c1'}],combos:[combo]};
  it('preserves manual receipt reorder but recommends only received lines and proven combos', () => {
    expect(orderRebuyItems(order).map(i=>i.id)).toEqual(['combo:c1','delivered','cancelled','unknown']);
    expect(orderRebuyItems(order,true).map(i=>i.id)).toEqual(['combo:c1','delivered']);
  });
  it('excludes a combo if any recorded component was cancelled', () => {
    expect(orderRebuyItems({...order, items:[...order.items,{id:'other',qty:1,sellerOrderId:'partner',sourceComboId:'c1'}]},true).map(i=>i.id)).toEqual(['delivered']);
  });
  it('uses delivered DOP part for legacy combo snapshots, never guesses standalone provenance', () => {
    expect(orderRebuyItems({...order,items:order.items.slice(0,3)},true).map(i=>i.id)).toEqual(['combo:c1']);
    expect(orderRebuyItems({...order,items:order.items.slice(0,3),sellerOrders:[part('dop','cancelled',null),part('partner','completed','p1')]},true)).toEqual([]);
  });
});


describe('V1 reviewed rebuy stock and combo identity',()=>{
  const product={...PRODUCTS[0],inventory:{quantity:4},units:[{id:'lon',productId:PRODUCTS[0].id,name:'Lon',multiplier:1,price:12000,isDefault:true,sortOrder:0}]};
  const other={...PRODUCTS[1],inventory:{quantity:10}};
  const combo={...PRODUCTS[0],id:'combo:c1',category:'combo',name:'Combo',price:18000,inventory:{quantity:4},comboItems:[{productId:product.id,qty:1},{productId:other.id,qty:1}]};
  const snapshot={comboId:'c1',quantity:3,name:'Combo',unitPrice:18000};
  const history={items:[{id:product.id,qty:3,unitId:'lon',unitName:'Lon',unitMultiplier:1,sourceComboId:'c1'},{id:other.id,qty:3,unitName:other.unit,unitMultiplier:1,sourceComboId:'c1'},{id:product.id,qty:3,unitId:'lon',unitName:'Lon',unitMultiplier:1}],combos:[snapshot]};
  it('allocates physical stock across combo and standalone and merges the legacy default alias',()=>{
    const lines=orderRebuyItems(history,false,true);
    expect(planRebuy(lines,[product,other,combo],[],[],{strict:true}).map(r=>r.quantity)).toEqual([3,1]);
    const cart=[{id:product.id,productId:product.id,unitId:'',qty:1,stock:4,checked:true}];
    expect(planRebuy(lines,[product,other,combo],cart,[],{strict:true}).map(r=>r.quantity)).toEqual([3,0]);
    const ample={...product,inventory:{quantity:200}};
    expect(planRebuy([{id:product.id,qty:2,unitId:'lon',unitMultiplier:1}],[ample],[{...cart[0],qty:98}],[],{strict:true})[0].quantity).toBe(1);
  });
  it('rejects switched or unprovable historical components',()=>{
    const lines=orderRebuyItems(history,false,true);
    const changed={...combo,comboItems:[{productId:product.id,qty:2},{productId:other.id,qty:1}]};
    expect(planRebuy(lines,[product,other,changed],[],[],{strict:true})[0]).toMatchObject({quantity:0,comboChanged:true});
    const ambiguous=orderRebuyItems({...history,items:history.items.map(i=>({...i,sourceComboId:null}))},false,true);
    expect(planRebuy(ambiguous,[product,other,combo],[],[],{strict:true})[0]).toMatchObject({quantity:0,comboChanged:true});
  });
});
