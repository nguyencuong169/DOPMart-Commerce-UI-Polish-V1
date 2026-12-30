import { computed } from 'vue';
import { products, catalogBrowsePurchaseReason, homeComboPurchaseReason, refreshProducts, loadCombos } from '../stores/catalog';
import { actions, personalCartStatus } from '../runtime/storefront';
import { commerce } from '../stores/commerce';
import {
  canShopForGroup, changeGroupProduct, groupBusy, groupCartLines, homeGroupObservations, homeGroupPurchaseBasket,
  shoppingForGroup, shoppingGroupCode,
} from '../stores/groupShopping';
import { useRoute } from 'vue-router';
import { connected, remote, busy, sessionReady, sessionRevision } from '../services/customer';
import { groupHomePurchasePlan, purchasePlan, groupPurchaseState } from '../utils/productPurchase';
import type { CartItem, Product, ProductUnit } from '../types';

// Only discovery surfaces use this cart. /cart, checkout and reorders remain personal.
export function useBrowseBasket() {
  const currentRoute=useRoute();
  const home=()=>__STOREFRONT_DESIGN__==='v1' && currentRoute.name==='storefront';
  const catalogBrowse=()=>__STOREFRONT_DESIGN__==='v1' && currentRoute.name==='catalog';
  const verifiedBrowse=()=>home()||catalogBrowse();
  const personalReason=computed(()=>!verifiedBrowse() || !remote ? '' :
    !sessionReady.value ? 'Đang xác minh giỏ hàng' :
      connected.value && personalCartStatus.value!=='ready' ?
        (personalCartStatus.value==='loading' ? 'Đang tải giỏ hàng' : 'Chưa xác nhận được giỏ hàng') :
      connected.value && busy.value ? 'Đang cập nhật giỏ hàng' : '');
  // A pending write isn't an unavailable item or a closed group.
  const writing = computed(() => __STOREFRONT_DESIGN__ === 'v1' && (shoppingForGroup.value
    ? groupBusy.value && canShopForGroup.value
    : connected.value && busy.value && sessionReady.value &&
      (personalCartStatus.value === 'ready' || personalCartStatus.value === 'loading')));
  const lines = computed(() => shoppingForGroup.value ? groupCartLines.value : commerce.cart);
  const groupPlan = (product:Product, requested=1, unit?:ProductUnit|null) => {
    const plan=verifiedBrowse() && shoppingForGroup.value
      ? groupHomePurchasePlan(product,lines.value,homeGroupObservations.value,requested,unit,homeGroupPurchaseBasket.value)
      : {...purchasePlan(product,lines.value,requested,unit),reason:'',conflict:'',usedBase:0,available:product.inventory?.availableQuantity??product.inventory?.quantity??0};
    return catalogBrowse()&&product.partnerStore?.isOpenNow===false?
      {...plan,maxAdd:0,addQuantity:0,canAdd:false,canBuy:false,reason:'Gian hàng chưa nhận đơn'}:plan;
  };
  const groupConflict = (product:Product) => verifiedBrowse() && shoppingForGroup.value ? groupPurchaseState(product,homeGroupPurchaseBasket.value.rowsById.get(product.id)??[]).conflict : '';
  const blockedReason = computed(() => shoppingForGroup.value ? (!canShopForGroup.value || groupBusy.value ? 'Giỏ nhóm chưa sẵn sàng' : '') : personalReason.value);
  const blocked = computed(() => !!blockedReason.value);
  const route = computed(() => shoppingForGroup.value
    ? { name: 'group-order', params: { code: shoppingGroupCode.value } }
    : '/cart');
  async function editGroup(id: string, quantity: number, unitId: string | undefined, target: string) {
    const ok = await changeGroupProduct(id, quantity, unitId, target, verifiedBrowse());
    if (!ok) actions.showToast(verifiedBrowse()?'Chưa xác nhận được lần cập nhật giỏ nhóm. Kiểm tra giỏ trước khi tiếp tục.':'Chưa cập nhật được giỏ nhóm. Kiểm tra trạng thái nhóm hoặc tồn kho.', verifiedBrowse()?'info':'error');
    return ok;
  }
  // The public snapshot is not a reservation. For Catalog increases, bind
  // the exact reviewed offer to an action; guest drafts re-read before saving.
  function catalogOffer(id:string,unitId?:string){
    const product=products.find(p=>p.id===id);
    if(!product||catalogBrowsePurchaseReason.value)return undefined;
    if(product.category==='combo'&&id.startsWith('combo:')&&
      (!product.comboPurchase?.signature||homeComboPurchaseReason(product)))return undefined;
    const unit=unitId?product.units?.find(u=>u.id===unitId):undefined;
    if(unitId&&!unit||product.partnerStore?.isOpenNow===false)return undefined;
    return {product,unit,signature:product.comboPurchase?.signature,
      terms:JSON.stringify([product.name,product.partnerStoreId,unit?.id??'',unit?.name??product.unit,unit?.multiplier??1,unit?.price??product.price,unit?.oldPrice??product.oldPrice,product.comboPurchase?.signature])};
  }
  async function prepareCatalogIncrease(id:string,unitId?:string){
    const reviewed=catalogOffer(id,unitId);
    if(!reviewed){actions.showToast('Chưa xác nhận được sản phẩm. Kiểm tra lại trước khi thêm.','info');return;}
    if(remote&&!connected.value){
      const session=sessionRevision();
      await Promise.all([refreshProducts(),...(reviewed.product.category==='combo'?[loadCombos(true)]:[])]);
      const fresh=catalogOffer(id,unitId);
      if(!catalogBrowse()||session!==sessionRevision()||connected.value||shoppingForGroup.value||fresh?.terms!==reviewed.terms){
        actions.showToast('Thông tin món vừa thay đổi. Kiểm tra lại trước khi thêm.','info');return;
      }
    }
    return {reviewedBrowse:true as const,signature:reviewed.signature};
  }
  async function add(id: string, quantity: number, unitId?: string, target = shoppingGroupCode.value) {
    if(!target && personalReason.value)return false;
    if(target){
      if(catalogBrowse()&&quantity>0&&!catalogOffer(id,unitId))return false;
      return editGroup(id, quantity, unitId, target);
    }
    const catalogAtClick=catalogBrowse();
    const opts=catalogAtClick?await prepareCatalogIncrease(id,unitId):undefined;
    if(catalogAtClick&&(!catalogBrowse()||!opts) || shoppingGroupCode.value!==target)return false;
    return actions.addToCart(id, quantity, unitId,opts);
  }
  async function step(line: CartItem, delta: number) {
    const target = shoppingGroupCode.value;
    if(!target && personalReason.value)return false;
    const id=line.productId??line.id;
    if(target){
      if(catalogBrowse()&&delta>0&&!catalogOffer(id,line.unitId))return false;
      return editGroup(id, delta, line.unitId, target);
    }
    const catalogAtClick=catalogBrowse();
    const opts=catalogAtClick?(delta>0?await prepareCatalogIncrease(id,line.unitId):{reviewedBrowse:true as const}):undefined;
    if(catalogAtClick&&(!catalogBrowse()||!opts)||shoppingGroupCode.value!==target)return false;
    return actions.changeCart(line.id, delta,opts);
  }
  return { lines, groupPlan, groupConflict, blocked, writing, blockedReason, route, add, step, forGroup: shoppingForGroup, target: shoppingGroupCode };
}
