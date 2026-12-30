import { computed } from 'vue';
import { actions, personalCartStatus } from '../runtime/storefront';
import { commerce } from '../stores/commerce';
import {
  canShopForGroup, changeGroupProduct, groupBusy, groupCartLines, homeGroupObservations, homeGroupPurchaseBasket,
  shoppingForGroup, shoppingGroupCode,
} from '../stores/groupShopping';
import { useRoute } from 'vue-router';
import { connected, remote, busy, sessionReady } from '../services/customer';
import { groupHomePurchasePlan, purchasePlan, groupPurchaseState } from '../utils/productPurchase';
import type { CartItem, Product, ProductUnit } from '../types';

// Only discovery surfaces use this cart. /cart, checkout and reorders remain personal.
export function useBrowseBasket() {
  const currentRoute=useRoute();
  const home=()=>__STOREFRONT_DESIGN__==='v1' && currentRoute.name==='storefront';
  const personalReason=computed(()=>!home() || !remote ? '' :
    !sessionReady.value ? 'Đang xác minh giỏ hàng' :
      connected.value && personalCartStatus.value!=='ready' ?
        (personalCartStatus.value==='loading' ? 'Đang tải giỏ hàng' : 'Chưa xác nhận được giỏ hàng') :
      connected.value && busy.value ? 'Đang cập nhật giỏ hàng' : '');
  const lines = computed(() => shoppingForGroup.value ? groupCartLines.value : commerce.cart);
  const groupPlan = (product:Product, requested=1, unit?:ProductUnit|null) => {
    if(home() && shoppingForGroup.value)return groupHomePurchasePlan(product,lines.value,homeGroupObservations.value,requested,unit,homeGroupPurchaseBasket.value);
    return {...purchasePlan(product,lines.value,requested,unit),reason:'',conflict:'',usedBase:0,available:product.inventory?.availableQuantity??product.inventory?.quantity??0};
  };
  const groupConflict = (product:Product) => home() && shoppingForGroup.value ? groupPurchaseState(product,homeGroupPurchaseBasket.value.rowsById.get(product.id)??[]).conflict : '';
  const blockedReason = computed(() => shoppingForGroup.value ? (!canShopForGroup.value || groupBusy.value ? 'Giỏ nhóm chưa sẵn sàng' : '') : personalReason.value);
  const blocked = computed(() => !!blockedReason.value);
  const route = computed(() => shoppingForGroup.value
    ? { name: 'group-order', params: { code: shoppingGroupCode.value } }
    : '/cart');
  async function editGroup(id: string, quantity: number, unitId: string | undefined, target: string) {
    const ok = await changeGroupProduct(id, quantity, unitId, target, home());
    if (!ok) actions.showToast(home()?'Chưa xác nhận được lần cập nhật giỏ nhóm. Kiểm tra giỏ trước khi tiếp tục.':'Chưa cập nhật được giỏ nhóm. Kiểm tra trạng thái nhóm hoặc tồn kho.', home()?'info':'error');
    return ok;
  }
  function add(id: string, quantity: number, unitId?: string, target = shoppingGroupCode.value) {
    if(!target && personalReason.value)return Promise.resolve(false);
    return target ? editGroup(id, quantity, unitId, target) : actions.addToCart(id, quantity, unitId);
  }
  function step(line: CartItem, delta: number) {
    const target = shoppingGroupCode.value;
    if(!target && personalReason.value)return Promise.resolve(false);
    return target ? editGroup(line.productId ?? line.id, delta, line.unitId, target) : actions.changeCart(line.id, delta);
  }
  return { lines, groupPlan, groupConflict, blocked, blockedReason, route, add, step, forGroup: shoppingForGroup, target: shoppingGroupCode };
}
