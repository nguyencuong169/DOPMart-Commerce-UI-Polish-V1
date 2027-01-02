import { computed } from 'vue';
import { products, catalogStorePurchaseReason, catalog, loadPartnerStores, catalogBrowsePurchaseReason, error as catalogError, loading as catalogLoading, homeComboPurchaseReason, refreshProducts, loadCombos } from '../stores/catalog';
import { dealsBrowsePurchaseReason } from '../stores/deals';
import { actions, personalCartStatus } from '../runtime/storefront';
import { commerce } from '../stores/commerce';
import {
  canShopForGroup, changeGroupProduct, groupBusy, groupCartLines, homeGroupObservations, homeGroupPurchaseBasket,
  shoppingForGroup, shoppingGroupCode,
} from '../stores/groupShopping';
import { useRoute } from 'vue-router';
import { connected, remote, busy, sessionReady, sessionRevision } from '../services/customer';
import { groupHomePurchasePlan, purchasePlan, groupPurchaseState, personalBrowsePurchasePlan, personalBasketProjection } from '../utils/productPurchase';
import { reviewedSaleTerms } from '../utils/reviewedSaleTerms';
import type { CartItem, Product, ProductUnit } from '../types';

const personalCatalogBasket=computed(()=>personalBasketProjection(products,commerce.cart));

// Only discovery surfaces use this cart. /cart, checkout and reorders remain personal.
export function useBrowseBasket(guard?: { available: () => boolean; epoch: () => number; reviewed?: () => boolean }) {
  const currentRoute=useRoute();
  const home=()=>__STOREFRONT_DESIGN__==='v1' && currentRoute.name==='storefront';
  const catalogBrowse=()=>__STOREFRONT_DESIGN__==='v1' && currentRoute.name==='catalog';
  const dealsBrowse=()=>__STOREFRONT_DESIGN__==='v1' && currentRoute.name==='deals';
  const guardedBrowse=()=>!!guard && (guard.reviewed?.() ?? true) && __STOREFRONT_DESIGN__==='v1' && !home();
  const reviewedBrowse=()=>catalogBrowse()||dealsBrowse()||guardedBrowse();
  const verifiedBrowse=()=>home()||reviewedBrowse();
  const personalReason=computed(()=>!verifiedBrowse() || !remote ? '' :
    !sessionReady.value ? 'Đang xác minh giỏ hàng' :
      connected.value && personalCartStatus.value!=='ready' ?
        (personalCartStatus.value==='loading' ? 'Đang tải giỏ hàng' : 'Chưa xác nhận được giỏ hàng') :
      connected.value && busy.value ? 'Đang cập nhật giỏ hàng' : '');
  const lines = computed(() => shoppingForGroup.value ? groupCartLines.value : commerce.cart);
  const groupPlan = (product:Product, requested=1, unit?:ProductUnit|null) => {
    const plan=__STOREFRONT_DESIGN__==='v1' && shoppingForGroup.value
      ? groupHomePurchasePlan(product,lines.value,homeGroupObservations.value,requested,unit,homeGroupPurchaseBasket.value)
      : reviewedBrowse() ? personalBrowsePurchasePlan(product,lines.value,products,requested,unit,personalCatalogBasket.value)
      : {...purchasePlan(product,lines.value,requested,unit),reason:'',conflict:'',usedBase:0,available:product.inventory?.availableQuantity??product.inventory?.quantity??0};
    const storeReason=reviewedBrowse()?catalogStorePurchaseReason(product,catalogBrowse()):'';
    return storeReason?{...plan,maxAdd:0,addQuantity:0,canAdd:false,canBuy:false,reason:storeReason}:plan;
  };
  const groupConflict = (product:Product) => verifiedBrowse() && shoppingForGroup.value ? groupPurchaseState(product,homeGroupPurchaseBasket.value.rowsById.get(product.id)??[]).conflict : '';
  const blockedReason = computed(() => guard && !guard.available() ? 'Chưa xác nhận được sản phẩm' : shoppingForGroup.value ? (!canShopForGroup.value || groupBusy.value ? 'Giỏ nhóm chưa sẵn sàng' : '') : personalReason.value);
  // A write includes its verification read. Keep the lock, without turning
  // every product in the catalogue into an unavailable item during that read.
  const writing = computed(() => __STOREFRONT_DESIGN__==='v1' && (shoppingForGroup.value
    ? groupBusy.value && canShopForGroup.value
    : verifiedBrowse() && connected.value && busy.value && sessionReady.value &&
      (personalCartStatus.value === 'ready' || personalCartStatus.value === 'loading')));
  const blocked = computed(() => !!blockedReason.value);
  const route = computed(() => shoppingForGroup.value
    ? { name: 'group-order', params: { code: shoppingGroupCode.value } }
    : '/cart');
  async function editGroup(id: string, quantity: number, unitId: string | undefined, target: string, saleTerms?:string) {
    const path=currentRoute.fullPath, epoch=guard?.epoch();
    const ok = await changeGroupProduct(id, quantity, unitId, target, verifiedBrowse(), saleTerms, (reviewedBrowse()||guard)?()=>currentRoute.fullPath===path&&(!guard||(guard.available()&&guard.epoch()===epoch))&&(quantity<=0||!reviewedBrowse()||!!catalogOffer(id,unitId)):undefined);
    if (!ok) actions.showToast(verifiedBrowse()?'Chưa xác nhận được lần cập nhật giỏ nhóm. Kiểm tra giỏ trước khi tiếp tục.':'Chưa cập nhật được giỏ nhóm. Kiểm tra trạng thái nhóm hoặc tồn kho.', verifiedBrowse()?'info':'error');
    return ok;
  }
  // The public snapshot is not a reservation. For Catalog increases, bind
  // the exact reviewed offer to an action; guest drafts re-read before saving.
  function catalogOffer(id:string,unitId?:string){
    const product=products.find(p=>p.id===id);
    const readReason=dealsBrowse()?dealsBrowsePurchaseReason.value:catalogBrowse()?catalogBrowsePurchaseReason.value:guard?(catalogError.value||catalogLoading.value||!guard.available()):catalogBrowsePurchaseReason.value;
    if(!product||readReason)return undefined;
    if(product.category==='combo'&&id.startsWith('combo:')&&
      (!product.comboPurchase?.signature||homeComboPurchaseReason(product)))return undefined;
    const unit=unitId?product.units?.find(u=>u.id===unitId):product.units?.find(u=>u.isDefault)??product.units?.[0];
    if(unitId&&!unit||catalogStorePurchaseReason(product,catalogBrowse()))return undefined;
    const saleTerms=product.category==='combo'?undefined:reviewedSaleTerms(product,unit?.id);
    if(product.category!=='combo'&&!saleTerms)return undefined;
    return {product,unit,signature:product.comboPurchase?.signature,saleTerms,terms:saleTerms??product.comboPurchase?.signature??JSON.stringify([product.name,product.price,product.oldPrice,product.comboItems])};
  }
  async function prepareCatalogIncrease(id:string,unitId?:string){
    const reviewed=catalogOffer(id,unitId);
    if(!reviewed){actions.showToast('Chưa xác nhận được sản phẩm. Kiểm tra lại trước khi thêm.','info');return;}
    const session=sessionRevision(),path=currentRoute.fullPath,wasConnected=connected.value,epoch=guard?.epoch();
    const validContext=()=>reviewedBrowse()&&currentRoute.fullPath===path&&session===sessionRevision()&&connected.value===wasConnected&&!shoppingForGroup.value&&(!guard||(guard.available()&&guard.epoch()===epoch));
    if(remote&&!connected.value){
      await Promise.all([refreshProducts(),...(reviewed.product.category==='combo'?[loadCombos(true)]:[]),...(catalogBrowse()&&catalog.store&&reviewed.product.partnerStoreId===catalog.store?[loadPartnerStores(true)]:[])]);
      const fresh=catalogOffer(id,unitId);
      if(!validContext()||fresh?.terms!==reviewed.terms){
        actions.showToast('Thông tin món vừa thay đổi. Kiểm tra lại trước khi thêm.','info');return;
      }
    }
    return {reviewedBrowse:true as const,signature:reviewed.signature,saleTerms:reviewed.saleTerms,validContext:()=>validContext()&&catalogOffer(id,unitId)?.terms===reviewed.terms};
  }
  async function add(id: string, quantity: number, unitId?: string, target = shoppingGroupCode.value) {
    if(guard&&!guard.available() || !target && personalReason.value)return false;
    if(target){
      const reviewed=reviewedBrowse()&&quantity>0?catalogOffer(id,unitId):undefined;
      if(reviewedBrowse()&&quantity>0&&!reviewed)return false;
      return editGroup(id, quantity, unitId, target, reviewed?.saleTerms);
    }
    const catalogAtClick=reviewedBrowse();
    const opts=catalogAtClick?await prepareCatalogIncrease(id,unitId):undefined;
    if(catalogAtClick&&(!reviewedBrowse()||!opts) || shoppingGroupCode.value!==target)return false;
    return actions.addToCart(id, quantity, unitId,opts);
  }
  async function step(line: CartItem, delta: number) {
    const target = shoppingGroupCode.value;
    if(guard&&!guard.available() || !target && personalReason.value)return false;
    const id=line.productId??line.id;
    if(target){
      const reviewed=reviewedBrowse()&&delta>0?catalogOffer(id,line.unitId):undefined;
      if(reviewedBrowse()&&delta>0&&!reviewed)return false;
      return editGroup(id, delta, line.unitId, target, reviewed?.saleTerms);
    }
    const catalogAtClick=reviewedBrowse();
    const epoch=guard?.epoch(),path=currentRoute.fullPath,session=sessionRevision();
    const opts=catalogAtClick?(delta>0?await prepareCatalogIncrease(id,line.unitId):{reviewedBrowse:true as const,
      ...(guard?{validContext:()=>guard.available()&&guard.epoch()===epoch&&currentRoute.fullPath===path&&sessionRevision()===session&&!shoppingForGroup.value}: {})}):undefined;
    if(catalogAtClick&&(!reviewedBrowse()||!opts)||shoppingGroupCode.value!==target)return false;
    return actions.changeCart(line.id, delta,opts);
  }
  return { lines, groupPlan, groupConflict, blocked, blockedReason, writing, route, add, step, forGroup: shoppingForGroup, target: shoppingGroupCode };
}
