import type { CartItem, Product, ProductUnit } from '../types';
import { stockLimit } from './guestCart';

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

  const multiplier = selectedUnit?.multiplier || 1;
  const price = selectedUnit?.price ?? product.price;

  // Available base stock from inventory
  const baseAvailable = Math.max(0, Math.floor(product.inventory?.availableQuantity ?? product.inventory?.quantity ?? 0));

  // Base stock already consumed by other units of this product in cart
  const otherLinesBaseUsage = cart.reduce((sum, item) => {
    const prodId = item.productId || item.id.split(':')[0];
    if (prodId === product.id) {
      const itemUnitId = item.unitId || '';
      const currentUnitId = selectedUnit?.id || '';
      if (itemUnitId !== currentUnitId) {
        const itemMult = item.unitMultiplier || (item.unitId ? product.units?.find(u => u.id === item.unitId)?.multiplier : 1) || 1;
        return sum + item.qty * itemMult;
      }
    }
    return sum;
  }, 0);

  // Remaining base units available for this unit
  const remainingBaseForThisUnit = Math.max(0, baseAvailable - otherLinesBaseUsage);
  const unitLimit = Math.max(0, Math.min(99, Math.floor(remainingBaseForThisUnit / multiplier)));

  // Current quantity of THIS unit in cart
  const lineKey = selectedUnit ? `${product.id}:${selectedUnit.id}` : product.id;
  const inCart = cart.find(item => item.id === lineKey || (item.productId === product.id && item.unitId === (selectedUnit?.id || '')))?.qty ?? 0;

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
    canBuy: checkoutQuantity > 0 && checkoutQuantity <= unitLimit,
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
