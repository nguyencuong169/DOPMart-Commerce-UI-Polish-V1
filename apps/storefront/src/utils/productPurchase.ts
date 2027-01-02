import type { CartItem, Product, ProductUnit } from '../types';
// Product identifiers (including combo:...) are opaque. Explicit IDs win;
// legacy keys without productId can only match the SKU or one of its known units.
export function belongsToProduct(line: CartItem, product: Product): boolean {
  const explicit = line.productId || line.product?.id;
  return explicit ? explicit === product.id : line.id === product.id ||
    (!!line.unitId && line.id === product.id + ':' + line.unitId) ||
    !!product.units?.some(unit => line.id === product.id + ':' + unit.id);
}
export function canonicalCartUnit(line: CartItem, product: Product): string {
  if (line.unitId) return line.unitId;
  if (line.id !== product.id && line.id.startsWith(product.id + ':')) return line.id.slice(product.id.length + 1);
  return product.units?.find(unit => unit.isDefault)?.id ?? product.units?.[0]?.id ?? '';
}
export function cartUnitQuantity(product: Product, cart: readonly CartItem[], unitId: string): number {
  return cart.filter(line => belongsToProduct(line, product) && canonicalCartUnit(line, product) === unitId)
    .reduce((sum, line) => sum + line.qty, 0);
}


export function purchasePlan(
  product: Product | null | undefined,
  cart: readonly CartItem[],
  requested: number,
  selectedUnit?: ProductUnit | null
) {
  if (!product) {
    return {
      inCart: 0,
      limit: 0,
      maxAdd: 0,
      addQuantity: 0,
      checkoutQuantity: 0,
      canAdd: false,
      canBuy: false,
      addSubtotal: 0,
      checkoutSubtotal: 0,
    };
  }

  const unit = selectedUnit
    ? product.units?.find(row => row.id === selectedUnit.id) ?? (product.units === undefined ? selectedUnit : undefined)
    : product.units?.find(row => row.isDefault) ?? product.units?.[0];
  const multiplier = unit?.multiplier ?? 1;
  const price = unit?.price ?? product.price;
  const unitId = unit?.id ?? '';
  const baseAvailable = Math.max(0, Math.floor(product.inventory?.availableQuantity ?? product.inventory?.quantity ?? 0));
  const ownLines = cart.filter(line => belongsToProduct(line, product));
  let uncertain = !!selectedUnit && !unit || !Number.isSafeInteger(multiplier) || multiplier < 1;
  let otherLinesBaseUsage = 0;
  let inCart = 0;
  for (const line of ownLines) {
    const id = canonicalCartUnit(line, product);
    const current = product.units?.find(row => row.id === id);
    const mult = current?.multiplier ?? (id === '' && !product.units?.length ? 1 : undefined);
    if (!mult || !Number.isSafeInteger(mult) || mult < 1 || !Number.isSafeInteger(line.qty) || line.qty < 0) {
      uncertain = true;
      continue;
    }
    if (id === unitId) inCart += line.qty;
    else otherLinesBaseUsage += line.qty * mult;
  }
  const remainingBaseForThisUnit = Math.max(0, baseAvailable - otherLinesBaseUsage);
  const unitLimit = uncertain ? 0 : Math.max(0, Math.min(99, Math.floor(remainingBaseForThisUnit / multiplier)));

  const maxAdd = Math.max(0, unitLimit - inCart);
  const addQuantity = Math.min(maxAdd, Math.max(1, Math.floor(requested) || 1));
  const checkoutQuantity = inCart + addQuantity;

  return {
    inCart,
    limit: unitLimit,
    maxAdd,
    addQuantity,
    checkoutQuantity,
    canAdd: addQuantity > 0,
    canBuy: !uncertain && checkoutQuantity > 0 && checkoutQuantity <= unitLimit,
    addSubtotal: price * addQuantity,
    checkoutSubtotal: price * checkoutQuantity,
  };
}

export function pairPlan(primary:Product|null|undefined,companion:Product|null|undefined,cart:readonly CartItem[]){
  const first=purchasePlan(primary,cart,1);
  const second=purchasePlan(companion,cart,1);
  return {
    canAdd:!!primary&&!!companion&&primary.id!==companion.id&&first.canAdd&&second.canAdd,
    subtotal:(primary?.price??0)+(companion?.price??0),
  };
}

/** A group response describes selected-unit terms and physical inventory, not
 * a replacement catalogue product. Keep those two observations separate. */
export type GroupPurchaseObservation = {
  mine: boolean;
  productId: string;
  unitId?: string;
  resolvedUnitId?: string;
  unitMultiplier?: number | null;
  availableUnitStock?: number;
  quantity: number;
  product?: Partial<Omit<Product,'inventory'>> & {
    active?: boolean;
    inventory?: (NonNullable<Product['inventory']> & {reservedQuantity?:number}) | null;
  };
};

export function groupPurchaseUnitId(product: Product, row: Pick<GroupPurchaseObservation,'unitId'>) {
  return row.unitId || product.units?.find(unit=>unit.isDefault)?.id || product.units?.[0]?.id || '';
}

export function groupPurchaseState(product: Product, rows: readonly GroupPurchaseObservation[]) {
  const available = product.inventory?.availableQuantity ?? product.inventory?.quantity ?? 0;
  const changes: string[] = [];
  let usedBase = 0;
  for (const row of rows) {
    if (row.productId!==product.id || row.quantity===0) continue;
    const unitId=groupPurchaseUnitId(product,row);
    const unit=product.units?.find(item=>item.id===unitId);
    const multiplier=unit?.multiplier ?? (!unitId && !product.units?.length ? 1 : undefined);
    const raw=row.product;
    const compare=(field:string,observed:unknown,expected:unknown)=>{
      if(observed!==undefined && observed!==expected)changes.push(JSON.stringify([unitId,field,observed,expected]));
    };
    if(!Number.isSafeInteger(row.quantity)||row.quantity<0 || row.quantity>99 || !multiplier ||
      !Number.isSafeInteger(multiplier) || multiplier<1){
      changes.push(JSON.stringify([unitId,'invalid-unit-or-quantity',row.quantity,multiplier]));
      continue;
    }
    usedBase+=row.quantity*multiplier;
    compare('multiplier',row.unitMultiplier,multiplier);
    compare('active',raw?.active,true);
    compare('name',raw?.name,product.name);
    compare('unit',raw?.unit,unit?.name??product.unit);
    compare('price',raw?.price,unit?.price??product.price);
    // Only selected-unit oldPrice is authoritative (new API returns it).
    compare('oldPrice',raw?.oldPrice,unit ? unit.oldPrice??null : product.oldPrice??null);
    if(product.category==='combo'){
      if(product.id.startsWith('combo:') && product.comboPurchase && !raw?.comboPurchase)changes.push(JSON.stringify([unitId,'missing-group-combo-terms']));
      compare('comboStock',raw?.inventory?.quantity,available);
      if(raw?.comboPurchase && product.comboPurchase){
        compare('comboSignature',raw.comboPurchase.signature,product.comboPurchase.signature);
        const parts=raw.comboPurchase.components;
        if(!Array.isArray(parts)||parts.some(p=>!p||typeof p.productId!=='string'||!validBase(p.availableBase)))
          changes.push(JSON.stringify([unitId,'invalid-combo-stock']));
        else compare('comboPhysicalStock',physicalStockKey(parts),physicalStockKey(product.comboPurchase.components));
      }
      if(raw?.comboItems!==undefined && product.comboItems){
        if(!Array.isArray(raw.comboItems)||raw.comboItems.some(i=>!i||typeof i.productId!=='string'||!Number.isSafeInteger(i.qty)||i.qty<1))
          changes.push(JSON.stringify([unitId,'invalid-combo-composition']));
        else compare('comboComposition',compositionKey(raw.comboItems),compositionKey(product.comboItems));
      }
    }
    compare('seller',raw?.partnerStoreId??raw?.partnerStore?.id??(raw?.partnerStoreId===null||raw?.partnerStore===null?null:undefined),product.partnerStoreId??product.partnerStore?.id??null);
    compare('sellerOpen',raw?.partnerStore?.isOpenNow,true);
    compare('sellerStatus',raw?.partnerStore?.status,'ACTIVE');
    compare('sellerAvailability',raw?.partnerStore?.availability,'open');
    // Raw inventory is base stock. availableUnitStock is rounded down in the
    // selected pack, so never multiply it to guess exact base availability.
    const inv=raw?.inventory;
    if(inv?.reservedQuantity!==undefined && (!Number.isSafeInteger(inv.quantity) || inv.quantity<0 ||
      !Number.isSafeInteger(inv.reservedQuantity) || inv.reservedQuantity<0))changes.push(JSON.stringify([unitId,'invalid-inventory',inv.quantity,inv.reservedQuantity]));
    const base=inv?.availableQuantity ?? (inv?.reservedQuantity!==undefined
      ? Math.max(0,inv.quantity-inv.reservedQuantity) : undefined);
    compare('availableBase',base,available);
    compare('availableUnitStock',row.availableUnitStock,Math.floor(available/multiplier));
  }
  return {available,usedBase,conflict:changes.sort().join('|')};
}

/** The backend uses a managed combo's resolved sale unit, not necessarily
 * the smallest retail unit. The new projection includes the exact base
 * multiplier. Legacy/mocked snapshots can resolve it from the catalogue. */
const compositionKey=(items:readonly {productId:string;qty:number}[])=>JSON.stringify(items.map(i=>[i.productId,i.qty]).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))));
const physicalStockKey=(items:readonly {productId:string;availableBase:number}[])=>JSON.stringify(items.map(i=>[i.productId,i.availableBase]).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))));
const baseStock=(product:Product)=>product.inventory?.availableQuantity??product.inventory?.quantity??0;
const validBase=(value:number)=>Number.isSafeInteger(value)&&value>=0;
type GroupDemand={id:string;amount:number;available:number};
function comboDemand(product:Pick<Product,'comboPurchase'|'comboItems'>,catalog:ReadonlyMap<string,Product>):GroupDemand[]|null {
  const projected=product.comboPurchase?.components;
  if(projected){
    if(projected.length<2 || new Set(projected.map(p=>p.productId)).size!==projected.length ||
      (product.comboItems && compositionKey(product.comboItems)!==compositionKey(projected)))return null;
    const result=projected.map(p=>({id:p.productId,amount:p.qty*p.multiplier,
      available:catalog.has(p.productId)?Math.min(p.availableBase,baseStock(catalog.get(p.productId)!)):p.availableBase}));
    if(projected.some(p=>!Number.isSafeInteger(p.qty)||p.qty<1||!Number.isSafeInteger(p.multiplier)||p.multiplier<1) ||
      result.some(p=>!validBase(p.amount)||p.amount<1||!validBase(p.available)))return null;
    return result;
  }
  if(!product.comboItems?.length || new Set(product.comboItems.map(x=>x.productId)).size!==product.comboItems.length)return null;
  const result:GroupDemand[]=[];
  for(const item of product.comboItems){
    const part=catalog.get(item.productId);
    if(!part || part.category==='combo' || part.partnerStore?.isOpenNow===false)return null;
    const unit=part.units?.find(u=>u.isDefault)??part.units?.find(u=>u.multiplier===1);
    const amount=item.qty*(unit?.multiplier??1),available=baseStock(part);
    if(!validBase(amount)||amount<1||!validBase(available))return null;
    result.push({id:item.productId,amount,available});
  }
  return result;
}
function ordinaryDemand(product:Product,unit?:ProductUnit|null):GroupDemand[] {
  return [{id:product.id,amount:unit?.multiplier??1,available:baseStock(product)}];
}
/** Room rows carry selected-unit terms, not a complete catalogue. Use the
 * exact base stock and resolved multiplier from that snapshot. Never recover
 * base stock by multiplying a rounded availableUnitStock. */
function roomLineDemand(row:GroupPurchaseObservation):{parts:GroupDemand[];offerLimit?:number}|null {
  const raw=row.product, inv=raw?.inventory;
  if(raw?.active!==true||raw.partnerStore?.isOpenNow===false||!inv||
     (raw.id!==undefined&&raw.id!==row.productId))return null;
  if(row.productId.startsWith('combo:')||raw.category==='combo'){
    if(!raw.comboPurchase||!validBase(inv.quantity))return null;
    const parts=comboDemand(raw,new Map());
    return parts?{parts,offerLimit:inv.quantity}:null;
  }
  const multiplier=row.unitMultiplier;
  const reserved=inv.reservedQuantity;
  const available=inv.availableQuantity??(reserved!==undefined&&validBase(inv.quantity)&&validBase(reserved)
    ?Math.max(0,inv.quantity-reserved):undefined);
  if(!Number.isSafeInteger(multiplier)||!(multiplier!>0)||available===undefined||!validBase(available)||
    (row.availableUnitStock!==undefined&&row.availableUnitStock!==Math.floor(available/multiplier!)))return null;
  return {parts:[{id:row.productId,amount:multiplier!,available}]};
}

export type GroupBasketProjection = {
  catalog:ReadonlyMap<string,Product>;
  used:ReadonlyMap<string,number>;
  stock:ReadonlyMap<string,number>;
  comboCount:ReadonlyMap<string,number>;
  rowsById:ReadonlyMap<string,GroupPurchaseObservation[]>;
  conflicts:string;
  invalid:boolean;
};
/** Expand every member's exact-unit quantities once per group/catalog revision.
 * All offers sharing stock draw from the same base SKU buckets. No independent
 * combo reserve, no multiplying rounded availableUnitStock. */
export function groupBasketProjection(catalog:readonly Product[],rows:readonly GroupPurchaseObservation[], roomSnapshot=false):GroupBasketProjection {
  const byId=new Map(catalog.map(p=>[p.id,p]));
  const used=new Map<string,number>(),stock=new Map<string,number>(),comboCount=new Map<string,number>();
  const conflicts=new Set<string>();let invalid=false;
  const add=(part:GroupDemand,qty:number)=>{
    const amount=part.amount*qty;
    if(!validBase(amount)||!validBase(part.available)||!validBase((used.get(part.id)??0)+amount)){invalid=true;return;}
    used.set(part.id,(used.get(part.id)??0)+amount);
    stock.set(part.id,Math.min(stock.get(part.id)??Infinity,part.available));
  };
  const byRow=new Map<string,GroupPurchaseObservation[]>();
  for(const row of rows)if(row.quantity!==0){
    const list=byRow.get(row.productId)??[];list.push(row);byRow.set(row.productId,list);
  }
  for(const [id,observations] of byRow){
    const product=byId.get(id);
    if(product){
      const mismatch=groupPurchaseState(product,observations).conflict;
      if(mismatch)conflicts.add(JSON.stringify([id,mismatch]));
    }
    for(const row of observations){
      const raw=row.product;
      if(!Number.isSafeInteger(row.quantity)||row.quantity<1||row.quantity>99||
         raw?.active===false||raw?.partnerStore?.isOpenNow===false||
         product?.partnerStore?.isOpenNow===false){invalid=true;continue;}
      if(roomSnapshot){
        const demand=roomLineDemand(row);
        if(!demand){invalid=true;continue;}
        if(demand.offerLimit!==undefined){
          comboCount.set(id,(comboCount.get(id)??0)+row.quantity);
          if((comboCount.get(id)??0)>demand.offerLimit)invalid=true;
        }
        for(const part of demand.parts)add(part,row.quantity);
      }else if(id.startsWith('combo:')||product?.category==='combo'){
        if(!product||id.startsWith('combo:')&&!product.comboPurchase){invalid=true;continue;}
        const parts=comboDemand(product,byId);
        // Legacy group rows without explicit composition cannot establish
        // physical capacity for unknown components.
        if(!parts){invalid=true;continue;}
        comboCount.set(id,(comboCount.get(id)??0)+row.quantity);
        const limit=baseStock(product);
        if(!validBase(limit)||(comboCount.get(id)??0)>limit)invalid=true;
        for(const part of parts)add(part,row.quantity);
      }else if(product){
        const unitId=groupPurchaseUnitId(product,row);
        const unit=product.units?.find(u=>u.id===unitId);
        if(unitId&&!unit){invalid=true;continue;}
        add(ordinaryDemand(product,unit)[0]!,row.quantity);
      }else{
        // An absent SKU is not assumed available. Raw current group terms
        // allow a valid independent public preview to be reconciled later.
        const inv=raw?.inventory;
        const available=inv?.availableQuantity??(inv?.reservedQuantity!==undefined?Math.max(0,inv.quantity-inv.reservedQuantity):undefined);
        if(raw?.active!==true||available===undefined||!Number.isSafeInteger(row.unitMultiplier)||!(row.unitMultiplier!>0)){invalid=true;continue;}
        add({id,amount:row.unitMultiplier!,available},row.quantity);
      }
    }
  }
  if(roomSnapshot)for(const [id,count] of comboCount)
    if((byRow.get(id)??[]).some(row=>count>(roomLineDemand(row)?.offerLimit??-1)))invalid=true;
  for(const [id,amount] of used)if(amount>(stock.get(id)??0))invalid=true;
  return {catalog:byId,used,stock,comboCount,rowsById:byRow,conflicts:[...conflicts].sort().join('|'),invalid};
}

function maxPhysicalGroupAdd(demand:readonly GroupDemand[]|null,whole:GroupBasketProjection){
  return demand?.length?Math.max(0,Math.min(...demand.map(p=>Math.floor((Math.min(p.available,whole.stock.get(p.id)??Infinity)-(whole.used.get(p.id)??0))/p.amount)))):0;
}

/** The room owns its snapshot, independent of the catalogue or selected
 * shopping destination. Reuse the same physical-demand ledger as browsing. */
export function groupRoomBasketProjection(rows:readonly GroupPurchaseObservation[]){
  return groupBasketProjection([],rows,true);
}
export function groupRoomLineLimit(row:GroupPurchaseObservation,basket:GroupBasketProjection){
  const demand=roomLineDemand(row);
  const stock=demand?Math.min(...demand.parts.map(p=>Math.floor(p.available/p.amount)),demand.offerLimit??Infinity):0;
  const limit=Math.max(0,Math.min(99,row.quantity));
  if(!demand||basket.invalid||basket.conflicts)return {stock,limit,reason:'Kiểm tra tồn nhóm'};
  const offerRemaining=demand.offerLimit===undefined?Infinity:
    Math.min(demand.offerLimit,...(basket.rowsById.get(row.productId)??[]).map(r=>roomLineDemand(r)?.offerLimit??0))-(basket.comboCount.get(row.productId)??0);
  const add=Math.max(0,Math.min(99-row.quantity,maxPhysicalGroupAdd(demand.parts,basket),offerRemaining));
  return {stock,limit:row.quantity+add,reason:add>0?'':row.quantity>=99?'Tối đa 99':'Giỏ nhóm đã đủ'};
}

/** Own quantity is not group consumption. The 99-unit limit is per shopper;
 * physical stock is shared across every member and every sale unit. */
export function groupHomePurchasePlan(product: Product, own: readonly CartItem[], rows: readonly GroupPurchaseObservation[], requested:number, unit?: ProductUnit | null, basket?:GroupBasketProjection) {
  const plan=purchasePlan(product,own,requested,unit);
  const state=groupPurchaseState(product,basket?.rowsById.get(product.id)??(basket?[]:rows));
  const selected=unit?product.units?.find(item=>item.id===unit.id)??(product.units===undefined?unit:undefined):
    product.units?.find(item=>item.isDefault)??product.units?.[0];
  const price=selected?.price??product.price;
  const whole=basket??groupBasketProjection([product],rows);
  const combo=product.category==='combo';
  const demand=combo?(product.id.startsWith('combo:')&&!product.comboPurchase?null:comboDemand(product,whole.catalog)):ordinaryDemand(product,selected);
  const conflict=state.conflict||whole.conflicts;
  const maxPhysical=maxPhysicalGroupAdd(demand,whole);
  const remainingOffer=combo?state.available-(whole.comboCount.get(product.id)??0):Infinity;
  const maxAdd=conflict||whole.invalid||!plan.canAdd ? 0 : Math.max(0,Math.min(plan.maxAdd,maxPhysical,remainingOffer));
  const addQuantity=Math.min(maxAdd,Math.max(1,Math.floor(requested)||1));
  const usedBase=combo?(whole.comboCount.get(product.id)??0):(whole.used.get(product.id)??state.usedBase);
  return {...plan,...state,usedBase,conflict:state.conflict,maxAdd,limit:plan.inCart+maxAdd,addQuantity,checkoutQuantity:plan.inCart+addQuantity,
    canAdd:addQuantity>0,canBuy:!conflict&&!whole.invalid&&!!demand&&usedBase<=state.available&&plan.inCart+addQuantity>0,
    addSubtotal:addQuantity*price,checkoutSubtotal:(plan.inCart+addQuantity)*price,
    reason:conflict||!demand?'Thông tin món chưa xác nhận':whole.invalid?'Giỏ nhóm có món không khả dụng':maxAdd===0?'Giỏ nhóm đã đủ':''};
}

/** Project an independent personal/guest basket once per catalogue/cart
 * revision. A stale unrelated row must not lock the rest of the store. */
export function personalBasketProjection(catalog:readonly Product[],cart:readonly CartItem[]){
  const byId=new Map(catalog.map(p=>[p.id,p]));
  const used=new Map<string,number>(),stock=new Map<string,number>(),uncertain=new Set<string>();
  for(const row of cart){
    const current=byId.get(row.productId??row.product?.id??row.id)??catalog.find(p=>belongsToProduct(row,p));
    if(!current||current.partnerStore?.isOpenNow===false)continue;
    const id=canonicalCartUnit(row,current),chosen=current.units?.find(u=>u.id===id);
    if(current.category!=='combo'&&id&&!chosen){uncertain.add(current.id);continue;}
    const demand=current.category==='combo'?comboDemand(current,byId):ordinaryDemand(current,chosen);
    if(!demand){
      uncertain.add(current.id);
      for(const part of current.comboItems??[])uncertain.add(part.productId);
      continue;
    }
    for(const part of demand){
      const n=(used.get(part.id)??0)+part.amount*row.qty;
      if(!validBase(n))uncertain.add(part.id);
      used.set(part.id,n);stock.set(part.id,Math.min(stock.get(part.id)??Infinity,part.available));
    }
  }
  return {byId,used,stock,uncertain};
}
export function quantityLimitLabel(quantity: number, group = false, reason = '') {
  if (reason && reason !== 'Giỏ nhóm đã đủ' && reason !== 'Giỏ hàng đã đủ tồn khả dụng') return 'Kiểm tra giỏ';
  return quantity >= 99 ? 'Tối đa 99' : group ? 'Giỏ nhóm đã đủ' : 'Đã đủ tồn kho';
}

export function personalBrowsePurchasePlan(product:Product,cart:readonly CartItem[],catalog:readonly Product[],requested:number,unit?:ProductUnit|null,
  basket=personalBasketProjection(catalog,cart)) {
  const plan=purchasePlan(product,cart,requested,unit);
  const selected=unit??product.units?.find(u=>u.isDefault)??product.units?.[0];
  const combo=product.category==='combo';
  const target=combo?comboDemand(product,basket.byId):ordinaryDemand(product,selected);
  const uncertain=!target?.length||basket.uncertain.has(product.id)||!!target?.some(d=>basket.uncertain.has(d.id));
  const physicalRoom=target?.length?Math.min(...target.map(part=>Math.floor((Math.min(part.available,basket.stock.get(part.id)??Infinity)-(basket.used.get(part.id)??0))/part.amount))):0;
  const maxAdd=uncertain?0:Math.max(0,Math.min(plan.maxAdd,physicalRoom));
  const addQuantity=Math.min(maxAdd,Math.max(1,Math.floor(requested)||1)),price=selected?.price??product.price;
  return {...plan,maxAdd,limit:plan.inCart+maxAdd,addQuantity,checkoutQuantity:plan.inCart+addQuantity,canAdd:addQuantity>0,
    canBuy:plan.canBuy&&!uncertain&&physicalRoom>=0,addSubtotal:addQuantity*price,checkoutSubtotal:(plan.inCart+addQuantity)*price,
    reason:uncertain?'Thông tin món chưa xác nhận':maxAdd===0?'Giỏ hàng đã đủ tồn khả dụng':'',conflict:'',usedBase:basket.used.get(product.id)??0,available:baseStock(product)};
}
