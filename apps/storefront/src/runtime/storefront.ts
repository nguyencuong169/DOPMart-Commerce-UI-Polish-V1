import { checkoutState } from "../stores/commerce";
import { formatMoney } from "../utils/formatMoney";
import { makeProductSvgDataUrl } from "../utils/productArtwork";

let navigationHandler: ((view: string, tab?: string, productId?: string) => void) | undefined;

export const actions: Record<string, (...args: any[]) => any> = {
  switchView(view: string, tab?: string) {
    checkoutState.view = view;
    navigationHandler?.(view, tab);
  },
  openCollection(title: string, category: string) {
    checkoutState.view = 'catalog';
    navigationHandler?.('catalog', undefined, undefined);
  },
  openDetail(id: string) {
    checkoutState.view = 'pdp';
    navigationHandler?.('pdp', undefined, id);
  },
  toggleWish(id: string) {},
  addToCart(id: string, qty: number = 1) {},
  clearSearch(query?: string) {},
  handleSearch(value: string) {},
  openCart() {
    navigationHandler?.('cart');
  },
  openStorefrontSection(sectionId?: string) {
    navigationHandler?.('storefront');
  },
  openWishlist() {
    navigationHandler?.('account', 'wishlist');
  },
  scrollToSection(id: string) {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  },
  toggleAccountView() {
    navigationHandler?.('account', 'overview');
  },
  toggleDrawer() {},
  toggleMobileSearch() {},
  showToast(message: string) {
    alert(message);
  },
  saveAndApplyVoucher() {},
  changeCart(id: string, delta: number) {},
  toggleCartItemCheck(id: string) {},
  setDefaultAddress(id: string) {},
  deleteAddress(id: string) {},
  applyCouponCode(code: string) {},
  saveProfileModal(name?: string, phone?: string, email?: string, dob?: string) {},
  saveNewAddress(label?: string, detail?: string) {},
  submitCheckoutOrder(form: any, payMethod: string) {},
  getStoreHoursStatus() {
    return { isOpen: true, checkoutBadge: 'Mở cửa 8:30 – 17:30' };
  },
  getCheckoutBagSvg() {
    return '';
  },
  backdropClose(event: MouseEvent, modalId: string) {
    if (event.target instanceof HTMLElement && event.target.id === modalId) {
      const el = document.getElementById(modalId);
      if (el) el.style.display = 'none';
    }
  },
  closeModal(modalId: string) {
    const el = document.getElementById(modalId);
    if (el) el.style.display = 'none';
  },
  choosePayment() {},
  getCartBasketSvg() {
    return '';
  },
  toggleAllCartChecks() {},
  removeCartItem(id: string) {},
  removeSelectedCartItems() {},
  proceedToCheckout() {},
  copyGroupOrderInvite() {},
  openCouponModal() {},
  openCatalogCategory(catId: string) {
    navigationHandler?.('catalog', undefined, catId);
  },
  rebuyOrder(orderId: string) {
    navigationHandler?.('pdp', undefined, orderId);
  },
  formatMoney(amount: number) {
    return formatMoney(amount);
  },
  getCategorySvg(catId: string) {
    return '';
  },
  makeProductSvgDataUrl(artType: string) {
    return makeProductSvgDataUrl(artType as any);
  },
  handleMobileNav() {},
};

export function initializeStorefront() {
  // Initialization hook for storefront runtime
}

export function installHandlers() {
  // Install global event handlers
}

export function setNavigation(
  handler: ((view: string, tab?: string, productId?: string) => void) | undefined
) {
  navigationHandler = handler;
}

export function clearRemoteCart() {
  // Clear remote cart on logout
}

export function checkoutDefaults() {
  return {
    name: '',
    phone: '',
    street: '',
    city: '',
    ward: '',
    save: false,
  };
}

export function reloadRemoteCart() {
  // Reload remote cart from server
}

export function reloadRemoteWishlist() {
  // Reload remote wishlist from server
}

export function renderLoginPage() {
  const loginPage = document.createElement('login-page');
  document.body.appendChild(loginPage);
}