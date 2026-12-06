import type { CartItem, Product } from '../types';
import { stockLimit } from './guestCart';

export function purchasePlan(product:Product|null|undefined,cart:readonly CartItem[],requested:number){
  const inCart=product?(cart.find(item=>item.id===product.id)?.qty??0):0;
  const limit=product?stockLimit(product):0;
  const maxAdd=Math.max(0,limit-inCart);
  const addQuantity=Math.min(maxAdd,Math.max(1,Math.floor(requested)||1));
  const checkoutQuantity=inCart+addQuantity;
  return {
    inCart,limit,maxAdd,addQuantity,checkoutQuantity,
    canAdd:!!product&&addQuantity>0,
    canBuy:!!product&&checkoutQuantity>0&&checkoutQuantity<=limit,
    addSubtotal:(product?.price??0)*addQuantity,
    checkoutSubtotal:(product?.price??0)*checkoutQuantity,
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
