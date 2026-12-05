import { computed } from 'vue';
import { commerce, checkoutState } from '../stores/commerce';
import { products } from '../stores/catalog';
import { remote } from '../services/customer';
import { PRODUCTS } from '../data/mockData';
import { calculateCartTotals } from '../utils/cartTotals';
export function useCartTotals(){return computed(()=>calculateCartTotals(commerce.cart,remote?products:PRODUCTS,checkoutState.coupon));}
