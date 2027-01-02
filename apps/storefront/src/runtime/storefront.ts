import { readUncheckedCartLines, restoreCartLineCheck, saveUncheckedCartLines } from '../utils/personalCartSelection';
import { validServerCartSnapshot } from '../utils/catalogSnapshot';
import { belongsToProduct, canonicalCartUnit, purchasePlan, personalBrowsePurchasePlan } from '../utils/productPurchase';
import { observedPersonalSaleTerms } from '../utils/reviewedSaleTerms';
import { notify, type FeedbackTone, type FeedbackAction } from '../stores/feedback';
import { changeWishlist, validWishlist, type WishRow } from '../utils/wishlistRecovery';
import { CUSTOMER_ACCESS_TOKEN_KEY } from '../utils/customerSession';
import { cartErrorMessage } from '../utils/cartErrors';
import { checkoutDraft, clearCheckoutDraft, restoreVoucherSelection, clearGroupVoucherSelection } from '../stores/checkoutDraft';
import { commerce, checkoutState, wishlistPending } from '../stores/commerce';
import { catalog, products, loadProducts, refreshProducts, loadCombos, resetCatalog, beginCatalogObservation, observeCartProduct } from '../stores/catalog';
import { auth } from '../stores/auth';
import { orderState } from '../stores/orders';
import { modalState } from '../stores/modal';
import { setDrawerOpen } from '../stores/mobileUi';
import { homeState } from '../stores/home';
import { formatMoney } from '../utils/formatMoney';
import { calculateCartTotals } from '../utils/cartTotals';
import * as customer from '../services/customer';
import { router } from '../router';
import type { CartItem, Product } from '../types';
import { computed, ref, watch, onMounted, onUnmounted } from 'vue';
import { readGuestCart, writeGuestCart, stockLimit, mergeQuantity, GUEST_CART_KEY, GUEST_TRANSFER_KEY, readGuestTransfer, subtractGuestQuantity, guestCartFingerprint, verifyGuestCartWrite, type GuestTransfer, withGuestBasketLock, readGuestClaim, saveGuestClaim, GUEST_CLAIM_KEY, guestRequestId, type GuestClaim } from '../utils/guestCart';
import { readGuestAttempt, readGuestHandoff, saveGuestHandoff, readSharedGuestCheckout, sharedGuestCheckoutKey } from '../utils/guestCheckout';

const v2 = typeof __STOREFRONT_DESIGN__ !== 'undefined' && __STOREFRONT_DESIGN__ !== 'v1';
export const usesLiveGuestStock = () => !v2 && customer.remote && !customer.connected.value;
const cartReadPhase = ref<'loading' | 'ready' | 'error' | 'stale'>('loading');
let verifiedCart = false;
const legacyWishlist = typeof __STOREFRONT_DESIGN__ !== 'undefined' && __STOREFRONT_DESIGN__ === 'v2';
let wishlistReadSequence = 0;
let wishlistReadCount=0;
const wishlistReadPhase=ref<'loading'|'ready'|'stale'|'error'>('loading');
let wishlistVerified=false;
export const wishlistStatus=computed(()=>!customer.remote?'ready':
  !customer.sessionReady.value?'loading':customer.connected.value?wishlistReadPhase.value:'ready');
function applyWishlistSnapshot(rows:WishRow[]){
  commerce.wishlist=[...new Set(rows.map(row=>row.productId))];
  wishlistVerified=true;
  wishlistReadPhase.value='ready';
  wishlistSnapshotRevision.value++;
}
function markWishlistUnconfirmed(){
  wishlistReadPhase.value=wishlistVerified?'stale':'error';
}
let pendingWishlistSession:number|undefined;
let wishlistRefreshTimer:ReturnType<typeof setTimeout>|undefined;
export const wishlistSnapshotRevision=ref(0);
const readWishlist = () => customer.request<WishRow[]>('/commerce/wishlist');
let cartReadSequence = 0;
let cartSessionRevision = 0;
export const personalCartSession = () => cartSessionRevision;
/** Whether the lines on screen are really the saved basket, so no page calls a basket empty before reading it. */
export const personalCartRead = computed(() =>
  !customer.remote ? 'ready' :
    !customer.sessionReady.value ? 'loading' :
      customer.connected.value ? cartReadPhase.value : 'ready',
);
/** Do not allow authenticated writes or checkout on an unread or stale basket. */
export const personalCartStatus = personalCartRead;
export const personalCartSelectionPending = computed(() => !v2 && customer.connected.value && !customer.profileReady.value);
function persistPersonalCartChecks() {
  if (!v2 && verifiedCart && customer.connected.value && customer.checkoutOwner.value && customer.matchesStoredSession()) {
    saveUncheckedCartLines(customer.checkoutOwner.value, commerce.cart, sessionStorage);
  }
}
export function retryPersonalCart() {
  if (!customer.connected.value || customer.busy.value || personalCartStatus.value === 'loading') return;
  void reloadRemoteCart().catch(() => {});
}
export function refreshGuestCart() {
  if (!usesLiveGuestStock()) return false;
  const saved = readGuestCart(localStorage);
  const changed = saved.length !== commerce.cart.length || saved.some((row, index) => {
    const previous = commerce.cart[index];
    return row.id !== previous.id || row.qty !== previous.qty || row.checked !== (previous.checked !== false);
  });
  commerce.cart = saved;
  return changed;
}
export function useGuestCartRefresh() {
  if (v2 || !customer.remote) return;
  const onStorage = (event: StorageEvent) => {
    if (event.storageArea === localStorage && (event.key === GUEST_CART_KEY || event.key === null)) refreshGuestCart();
  };
  refreshGuestCart();
  onMounted(() => {
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', refreshGuestCart);
  });
  onUnmounted(() => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('focus', refreshGuestCart);
  });
}
// One coalesced read queue for all V1 pages, including the header cart count.
// A signal during a mutation or an earlier snapshot is not lost.
let queuedCartSession:number|undefined;
let cartRefreshTimer:ReturnType<typeof setTimeout>|undefined;
let backgroundCartRead = false;
function drainCartRefresh() {
  if(queuedCartSession===undefined||cartRefreshTimer||backgroundCartRead||customer.busy.value||personalCartStatus.value==='loading')return;
  if(!customer.connected.value||queuedCartSession!==personalCartSession()){queuedCartSession=undefined;return;}
  cartRefreshTimer=setTimeout(()=>{
    cartRefreshTimer=undefined;
    if(customer.busy.value||personalCartStatus.value==='loading')return;
    if(!customer.connected.value||queuedCartSession!==personalCartSession()){queuedCartSession=undefined;return;}
    queuedCartSession=undefined;
    backgroundCartRead=true;
    void reloadRemoteCart(true).catch(()=>{}).finally(()=>{backgroundCartRead=false;drainCartRefresh();});
  },80);
}
export function queueCartRefresh() {
  if(!customer.connected.value)return;
  queuedCartSession=personalCartSession();
  drainCartRefresh();
}
function drainWishlistRefresh() {
  if(pendingWishlistSession===undefined||wishlistRefreshTimer||wishlistReadCount||customer.busy.value||wishlistPending.value!==null)return;
  if(!customer.connected.value||pendingWishlistSession!==customer.sessionRevision()){pendingWishlistSession=undefined;return;}
  wishlistRefreshTimer=setTimeout(()=>{
    wishlistRefreshTimer=undefined;
    if(wishlistReadCount||customer.busy.value||wishlistPending.value!==null)return;
    if(!customer.connected.value||pendingWishlistSession!==customer.sessionRevision()){pendingWishlistSession=undefined;return;}
    pendingWishlistSession=undefined;
    void reloadRemoteWishlist().catch(()=>{});
  },80);
}
function queueWishlistRefresh(){
  if(!customer.connected.value)return;
  pendingWishlistSession=customer.sessionRevision();
  drainWishlistRefresh();
}
if(!v2&&typeof window!=='undefined'){
  customer.subscribeCustomerCommerce(kind=>{
    if(kind==='customer-cart'||(kind==='customer-resync'&&(verifiedCart||personalCartStatus.value!=='loading')))queueCartRefresh();
    if(kind==='customer-wishlist'||kind==='customer-resync')queueWishlistRefresh();
  });
  watch([personalCartStatus,customer.busy],drainCartRefresh);
  watch([customer.busy,wishlistPending],drainWishlistRefresh);
  const resumeWishlist=()=>{if(document.visibilityState==='visible'&&customer.connected.value)queueWishlistRefresh();};
  window.addEventListener('focus',resumeWishlist);
  window.addEventListener('online',resumeWishlist);
  document.addEventListener('visibilitychange',resumeWishlist);
}
/** V1 rereads the authoritative basket when entering or resuming either purchase page. */
export function usePersonalCartRefresh() {
  if(v2)return;
  const refresh=()=>{if(document.visibilityState==='visible')queueCartRefresh();};
  // Initial bootstrap already owns its first read; don't silently retry a failed
  // first load simply because the purchase page mounted.
  if(personalCartStatus.value!=='loading'&&!customer.busy.value&&customer.connected.value)queueCartRefresh();
  onMounted(()=>{
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('focus',refresh);
    window.addEventListener('online',refresh);
  });
  onUnmounted(()=>{
    document.removeEventListener('visibilitychange',refresh);
    window.removeEventListener('focus',refresh);
    window.removeEventListener('online',refresh);
  });
}
function resetCartRead() {
  clearTimeout(cartRefreshTimer);cartRefreshTimer=undefined;queuedCartSession=undefined;
  cartReadSequence++;
  cartSessionRevision++;
  verifiedCart = false;
  cartReadPhase.value = 'loading';
}
let navigationHandler: ((view:string,tab?:string,productId?:string)=>void)|undefined;
function persist(){
  if(!customer.connected.value&&!writeGuestCart(localStorage,commerce.cart)&&!v2)throw Error('Chưa lưu được giỏ khách.');
}
function showToast(message:string,tone:FeedbackTone='info',action:FeedbackAction|null=null){
  notify(message,tone,action);
}
function switchView(view:string,tab='overview'){
  checkoutState.view=view;
  if(view==='account')auth.tab=tab;
  navigationHandler?.(view,tab);
}
function openCatalogCategory(id:string){
  // "Ưu đãi" is a page of its own, the same destination as the menu item.
  if(id==='sale'){void router.push({name:'deals'});return;}
  resetCatalog();
  catalog.category=id;
  void router.push({name:'catalog',query:id==='all'?{}:{category:id}});
}
function openCollection(_title:string, mode:string){
  if(!v2 && (mode==='sale'||mode==='combo')){
    void router.push({name:mode==='sale'?'deals':'combos'});
    return;
  }
  if(mode==='combo')return openCatalogCategory('combo');
  resetCatalog();catalog.quick=['new','featured','sale','best'].includes(mode)?mode:'all';
  void router.push({name:'catalog',query:catalog.quick==='all'?{}:{quick:catalog.quick}});
}
function openDetail(id:string,unitId?:string){if(!id)return;checkoutState.productId=id;checkoutState.view='pdp';if(router.currentRoute.value.name!=='pdp'||router.currentRoute.value.query.id!==id||(unitId&&router.currentRoute.value.query.homeUnit!==unitId))void router.push({name:'pdp',query:{id,...(unitId?{homeUnit:unitId}:{})}});}
function product(id:string){return products.find(p=>p.id===id);}
type ReviewedBrowse = {reviewedBrowse:true;signature?:string;saleTerms?:string;validContext?:()=>boolean};
async function remoteMutation(id:string,qty:number,absolute=false,unitId='',review?:ReviewedBrowse){
  if(review?.validContext&&!review.validContext())return false;
  if(!customer.connected.value){switchView('login');return false;}
  if(customer.busy.value)return false;
  if(personalCartStatus.value !== 'ready'){
    showToast('Hãy tải lại giỏ hàng trước khi thay đổi sản phẩm.','info','cart');
    return false;
  }
  customer.busy.value=true;
  try {
    const lineKey = unitId ? `${id}:${unitId}` : id;
    const old=commerce.cart.find(i=>i.id===lineKey || (i.productId===id && (i.unitId||'')===unitId))?.qty||0;
    const p=product(id);
    const unit=p?.units?.find(u=>u.id===unitId);
    const mult=unit?.multiplier||1;
    const stock=p?stockLimit(p,mult):99;
    const desired=absolute?qty:old+qty;
    if(desired>stock&&desired>old){showToast('Đã đạt số lượng tồn kho','error');return false;}
    const requestedQuantity = Math.max(0,Math.min(99,desired));
    const session = personalCartSession();
    const defaultId=p?.units?.find(u=>u.isDefault)?.id??p?.units?.find(u=>u.multiplier===1)?.id;
    const canonicalId=!v2&&requestedQuantity>0&&defaultId&&(!unitId||unitId===defaultId)?defaultId:unitId;
    const expectedReadback=requestedQuantity+(!v2&&requestedQuantity>0&&defaultId&&(!unitId||unitId===defaultId)
      ? commerce.cart.filter(i=>(i.productId||i.id)===id&&(i.unitId||'')!==unitId&&(!(i.unitId||'')||i.unitId===defaultId)).reduce((n,i)=>n+i.qty,0):0);
    const reviewedIncrease=!!review&&requestedQuantity>old;
    const matchesReviewedCart=()=> {
      const actual=commerce.cart.find(i=>i.id===(canonicalId?`${id}:${canonicalId}`:id));
      return (actual?.qty??0)===expectedReadback&&(!reviewedIncrease||
        ((!review?.signature||actual?.observedComboSignature===review.signature)&&
         (!review?.saleTerms||actual?.observedSaleTerms===review.saleTerms)));
    };
    async function reviewChanged(){
      if(reviewedIncrease&&(review?.signature||review?.saleTerms))await Promise.all([refreshProducts(),...(review.signature?[loadCombos(true)]:[])]);
      showToast('Chưa xác nhận được điều khoản hoặc số lượng vừa chọn. Kiểm tra giỏ trước khi tiếp tục.','info','cart');
      return false;
    }
    try {
      await customer.request('/commerce/cart/'+encodeURIComponent(id),'PUT',{quantity:requestedQuantity,unitId,...(!v2?{expectedQuantity:old}:{}) ,...(review&&!v2?{reviewedBrowse:true,...(reviewedIncrease&&review.signature?{expectedOfferSignature:review.signature}:{}),...(reviewedIncrease&&review.saleTerms?{expectedSaleTerms:review.saleTerms}:{})}:{})});
    } catch (error) {
      if (v2) throw error;
      // A timeout may arrive after the absolute PUT committed. Do not use the
      // old local quantity for another write, or tell the user it was rejected.
      if (session !== personalCartSession() || !customer.connected.value) return false;
      const status = (error as {status?:number})?.status;
      const uncertain = !status || status === 408 || status >= 500;
      if (!uncertain && status !== 409 && status !== 404) throw error;
      try {
        await reloadRemoteCart();
      } catch {
        if (session === personalCartSession() && customer.connected.value)
          showToast('Chưa xác nhận được giỏ hàng. Tải lại giỏ trước khi tiếp tục.','info','cart');
        return false;
      }
      if (session !== personalCartSession() || !customer.connected.value) return false;
      const actual = commerce.cart.find(i=>i.id===(canonicalId?`${id}:${canonicalId}`:id))?.qty ?? 0;
      if (uncertain) {
        if (actual === expectedReadback) {
          if(reviewedIncrease&&!matchesReviewedCart())return await reviewChanged();
          showToast('Đã đối chiếu số lượng với máy chủ.','info');
          return true;
        }
        // The previous mutation could still be in flight. Require an explicit
        // fresh read before any new write rather than replaying it.
        cartReadPhase.value = commerce.cart.length ? 'stale' : 'error';
        showToast('Chưa xác nhận được thay đổi. Tải lại giỏ để kiểm tra.','info','cart');
        return false;
      }
      if(reviewedIncrease&&(review?.signature||review?.saleTerms))await Promise.all([refreshProducts(),...(review.signature?[loadCombos(true)]:[])]);
      showToast(cartErrorMessage(error),'error');
      return false;
    }
    try {
      await reloadRemoteCart();
    } catch (error) {
      if (!customer.connected.value) {
        showToast('Phiên đăng nhập đã hết. Đăng nhập lại để xem giỏ của bạn.','info');
      } else if (router.currentRoute.value.name !== 'cart') {
        showToast('Đã gửi thay đổi. Tải lại giỏ để kiểm tra số lượng mới.','info','cart');
      }
      return false;
    }
    if(review&&(session!==personalCartSession()||!customer.connected.value))return false;
    if(reviewedIncrease&&!matchesReviewedCart())return await reviewChanged();
    return true;
  }catch(e){showToast(cartErrorMessage(e),'error');return false;}finally{customer.busy.value=false;}
}
function legacyGuestBlocked(){
  if(!v2||customer.connected.value||(!readGuestClaim(localStorage)&&!readSharedGuestCheckout(localStorage)))return false;
  showToast('Giỏ khách đang chờ đối soát ở V1. Kiểm tra lại trước khi thay đổi.','info','cart');return true;
}
async function guestEdit<T>(work:()=>T,failed:Awaited<T>):Promise<Awaited<T>>{
  try{return await withGuestBasketLock(()=>{
    if(customer.connected.value||localStorage.getItem(CUSTOMER_ACCESS_TOKEN_KEY))throw Error('Phiên đã thay đổi. Tải lại trang.');
    if(readGuestClaim(localStorage)||readSharedGuestCheckout(localStorage))throw Error('Giỏ khách đang chờ xác nhận. Kiểm tra lại trước khi thay đổi.');
    refreshGuestCart();return work();
  });}catch(e){refreshGuestCart();showToast(e instanceof Error?e.message:'Chưa đồng bộ được giỏ khách.','info','cart');return failed;}
}
async function addToCart(id:string,qty=1,unitId='',review?:ReviewedBrowse){
  if(legacyGuestBlocked())return false;
  if(usesLiveGuestStock())return guestEdit(()=>addToCartInner(id,qty,unitId,review),false);
  return addToCartInner(id,qty,unitId,review);
}
async function addToCartInner(id:string,qty=1,unitId='',review?:ReviewedBrowse){
  if(review?.validContext&&!review.validContext()){showToast('Thông tin món vừa thay đổi. Kiểm tra lại trước khi thêm.','info');return false;}
  const p=product(id);
  if(!p){showToast('Chưa tìm thấy sản phẩm. Vui lòng thử lại.','error');return false;}
  const unit=unitId ? p.units?.find(u=>u.id===unitId) : (p.units?.find(u=>u.isDefault) || p.units?.[0]);
  if(!v2 && unitId && !unit){showToast('Quy cách đã thay đổi. Vui lòng kiểm tra giỏ.','error');return false;}
  const effectiveUnitId = unit?.id || unitId || '';
  const mult = unit?.multiplier || 1;
  const unitPrice = unit?.price ?? p.price;
  const unitName = unit?.name;
  const baseStock = p.inventory?.availableQuantity ?? p.inventory?.quantity ?? 0;
  if(baseStock < mult){showToast('Sản phẩm đã hết hàng','error');return false;}
  qty=Math.max(1,Math.floor(qty)||1);
  const lineKey = effectiveUnitId ? `${id}:${effectiveUnitId}` : id;
  const currentItem = commerce.cart.find(i=>i.id===lineKey || (i.productId===id && (i.unitId||'')===effectiveUnitId));
  const current = currentItem?.qty ?? 0;

  const otherLinesBase = commerce.cart.reduce((sum, item) => {
    const prodId = item.productId || item.id.split(':')[0];
    if (prodId === id && (item.unitId||'') !== effectiveUnitId) {
      const currentMultiplier = item.unitId ? p.units?.find(u => u.id === item.unitId)?.multiplier : undefined;
      const m = (usesLiveGuestStock() && currentMultiplier) || item.unitMultiplier || currentMultiplier || 1;
      return sum + item.qty * m;
    }
    return sum;
  }, 0);
  const remainingBase = Math.max(0, baseStock - otherLinesBase);
  const maxCanAdd = Math.floor(remainingBase / mult);

  const canAdd = !v2 ? (review?personalBrowsePurchasePlan(p,commerce.cart,products,qty,unit):purchasePlan(p,commerce.cart,qty,unit)).addQuantity >= qty : qty <= Math.max(0,maxCanAdd-current);
  if(!canAdd){
    showToast('Không đủ số lượng để thêm vào giỏ. Vui lòng kiểm tra tồn kho.','error');
    return false;
  }
  if(customer.remote&&customer.connected.value){if(!await remoteMutation(id,qty,false,effectiveUnitId,review))return false;}
  else {
    const stock = Math.min(99, Math.floor(baseStock / mult));
    if(currentItem){
      currentItem.stock = stock;
      if(currentItem.qty >= stock){showToast('Đã đạt số lượng tối đa','error');return false;}
      currentItem.qty = Math.min(stock, currentItem.qty + qty);
      currentItem.checked = true;
      if(review){currentItem.unitName=unitName;currentItem.unitMultiplier=mult;currentItem.unitPrice=unitPrice;}
    } else {
      commerce.cart.push({
        id: lineKey,
        productId: id,
        unitId: effectiveUnitId,
        unitName,
        unitMultiplier: mult,
        unitPrice,
        qty: Math.min(stock, qty),
        stock,
        checked: true
      });
    }
    persist();
  }
  const unitSuffix = unitName ? ` (${unitName})` : '';
  showToast('Đã thêm '+(qty>1?qty+' × ':'')+p.name+unitSuffix+' vào giỏ','success','cart');return true;
}
async function changeCart(lineKey:string,delta:number,review?:ReviewedBrowse){
  if(legacyGuestBlocked())return;
  if(usesLiveGuestStock())return guestEdit(()=>changeCartInner(lineKey,delta,review),undefined);
  return changeCartInner(lineKey,delta,review);
}
async function changeCartInner(lineKey:string,delta:number,review?:ReviewedBrowse){
  if(review?.validContext&&!review.validContext()){showToast('Thông tin món vừa thay đổi. Kiểm tra lại trước khi thêm.','info');return;}
  if(refreshGuestCart()){
    showToast('Giỏ hàng đã thay đổi. Kiểm tra lại số lượng trước khi cập nhật.');
    return;
  }
  const item=commerce.cart.find(i=>i.id===lineKey);
  if(!item)return;
  const liveGuestProduct = usesLiveGuestStock() ? products.find(p => belongsToProduct(item,p)) : undefined;
  const prodId = liveGuestProduct?.id || item.productId || item.id.split(':')[0];
  const unitId = liveGuestProduct ? canonicalCartUnit(item,liveGuestProduct) : item.unitId || '';
  if(customer.remote&&customer.connected.value){await remoteMutation(prodId,delta,false,unitId,review);return;}
  const p=product(prodId);
  const useLiveStock=usesLiveGuestStock() && p?.inventory!==undefined;
  const mult=(useLiveStock && p?.units?.find(u=>u.id===unitId)?.multiplier)||item.unitMultiplier||1;
  const baseStock=p?(p.inventory?.availableQuantity??p.inventory?.quantity??item.stock*mult):item.stock*mult;
  const maxStock=useLiveStock ? stockLimit(p!,mult) : Math.floor(baseStock/mult);
  const next=item.qty+delta;
  // Decreasing a stale basket is an explicit edit, not stock reconciliation.
  // Only increases must fit current stock; keep the remaining intent for review.
  const currentUnit = p?.units?.find(u=>u.id===unitId);
  const stockBlocked = usesLiveGuestStock()
    ? !p || (!!unitId && !currentUnit) || (review?personalBrowsePurchasePlan(p,commerce.cart,products,delta,currentUnit):purchasePlan(p,commerce.cart,delta,currentUnit)).addQuantity < delta
    : next>Math.min(99,item.stock,maxStock);
  if(delta>0&&stockBlocked){
    showToast('Đã đạt số lượng tồn kho','error');return;
  }
  item.qty=Math.max(0,next);
  if(delta>0&&review&&p){item.unitName=currentUnit?.name??p.unit;item.unitMultiplier=mult;item.unitPrice=currentUnit?.price??p.price;}
  // Keep a partially reduced quantity through reload even if stock dropped further.
  if(useLiveStock) item.stock=Math.max(maxStock,item.qty,1);
  if(item.qty<=0)commerce.cart=commerce.cart.filter(i=>i.id!==lineKey);
  persist();
}
async function removeCartItem(lineKey:string){
  if(legacyGuestBlocked())return;
  if(usesLiveGuestStock())return guestEdit(()=>removeCartItemInner(lineKey),undefined);
  return removeCartItemInner(lineKey);
}
async function removeCartItemInner(lineKey:string){
  const item=commerce.cart.find(i=>i.id===lineKey);
  const prodId = item?.productId || lineKey.split(':')[0];
  const unitId = item?.unitId || '';
  if(customer.remote&&customer.connected.value){await remoteMutation(prodId,0,true,unitId);return;}
  commerce.cart=commerce.cart.filter(i=>i.id!==lineKey);
  persist();
}
async function removeSelectedCartItems(){for(const i of [...commerce.cart].filter(i=>i.checked))await removeCartItem(i.id);}
async function toggleWish(id:string){
  if(wishlistPending.value!==null)return false;
  if(customer.remote&&!customer.connected.value){void router.push({name:'login',query:{redirect:router.currentRoute.value.fullPath,intent:'wishlist'}});return false;}
  if(customer.remote&&customer.busy.value)return false;
  wishlistPending.value=id;
  const wasSaved=commerce.wishlist.includes(id);
  const session=customer.sessionRevision();
  const current=()=>customer.connected.value&&session===customer.sessionRevision()&&customer.matchesStoredSession();
  try{
    if(customer.remote){
      if(!current()){
        showToast('Phiên đăng nhập đã thay đổi. Vui lòng tải lại trang.','info');return false;
      }
      customer.busy.value=true;
      const write=(method:'DELETE'|'PUT')=>customer.request('/commerce/wishlist/'+encodeURIComponent(id),method);
      if(legacyWishlist){
        await write(wasSaved?'DELETE':'PUT');
        await reloadRemoteWishlist();
        if(!current())return false;
        if(commerce.wishlist.includes(id)===wasSaved){
          showToast('Chưa cập nhật được danh sách yêu thích. Vui lòng thử lại.','error');return false;
        }
      }else{
        ++wishlistReadSequence;
        const result=await changeWishlist({id,expected:wasSaved,verifyOnly:!v2&&wishlistReadPhase.value!=='ready',current,read:readWishlist,write});
        if(!current())return false;
        ++wishlistReadSequence;
        if(result.rows){if(!v2)applyWishlistSnapshot(result.rows);else commerce.wishlist=result.rows.map(row=>row.productId);}
        else if(result.outcome==='confirmed'){
          if(!v2)markWishlistUnconfirmed();
          if(!result.saved)commerce.wishlist=commerce.wishlist.filter(value=>value!==id);
          else if(!commerce.wishlist.includes(id))commerce.wishlist.push(id);
        }
        if(result.outcome==='refreshed'){
          showToast('Đã đối chiếu danh sách yêu thích. Kiểm tra rồi thao tác lại.','info');return false;
        }
        if(result.outcome==='unknown'){
          if(!v2&&!result.rows)markWishlistUnconfirmed();
          showToast('Chưa xác nhận được thay đổi yêu thích. Vui lòng thử lại.','info','wishlist');return false;
        }
      }
    }else{
      if(wasSaved)commerce.wishlist.splice(commerce.wishlist.indexOf(id),1);
      else commerce.wishlist.push(id);
      persist();
    }
    const name=product(id)?.name??'Sản phẩm';
    showToast(wasSaved?'Đã bỏ '+name+' khỏi yêu thích':'Đã lưu '+name+' vào yêu thích','success',wasSaved?null:'wishlist');
    return true;
  }catch(e){
    if(legacyWishlist&&current())showToast(String(e),'error');
    else if(current()){if(!v2)markWishlistUnconfirmed();showToast('Chưa cập nhật được danh sách yêu thích. Vui lòng thử lại.','error','wishlist');}
    return false;
  }finally{wishlistPending.value=null;if(customer.remote)customer.busy.value=false;}
}
function toggleDrawer(open:boolean){setDrawerOpen(open);}
function scrollToSection(id:string){
  const behavior=window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';
  if(id==='top'){window.scrollTo({top:0,behavior});return;}
  const section=document.getElementById(id);
  const service=section?.querySelector<HTMLDetailsElement>('details.footer-service');
  if(service){service.open=true;service.querySelector('summary')?.focus({preventScroll:true});}
  section?.scrollIntoView({behavior,block:'start'});
}
async function openStorefrontSection(id='top'){if(router.currentRoute.value.name!=='storefront')await router.push({name:'storefront'});requestAnimationFrame(()=>scrollToSection(id));}
async function editChecks(work:()=>void){
  if(legacyGuestBlocked())return false;
  if(usesLiveGuestStock())return guestEdit(()=>{work();persist();return true;},false);
  if (personalCartSelectionPending.value) {
    showToast('Chưa xác nhận được tài khoản. Vui lòng thử lại.', 'info', 'cart');
    return false;
  }
  work();persist();persistPersonalCartChecks();return true;
}
function selectOnlyCartItem(id:string){return editChecks(()=>{commerce.cart.forEach(i=>i.checked=i.id===id||i.productId===id);});}
function toggleCartItemCheck(id:string){return editChecks(()=>{const item=commerce.cart.find(i=>i.id===id);if(item)item.checked=!item.checked;});}
function toggleAllCartChecks(ids?:readonly string[], checked?:boolean){
  return editChecks(()=>{
    const scope=ids?new Set(ids):undefined;
    const rows=commerce.cart.filter(item=>!scope||scope.has(item.id));
    const next=checked??!rows.every(item=>item.checked!==false);
    rows.forEach(item=>item.checked=next);
  });
}
function totals(){return calculateCartTotals(commerce.cart,products,checkoutState.coupon,usesLiveGuestStock());}
function proceedToCheckout(){
  if(legacyGuestBlocked())return;
  if(personalCartStatus.value!=='ready'||personalCartSelectionPending.value)return;
  if(refreshGuestCart()){
    showToast('Giỏ hàng đã thay đổi. Kiểm tra lại các món trước khi thanh toán.');
    return;
  }
  if(!totals().selectedItems.length){showToast('Vui lòng chọn sản phẩm để thanh toán');return;}
  if(typeof __STOREFRONT_DESIGN__!=='undefined'&&__STOREFRONT_DESIGN__==='v2'&&customer.remote&&!customer.connected.value){void router.push({name:'login',query:{redirect:'/checkout'}});return;}
  switchView('checkout');
}
function applyCouponCode(_code:string){showToast('Nhập voucher tại trang thanh toán');}
function closeModal(_id?:string){modalState.active=null;modalState.mode=null;}


export const actions={
  switchView,openCatalogCategory,openCollection,openDetail,addToCart,changeCart,removeCartItem,removeSelectedCartItems,toggleWish,selectOnlyCartItem,toggleCartItemCheck,toggleAllCartChecks,proceedToCheckout,applyCouponCode,showToast,scrollToSection,openStorefrontSection,toggleDrawer,
  openCart:()=>switchView('cart'),openWishlist:()=>switchView('account','wishlist'),toggleAccountView:()=>switchView('account'),
  handleSearch(value:string){homeState.query=value;void router.push({name:'catalog',query:value.trim()?{q:value.trim()}:{}});},
  clearSearch(){homeState.query='';void router.push({name:'catalog'});},
  toggleMobileSearch(){document.getElementById('desktop-search')?.focus();},
  handleMobileNav(key:string){switchView(({home:'storefront',products:'catalog',orders:'orders',account:'account',cart:'cart',deals:'deals',wishlist:'account'} as Record<string,string>)[key]||'storefront',key==='wishlist'?'wishlist':'overview');},
  getStoreHoursStatus(){const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date()).replace(':',''));return {isOpen:hour>=830&&hour<1730,checkoutBadge:'Giờ phục vụ: 8:30 – 17:30'};},
  formatMoney,
  openCouponModal(){switchView('account','vouchers');},
  closeModal,backdropClose(event:MouseEvent,modalId:string){if((event.target as HTMLElement)?.id===modalId)closeModal();},
  saveAndApplyVoucher(code:string){applyCouponCode(code);},
  async copyGroupOrderInvite(){try{await navigator.clipboard.writeText(window.location.origin+'/products');showToast('Đã sao chép liên kết cửa hàng','success');}catch{showToast('Không thể sao chép liên kết','error');}},
  saveProfileModal(name?:string,phone?:string,email?:string,dob?:string){Object.assign(auth.profile,{name:name||auth.profile.name,phone:phone||auth.profile.phone,email:email||auth.profile.email,dob:dob||auth.profile.dob});closeModal();},
  async saveNewAddress(label:string,detail:string){const recipient=(label||auth.profile.name||'Người nhận').trim();const address=detail.trim();if(!address)return;if(customer.remote&&customer.connected.value){try{const created=await customer.request<{id:string;recipient:string;phone:string;address:string}>('/commerce/addresses','POST',{recipient,phone:auth.profile.phone||'',address});auth.addresses.push({id:created.id,label:created.recipient,recipient:created.recipient,phone:created.phone,detail:created.address,isDefault:false,type:'home'});showToast('Đã lưu địa chỉ','success');}catch{showToast('Không thể lưu địa chỉ','error');}}else{auth.addresses.push({id:'addr-'+Date.now(),label:recipient,recipient,phone:auth.profile.phone||'',detail:address,isDefault:false,type:'home'});showToast('Đã lưu địa chỉ','success');}closeModal();},
};
export function initializeStorefront(){
  if(!customer.connected.value)commerce.cart=readGuestCart(localStorage);
  void loadProducts();
  if(customer.remote){
    void customer.restoreSession().then((restored)=>{
      if(restored && customer.connected.value){
        void Promise.allSettled([reloadRemoteCart(), reloadRemoteWishlist()]);
      }
    });
  }
}
watch(customer.checkoutOwner,(owner,previous)=>{
  if(previous&&previous!==owner)clearGroupVoucherSelection(previous);
  restoreVoucherSelection(owner);
  // A temporary profile failure can resolve after the verified basket read.
  // Do not replace its stored selection with the provisional defaults.
  if(!v2&&owner&&!previous&&customer.connected.value&&verifiedCart&&customer.matchesStoredSession()){
    const unchecked=readUncheckedCartLines(owner,sessionStorage);
    for(const row of commerce.cart)row.checked=restoreCartLineCheck(row,unchecked);
    persistPersonalCartChecks();
  }
},{immediate:true,flush:'sync'});
watch(customer.connected,(connected,previous)=>{
  resetCartRead();
  ++wishlistReadSequence;
  clearTimeout(wishlistRefreshTimer);wishlistRefreshTimer=undefined;pendingWishlistSession=undefined;wishlistVerified=false;wishlistReadPhase.value='loading';
  if(!connected&&previous){commerce.cart=readGuestCart(localStorage);commerce.wishlist=[];checkoutState.coupon=null;clearCheckoutDraft();clearGroupVoucherSelection();}
  else if(connected&&!previous){
    commerce.cart=[];
    checkoutDraft.delivery=null;
  }
},{flush:'sync'});
export function installHandlers(){}
export function setNavigation(handler:typeof navigationHandler){navigationHandler=handler;}
export function clearRemoteCart(){commerce.cart=readGuestCart(localStorage);commerce.wishlist=[];++wishlistReadSequence;checkoutState.coupon=null;clearCheckoutDraft();}
export function checkoutDefaults(){return {name:auth.profile.name||'',phone:auth.profile.phone||'',street:'',city:'Thành phố Hà Nội',ward:'',save:false};}
/** Catalog-owned fields a cart line must not overwrite on the shared product list. */
function catalogCardFields(p:Product){
  const {price,oldPrice,imagePath,unit,badge,isNew,isFeatured,homeShelf,bestSellerRank,salesRank,createdAt}=p;
  return {price,oldPrice,imagePath,unit,badge,isNew,isFeatured,homeShelf,bestSellerRank,salesRank,createdAt};
}
export async function reloadRemoteCart(background = false){
  const sequence = ++cartReadSequence;
  const catalogObservation=beginCatalogObservation();
  // A verified basket remains usable during quiet realtime reconciliation.
  // Writes still send expectedQuantity and the mutation's own read supersedes this one.
  const quiet = !v2 && background && verifiedCart && cartReadPhase.value === 'ready';
  if (!quiet) cartReadPhase.value = 'loading';
  try {
    const rows = await customer.request<customer.ServerCart>(
      '/commerce/cart', 'GET', undefined, AbortSignal.timeout(12_000),
    );
    if(!v2 && !validServerCartSnapshot(rows))throw Error('Invalid cart snapshot');
    // Server cart lines include their product snapshot; a slow public catalog must not block cart readiness.
    if (!products.length && (v2 || rows.some(row=>!row.product))) await loadProducts();
    if (sequence !== cartReadSequence || !customer.connected.value || (quiet && customer.busy.value)) throw Error('Cart read superseded');
    const restoredChecks = !v2 && !verifiedCart && customer.checkoutOwner.value
      ? readUncheckedCartLines(customer.checkoutOwner.value, sessionStorage) : null;
    const nextCart=rows.map(i=>{
      const cached=product(i.productId);
      const fresh=i.product;
      const index=products.findIndex(p=>p.id===i.productId);
      // A cart line carries its own unit's price/image and no shelf facts: refresh stock and unit data, never the catalog card.
      if(v2&&fresh?.active===true&&index>=0)products.splice(index,1,{...fresh,...catalogCardFields(products[index]),units:fresh.units??cached?.units,variants:fresh.variants??cached?.variants,inventory:fresh.inventory??cached?.inventory});
      else if(v2&&fresh?.active===false&&index>=0)products.splice(index,1);
      const current=fresh?{...fresh,units:fresh.units??cached?.units,variants:fresh.variants??cached?.variants,inventory:fresh.inventory??cached?.inventory}:cached;
      const unitId = i.unitId || '';
      const lineKey = unitId ? `${i.productId}:${unitId}` : i.productId;
      const mult = i.unitMultiplier || 1;
      const availableStock = i.availableUnitStock ?? (fresh?.active===false||!current?0:Math.floor(stockLimit(current)/mult));
      return {
        id: lineKey,
        productId: i.productId,
        unitId,
        unitName: i.unitName,
        unitMultiplier: mult,
        unitPrice: i.unitPrice ?? current?.price,
        qty: i.quantity,
        checked: restoredChecks
          ? restoreCartLineCheck({id:lineKey,productId:i.productId,unitId},restoredChecks)
          : commerce.cart.find(x=>x.id===lineKey)?.checked??true,
        stock: availableStock,
        product: current,
        ...(!v2&&fresh?{observedSaleTerms:fresh.category==='combo'?undefined:observedPersonalSaleTerms(fresh,i),observedComboSignature:fresh.active!==false?fresh.comboPurchase?.signature:undefined}:{})
      };
    });
    // The complete response was validated and transformed before mutation.
    if(!v2)for(const row of rows)if(row.product){
      const invalidSelected=__STOREFRONT_DESIGN__==='v1' && row.product.active && !!row.unitId &&
        row.product.units!==undefined && !row.product.units.some(unit=>unit.id===row.unitId);
      observeCartProduct(catalogObservation,invalidSelected?{...row.product,inventory:undefined}:row.product);
    }
    commerce.cart=nextCart;
    verifiedCart = true;
    persistPersonalCartChecks();
    cartReadPhase.value = 'ready';
  } catch (error) {
    if (sequence === cartReadSequence && customer.connected.value && !(quiet && customer.busy.value)) {
      cartReadPhase.value = verifiedCart && commerce.cart.length ? 'stale' : 'error';
    }
    throw error;
  }
}
// A pending guest checkout owns its original lines until the user resolves it.
// The same authenticated account must own every read/write/consumption in a transfer.
export async function claimGuestCart(reviewExistingCart=false,explicitHandoff=false):Promise<boolean>{
  if(v2||readGuestTransfer(sessionStorage)){
    if(readSharedGuestCheckout(localStorage)||readGuestClaim(localStorage)){
      showToast('Giỏ khách đang chờ đối soát ở V1. Kiểm tra lại trước khi chuyển.','info','cart');return false;
    }
    return claimGuestCartLegacy(reviewExistingCart,explicitHandoff);
  }
  const session=customer.sessionRevision();
  const current=()=>customer.connected.value&&customer.sessionRevision()===session&&customer.matchesStoredSession();
  await reloadRemoteCart();
  if(!current())return false;
  if(readGuestAttempt(sessionStorage)||readSharedGuestCheckout(localStorage)||(!explicitHandoff&&readGuestHandoff(sessionStorage)))return false;
  if(!readGuestCart(localStorage).length&&!readGuestClaim(localStorage))return true;
  if(!customer.checkoutOwner.value)await customer.refreshProfile();
  const owner=customer.checkoutOwner.value;
  const owns=()=>current()&&owner&&customer.checkoutOwner.value===owner;
  if(!owns())throw Error('Chưa xác nhận được tài khoản để chuyển giỏ khách.');
  const hadCart=commerce.cart.length>0;
  const initial=readGuestCart(localStorage);
  // Snapshot the guest line IDs for this round; a partial transfer remains for later review.
  let adjusted=false;
  const attempted=new Set<string>();
  const unchecked=new Set<string>();
  try{
    while(true){
      const op=await withGuestBasketLock(()=>{
        if(!owns()||readGuestAttempt(sessionStorage)||readSharedGuestCheckout(localStorage))throw Error('Giỏ khách đang chờ xác nhận.');
        const pending=readGuestClaim(localStorage);
        if(pending){
          if(pending.owner!==owner)throw Error('Lần chuyển giỏ trước thuộc tài khoản khác. Đăng nhập lại đúng tài khoản để đối soát.');
          return pending;
        }
        const guestRows=readGuestCart(localStorage),row=guestRows.find(i=>!attempted.has(i.id));
        if(!row)return null;
        const prodId=row.productId||row.id.split(':')[0];
        const p=product(prodId);
        const defaultUnit=p?.units?.find(u=>u.isDefault)??p?.units?.find(u=>u.multiplier===1);
        const request={requestId:guestRequestId(),productId:prodId,unitId:row.unitId||'',quantity:row.qty,unitMultiplier:row.unitMultiplier};
        const lineId=row.unitId||defaultUnit?.id||'';
        const existing=commerce.cart.some(i=>(i.productId||i.id)===prodId&&((i.unitId||'')===lineId||(!i.unitId&&lineId===defaultUnit?.id)));
        const next:GuestClaim={owner,id:row.id,request,restoreUnchecked:!existing&&row.checked===false,before:guestCartFingerprint(guestRows)};
        saveGuestClaim(localStorage,next);return next;
      });
      if(!op)break;
      let added:number;
      try{
        const send=async()=>{
          const reply=await customer.request<{added:number;replayed:boolean}>('/commerce/cart/claim','POST',op.request);
          if(!Number.isInteger(reply?.added)||reply.added<0||reply.added>op.request.quantity||typeof reply.replayed!=='boolean')throw Error('Chưa nhận được xác nhận chuyển giỏ.');
          return reply.added;
        };
        try{added=await send();}
        catch(e){
          const status=(e as {status?:number})?.status;
          if(!owns()||!navigator.onLine||(status&&status!==408&&status<500))throw e;
          added=await send(); // exact same persisted key, one bounded recovery attempt
        }
      }catch(e){
        if(!owns())throw e;
        // Every accepted count, including zero on unavailable stock/unit, is
        // a durable result. Only that result may release the browser marker.
        throw Error('Chưa xác nhận được lần chuyển giỏ trước. Hãy thử lại cùng yêu cầu.');
      }
      if(!owns())throw Error('Phiên đăng nhập đã thay đổi.');
      await withGuestBasketLock(()=>{
        if(!owns())throw Error('Phiên đăng nhập đã thay đổi.');
        const saved=readGuestClaim(localStorage);
        if(saved?.request.requestId!==op.request.requestId)return; // already consumed by another tab
        const rows=readGuestCart(localStorage),before=guestCartFingerprint(rows);
        if(saved.after!==undefined&&before===saved.after){localStorage.removeItem(GUEST_CLAIM_KEY);return;}
        if(saved.before!==undefined&&before!==saved.before)throw Error('Giỏ khách đã thay đổi. Không chuyển thêm trước khi đối soát.');
        const rest=subtractGuestQuantity(rows,op.id,added),after=guestCartFingerprint(rest);
        saveGuestClaim(localStorage,{...saved,before,after});
        verifyGuestCartWrite(localStorage,rest);
        localStorage.removeItem(GUEST_CLAIM_KEY);
      });
      attempted.add(op.id);
      if(added<op.request.quantity)adjusted=true;
      if(op.restoreUnchecked&&added){
        const p=product(op.request.productId),u=op.request.unitId||p?.units?.find(u=>u.isDefault)?.id||p?.units?.find(u=>u.multiplier===1)?.id||'';
        unchecked.add(u?op.request.productId+':'+u:op.request.productId);
      }
    }
  }finally{
    if(owns()){
      await reloadRemoteCart();
      if(owns()){
        for(const row of commerce.cart)if(unchecked.has(row.id))row.checked=false;
        persistPersonalCartChecks();
      }
    }
  }
  if(adjusted){
    if(!readGuestHandoff(sessionStorage))saveGuestHandoff(sessionStorage,{kind:'review',message:'Một số món chưa chuyển đủ do tồn kho hoặc quy cách. Các món còn lại vẫn được giữ trong giỏ khách.',deferred:!explicitHandoff});
    showToast('Một số món chưa thể chuyển đủ vào giỏ. Vui lòng kiểm tra lại.','info');
  }
  return !adjusted&&!(reviewExistingCart&&hadCart&&initial.length>0);
}
async function claimGuestCartLegacy(reviewExistingCart=false,explicitHandoff=false):Promise<boolean>{
  const session=customer.sessionRevision();
  const currentSession=()=>customer.connected.value&&customer.sessionRevision()===session;
  await reloadRemoteCart();
  if(!currentSession())return false;
  if(readGuestAttempt(sessionStorage)||(!explicitHandoff&&(readGuestHandoff(sessionStorage)||readGuestTransfer(sessionStorage))))return false;
  const initialGuest=readGuestCart(localStorage);
  const pending=readGuestTransfer(sessionStorage);
  if(!initialGuest.length&&!pending)return true;
  if(!customer.checkoutOwner.value)await customer.refreshProfile();
  if(!currentSession()||!customer.checkoutOwner.value)throw Error('Chưa xác nhận được tài khoản để chuyển giỏ khách.');
  const owner=customer.checkoutOwner.value;
  const current=()=>currentSession()&&customer.checkoutOwner.value===owner;
  const serverIds=new Set(commerce.cart.map(i=>i.id));
  const consume=(op:GuestTransfer)=>{
    if(!current())throw Error('Phiên đăng nhập đã thay đổi.');
    const rows=readGuestCart(localStorage),before=guestCartFingerprint(rows);
    if(op.after!==undefined&&before===op.after){
      sessionStorage.removeItem(GUEST_TRANSFER_KEY);return;
    }
    if(op.before!==undefined&&before!==op.before)requireReview();
    const remaining=subtractGuestQuantity(rows,op.id,op.quantity);
    const after=guestCartFingerprint(remaining);
    if(op.after!==undefined&&after!==op.after)requireReview();
    sessionStorage.setItem(GUEST_TRANSFER_KEY,JSON.stringify({...op,before,after}));
    verifyGuestCartWrite(localStorage,remaining);
    sessionStorage.removeItem(GUEST_TRANSFER_KEY);
  };
  const requireReview=()=>{
    saveGuestHandoff(sessionStorage,{kind:'review',message:'Chưa xác nhận được lần chuyển giỏ trước. Hãy kiểm tra số lượng trong giỏ tài khoản trước khi tiếp tục.'});
    throw Error('Chưa xác nhận được lần chuyển giỏ trước. Hãy kiểm tra số lượng trong giỏ tài khoản.');
  };
  // Never re-add ambiguous quantities. Only an observed exact target for the
  // same account confirms the intended result. Otherwise leave both carts intact.
  if(pending){
    if(pending.owner!==owner||(commerce.cart.find(x=>x.id===(pending.lineKey??pending.id))?.qty??0)!==pending.target)requireReview();
    consume(pending);
    // The restored server row defaults to checked after a reload. Preserve
    // the guest's explicit unchecked choice only if this was a newly added row.
    if(pending.restoreUnchecked===true){
      const line=commerce.cart.find(x=>x.id===(pending.lineKey??pending.id));
      if(line)line.checked=false;
      persistPersonalCartChecks();
    }
    if(!v2)return claimGuestCart(reviewExistingCart,true);
  }
  let adjusted=false;
  const transferred=readGuestCart(localStorage);
  try{for(const item of transferred){
    if(!current()||readGuestAttempt(sessionStorage))throw Error('Phiên chuyển giỏ đã thay đổi.');
    const prodId=item.productId||item.id.split(':')[0];
    const p=product(prodId);
    if(!p||stockLimit(p)===0){adjusted=true;continue;}
    const lineKey=item.unitId?`${prodId}:${item.unitId}`:prodId;
    const old=commerce.cart.find(x=>x.id===lineKey)?.qty??0;
    const mult=item.unitMultiplier||1;
    const quantity=Math.max(old,mergeQuantity(old,item.qty,stockLimit(p,mult)));
    const delta=quantity-old;
    if(delta<item.qty)adjusted=true;
    if(delta<=0)continue;
    const op={owner,id:item.id,lineKey,quantity:delta,target:quantity,restoreUnchecked:!serverIds.has(lineKey)&&item.checked===false};
    sessionStorage.setItem(GUEST_TRANSFER_KEY,JSON.stringify(op));
    try{
      await customer.request('/commerce/cart/'+encodeURIComponent(prodId),'PUT',{quantity,unitId:item.unitId||''});
      if(!current())throw Error('Phiên đăng nhập đã thay đổi.');
    }catch(error){
      if(!current())throw error;
      const status=(error as {status?:number})?.status;
      if(status===400||status===404||status===409){
        sessionStorage.removeItem(GUEST_TRANSFER_KEY);
        adjusted=true;
        continue;
      }
      try{await reloadRemoteCart();}catch{requireReview();}
      if(!current()||(commerce.cart.find(x=>x.id===lineKey)?.qty??0)!==quantity)requireReview();
    }
    consume(readGuestTransfer(sessionStorage)??op);
  }}finally{if(current()){
    await reloadRemoteCart();
    if(current())for(const item of transferred){
      if(!serverIds.has(item.id)){const line=commerce.cart.find(i=>i.id===item.id);if(line)line.checked=item.checked;}
    }
    if(current())persistPersonalCartChecks();
  }}
  if(adjusted){
    if(!readGuestHandoff(sessionStorage))saveGuestHandoff(sessionStorage,{kind:'review',message:'Một số món chưa chuyển đủ do tồn kho. Các món còn lại vẫn được giữ trong giỏ khách.',deferred:!explicitHandoff});
    showToast('Một số món chưa thể chuyển đủ vào giỏ do tồn kho. Vui lòng kiểm tra lại.','info');
  }
  return !adjusted&&!(reviewExistingCart&&serverIds.size>0&&initialGuest.length>0);
}
export const guestRecoveryRevision=ref(0);
if(typeof window!=='undefined'&&!v2){
  window.addEventListener('storage',event=>{if(event.key===GUEST_CART_KEY||event.key===null)refreshGuestCart();if(event.key===null||[GUEST_CART_KEY,GUEST_CLAIM_KEY,sharedGuestCheckoutKey].includes(event.key))guestRecoveryRevision.value++;});
  window.addEventListener('focus',refreshGuestCart);
}
if(typeof window!=='undefined')window.addEventListener('storage',event=>{
  if((event.key===CUSTOMER_ACCESS_TOKEN_KEY||event.key===null)&&!customer.matchesStoredSession()){
    ++wishlistReadSequence;
    commerce.wishlist=[];
    wishlistVerified=false;wishlistReadPhase.value='loading';
  }
});
export async function reloadRemoteWishlist(){
  const session=customer.sessionRevision(),sequence=++wishlistReadSequence;
  if(!customer.matchesStoredSession())throw Error('Wishlist session changed');
  wishlistReadCount++;
  if(!v2&&!wishlistVerified)wishlistReadPhase.value='loading';
  try{
    const rows=validWishlist(await readWishlist());
    if(session!==customer.sessionRevision()||!customer.connected.value||!customer.matchesStoredSession())throw Error('Wishlist session changed');
    if(sequence===wishlistReadSequence){
      if(!v2)applyWishlistSnapshot(rows);
      else{commerce.wishlist=rows.map(row=>row.productId);wishlistVerified=true;wishlistSnapshotRevision.value++;}
    }
  }catch(e){
    if(!v2&&sequence===wishlistReadSequence&&session===customer.sessionRevision()&&customer.connected.value&&customer.matchesStoredSession())markWishlistUnconfirmed();
    throw e;
  }finally{
    wishlistReadCount--;
    if(!v2)drainWishlistRefresh();
  }
}
export function renderLoginPage(){switchView('login');}
