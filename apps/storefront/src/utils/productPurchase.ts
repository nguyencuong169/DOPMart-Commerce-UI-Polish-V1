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
