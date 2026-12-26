import { computed } from 'vue';
import { commerce, checkoutState } from '../stores/commerce';
import { products } from '../stores/catalog';
import { calculateCartTotals } from '../utils/cartTotals';
export function useCartTotals(useLiveStock = () => false) {
  return computed(() => calculateCartTotals(commerce.cart, products, checkoutState.coupon, useLiveStock()));
}
