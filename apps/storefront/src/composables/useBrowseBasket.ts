import { computed } from 'vue';
import { actions } from '../runtime/storefront';
import { commerce } from '../stores/commerce';
import {
  canShopForGroup, changeGroupProduct, groupBusy, groupCartLines,
  shoppingForGroup, shoppingGroupCode,
} from '../stores/groupShopping';
import type { CartItem } from '../types';

// Only discovery surfaces use this cart. /cart, checkout and reorders remain personal.
export function useBrowseBasket() {
  const lines = computed(() => shoppingForGroup.value ? groupCartLines.value : commerce.cart);
  const blocked = computed(() => shoppingForGroup.value && (!canShopForGroup.value || groupBusy.value));
  const route = computed(() => shoppingForGroup.value
    ? { name: 'group-order', params: { code: shoppingGroupCode.value } }
    : '/cart');
  async function editGroup(id: string, quantity: number, unitId: string | undefined, target: string) {
    const ok = await changeGroupProduct(id, quantity, unitId, target);
    if (!ok) actions.showToast('Chưa cập nhật được giỏ nhóm. Kiểm tra trạng thái nhóm hoặc tồn kho.', 'error');
    return ok;
  }
  function add(id: string, quantity: number, unitId?: string, target = shoppingGroupCode.value) {
    return target ? editGroup(id, quantity, unitId, target) : actions.addToCart(id, quantity, unitId);
  }
  function step(line: CartItem, delta: number) {
    const target = shoppingGroupCode.value;
    return target ? editGroup(line.productId ?? line.id, delta, line.unitId, target) : actions.changeCart(line.id, delta);
  }
  return { lines, blocked, route, add, step, forGroup: shoppingForGroup, target: shoppingGroupCode };
}
