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

/** Own quantity is not group consumption. The 99-unit limit is per shopper;
 * physical stock is shared across every member and every sale unit. */
export function groupHomePurchasePlan(product: Product, own: readonly CartItem[], rows: readonly GroupPurchaseObservation[], requested:number, unit?: ProductUnit | null) {
  const plan=purchasePlan(product,own,requested,unit);
  const state=groupPurchaseState(product,rows);
  const selected=unit?product.units?.find(item=>item.id===unit.id)??(product.units===undefined?unit:undefined):
    product.units?.find(item=>item.isDefault)??product.units?.[0];
  const mult=selected?.multiplier??1;
  const price=selected?.price??product.price;
  const hasGroupRows=rows.some(row=>row.productId===product.id && row.quantity>0);
  // An absent observation (e.g. no member has this product) follows the
  // ordinary validated catalogue plan.
  if(!hasGroupRows)return {...plan,...state,reason:''};
  const maxAdd=state.conflict || !plan.canAdd ? 0 : Math.max(0,Math.min(plan.maxAdd,Math.floor((state.available-state.usedBase)/mult)));
  const addQuantity=Math.min(maxAdd,Math.max(1,Math.floor(requested)||1));
  return {...plan,...state,maxAdd,limit:plan.inCart+maxAdd,addQuantity,checkoutQuantity:plan.inCart+addQuantity,
    canAdd:addQuantity>0,canBuy:!state.conflict && state.usedBase<=state.available && plan.inCart+addQuantity>0,
    addSubtotal:addQuantity*price,checkoutSubtotal:(plan.inCart+addQuantity)*price,
    reason:state.conflict?'Thông tin món chưa xác nhận':maxAdd===0?'Giỏ nhóm đã đủ':''};
}
