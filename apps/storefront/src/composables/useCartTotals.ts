import { computed } from 'vue';
import { commerce, checkoutState } from '../stores/commerce';
import { PRODUCTS } from '../data/mockData';
import { calculateCartTotals } from '../utils/cartTotals';
export function useCartTotals(){return computed(()=>calculateCartTotals(commerce.cart,PRODUCTS,checkoutState.coupon));}
