import { defineStore } from 'pinia';
import { reactive, computed } from 'vue';
import type { CartItem } from '../types';
export const commerce = reactive<{cart: CartItem[]; wishlist: string[]}>({cart: [], wishlist: []});
export const cartCount = computed(() => commerce.cart.reduce((sum, item) => sum + item.qty, 0));
export const wishlistCount = computed(() => commerce.wishlist.length);

export const checkoutState = reactive<{productId:string;view:string;coupon:{code:string;amount:number}|null}>({productId:'p1',view:'storefront',coupon:{code:'FREESHIP',amount:20000}});

export const useCommerceStore = defineStore('commerce', () => ({ commerce, checkoutState, cartCount, wishlistCount }));
