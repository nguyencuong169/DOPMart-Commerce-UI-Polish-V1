import { notify, type FeedbackTone, type FeedbackAction } from '../stores/feedback';
import { cartErrorMessage } from '../utils/cartErrors';
import { checkoutDraft, clearCheckoutDraft } from '../stores/checkoutDraft';
import { commerce, checkoutState, wishlistPending } from '../stores/commerce';
import { catalog, products, loadProducts, resetCatalog } from '../stores/catalog';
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
import { computed, ref, watch } from 'vue';
import { readGuestCart, writeGuestCart, stockLimit, mergeQuantity } from '../utils/guestCart';

const v2 = typeof __STOREFRONT_DESIGN__ !== 'undefined' && __STOREFRONT_DESIGN__ !== 'v1';
const cartReadPhase = ref<'loading' | 'ready' | 'error' | 'stale'>('loading');
let verifiedCart = false;
let cartReadSequence = 0;
let cartSessionRevision = 0;
export const personalCartSession = () => cartSessionRevision;
/** Whether the lines on screen are really the saved basket, so no page calls a basket empty before reading it. */
export const personalCartRead = computed(() =>
  !customer.remote ? 'ready' :
    !customer.sessionReady.value ? 'loading' :
      customer.connected.value ? cartReadPhase.value : 'ready',
);
/** V1 keeps its basket usable during a read, so this gate stays open there. */
export const personalCartStatus = computed(() => v2 ? personalCartRead.value : 'ready');
export function retryPersonalCart() {
  if (!customer.connected.value || customer.busy.value || personalCartStatus.value === 'loading') return;
  void reloadRemoteCart().catch(() => {});
}
function resetCartRead() {
  cartReadSequence++;
  cartSessionRevision++;
  verifiedCart = false;
  cartReadPhase.value = 'loading';
}
let navigationHandler: ((view:string,tab?:string,productId?:string)=>void)|undefined;
function persist(){
  if(!customer.connected.value)writeGuestCart(localStorage,commerce.cart);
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
function openDetail(id:string){if(!id)return;checkoutState.productId=id;checkoutState.view='pdp';if(router.currentRoute.value.name!=='pdp'||router.currentRoute.value.query.id!==id)void router.push({name:'pdp',query:{id}});}
function product(id:string){return products.find(p=>p.id===id);}
async function remoteMutation(id:string,qty:number,absolute=false,unitId=''){
  if(!customer.connected.value){switchView('login');return false;}
  if(customer.busy.value)return false;
  if(v2 && personalCartStatus.value !== 'ready'){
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
    await customer.request('/commerce/cart/'+encodeURIComponent(id),'PUT',{quantity:Math.max(0,Math.min(99,desired)),unitId});
    try {
      await reloadRemoteCart();
    } catch (error) {
      if (!v2) throw error;
      if (!customer.connected.value) {
        showToast('Phiên đăng nhập đã hết. Đăng nhập lại để xem giỏ của bạn.','info');
      } else if (router.currentRoute.value.name !== 'cart') {
        showToast('Đã gửi thay đổi. Tải lại giỏ để kiểm tra số lượng mới.','info','cart');
      }
      return false;
    }
    return true;
  }catch(e){showToast(cartErrorMessage(e),'error');return false;}finally{customer.busy.value=false;}
}
async function addToCart(id:string,qty=1,unitId=''){
  const p=product(id);
  if(!p){showToast('Chưa tìm thấy sản phẩm. Vui lòng thử lại.','error');return false;}
  const unit=unitId ? p.units?.find(u=>u.id===unitId) : (p.units?.find(u=>u.isDefault) || p.units?.[0]);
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
      const m = item.unitMultiplier || (item.unitId ? p.units?.find(u => u.id === item.unitId)?.multiplier : 1) || 1;
      return sum + item.qty * m;
    }
    return sum;
  }, 0);
  const remainingBase = Math.max(0, baseStock - otherLinesBase);
  const maxCanAdd = Math.floor(remainingBase / mult);

  if(qty > Math.max(0, maxCanAdd - current)){
    showToast('Không đủ số lượng để thêm vào giỏ. Vui lòng kiểm tra tồn kho.','error');
    return false;
  }
  if(customer.remote&&customer.connected.value){if(!await remoteMutation(id,qty,false,effectiveUnitId))return false;}
  else {
    const stock = Math.min(99, Math.floor(baseStock / mult));
    if(currentItem){
      currentItem.stock = stock;
      if(currentItem.qty >= stock){showToast('Đã đạt số lượng tối đa','error');return false;}
      currentItem.qty = Math.min(stock, currentItem.qty + qty);
      currentItem.checked = true;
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
async function changeCart(lineKey:string,delta:number){
  const item=commerce.cart.find(i=>i.id===lineKey);
  if(!item)return;
  const prodId = item.productId || item.id.split(':')[0];
  const unitId = item.unitId || '';
  if(customer.remote&&customer.connected.value){await remoteMutation(prodId,delta,false,unitId);return;}
  const p=product(prodId);
  const mult=item.unitMultiplier||1;
  const baseStock=p?(p.inventory?.availableQuantity??p.inventory?.quantity??item.stock*mult):item.stock*mult;
  const maxStock=Math.floor(baseStock/mult);
  item.qty=Math.min(99,item.stock,maxStock,item.qty+delta);
  if(item.qty<=0)commerce.cart=commerce.cart.filter(i=>i.id!==lineKey);
  persist();
}
async function removeCartItem(lineKey:string){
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
  try{
    if(customer.remote){
      customer.busy.value=true;
      await customer.request('/commerce/wishlist/'+encodeURIComponent(id),wasSaved?'DELETE':'PUT');
      await reloadRemoteWishlist();
      if(commerce.wishlist.includes(id)===wasSaved){
        showToast('Chưa cập nhật được danh sách yêu thích. Vui lòng thử lại.','error');return false;
      }
    }else{
      if(wasSaved)commerce.wishlist.splice(commerce.wishlist.indexOf(id),1);
      else commerce.wishlist.push(id);
      persist();
    }
    const name=product(id)?.name??'Sản phẩm';
    showToast(wasSaved?'Đã bỏ '+name+' khỏi yêu thích':'Đã lưu '+name+' vào yêu thích','success',wasSaved?null:'wishlist');
    return true;
  }catch(e){showToast(String(e),'error');return false;}
  finally{wishlistPending.value=null;if(customer.remote)customer.busy.value=false;}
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
function selectOnlyCartItem(id:string){commerce.cart.forEach(i=>i.checked=i.id===id||i.productId===id);persist();}
function toggleCartItemCheck(id:string){const item=commerce.cart.find(i=>i.id===id);if(item)item.checked=!item.checked;persist();}
function toggleAllCartChecks(){const all=commerce.cart.every(i=>i.checked);commerce.cart.forEach(i=>i.checked=!all);persist();}
function totals(){return calculateCartTotals(commerce.cart,products,checkoutState.coupon);}
function proceedToCheckout(){if(v2&&personalCartStatus.value!=='ready')return;if(!totals().selectedItems.length){showToast('Vui lòng chọn sản phẩm để thanh toán');return;}if(typeof __STOREFRONT_DESIGN__!=='undefined'&&__STOREFRONT_DESIGN__==='v2'&&customer.remote&&!customer.connected.value){void router.push({name:'login',query:{redirect:'/checkout'}});return;}switchView('checkout');}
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
  openCouponModal(){modalState.active='account-modal';modalState.mode='coupon';},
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
watch(customer.connected,(connected,previous)=>{
  resetCartRead();
  if(!connected&&previous){commerce.cart=readGuestCart(localStorage);commerce.wishlist=[];checkoutState.coupon=null;clearCheckoutDraft();}
  else if(connected&&!previous){
    if(v2) commerce.cart=[];
    checkoutDraft.delivery=null;
  }
},{flush:'sync'});
export function installHandlers(){}
export function setNavigation(handler:typeof navigationHandler){navigationHandler=handler;}
export function clearRemoteCart(){commerce.cart=readGuestCart(localStorage);commerce.wishlist=[];checkoutState.coupon=null;clearCheckoutDraft();}
export function checkoutDefaults(){return {name:auth.profile.name||'',phone:auth.profile.phone||'',street:'',city:'Thành phố Hà Nội',ward:'',save:false};}
/** Catalog-owned fields a cart line must not overwrite on the shared product list. */
function catalogCardFields(p:Product){
  const {price,oldPrice,imagePath,unit,badge,isNew,isFeatured,homeShelf,bestSellerRank,salesRank,createdAt}=p;
  return {price,oldPrice,imagePath,unit,badge,isNew,isFeatured,homeShelf,bestSellerRank,salesRank,createdAt};
}
export async function reloadRemoteCart(){
  const sequence = v2 ? ++cartReadSequence : 0;
  if (v2 || !verifiedCart) cartReadPhase.value = 'loading';
  try {
    const rows = await customer.request<customer.ServerCart>(
      '/commerce/cart', 'GET', undefined, v2 ? AbortSignal.timeout(12_000) : undefined,
    );
    if (!products.length) await loadProducts();
    if (v2 && (sequence !== cartReadSequence || !customer.connected.value)) throw Error('Cart read superseded');
    commerce.cart=rows.map(i=>{
      const cached=product(i.productId);
      const fresh=i.product;
      const index=products.findIndex(p=>p.id===i.productId);
      // A cart line carries its own unit's price/image and no shelf facts: refresh stock and unit data, never the catalog card.
      if(fresh?.active===true&&index>=0)products.splice(index,1,{...fresh,...catalogCardFields(products[index]),units:fresh.units??cached?.units,variants:fresh.variants??cached?.variants,inventory:fresh.inventory??cached?.inventory});
      else if(fresh?.active===false&&index>=0)products.splice(index,1);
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
        checked: commerce.cart.find(x=>x.id===lineKey)?.checked??true,
        stock: availableStock,
        product: current
      };
    });
    verifiedCart = true;
    cartReadPhase.value = 'ready';
  } catch (error) {
    if (sequence === (v2 ? cartReadSequence : 0) && customer.connected.value) {
      cartReadPhase.value = verifiedCart && commerce.cart.length ? 'stale' : 'error';
    }
    throw error;
  }
}
// Transfer guest quantities only after authentication; the server still enforces available stock.
export async function claimGuestCart(reviewExistingCart=false){
  const guest=readGuestCart(localStorage);
  await reloadRemoteCart();
  const serverIds=new Set(commerce.cart.map(i=>i.id));
  let remaining=[...guest];
  let adjusted=false;
  try{for(const item of guest){
    const prodId = item.productId || item.id.split(':')[0];
    const p=product(prodId);
    if(!p||stockLimit(p)===0){adjusted=true;continue;}
    const lineKey = item.unitId ? `${prodId}:${item.unitId}` : prodId;
    const current=commerce.cart.find(x=>x.id===lineKey)?.qty??0;
    const mult = item.unitMultiplier || 1;
    const unitStock = stockLimit(p,mult);
    const quantity=Math.max(current,mergeQuantity(current,item.qty,unitStock));
    if(quantity-current<item.qty)adjusted=true;
    if(quantity>current)await customer.request('/commerce/cart/'+encodeURIComponent(prodId),'PUT',{quantity,unitId:item.unitId||''});
    remaining=remaining.filter(x=>x.id!==item.id);
    writeGuestCart(localStorage,remaining);
  }}finally{if(customer.connected.value){await reloadRemoteCart();for(const item of guest){if(!serverIds.has(item.id)){const line=commerce.cart.find(i=>i.id===item.id);if(line)line.checked=item.checked;}}}}
  if(adjusted)showToast('Một số món chưa thể chuyển đủ vào giỏ do tồn kho. Vui lòng kiểm tra lại.','info');
  return !adjusted && !(reviewExistingCart && serverIds.size>0 && guest.length>0);
}
export async function reloadRemoteWishlist(){const rows=await customer.request<{productId:string}[]>('/commerce/wishlist');commerce.wishlist=rows.map(i=>i.productId);}
export function renderLoginPage(){switchView('login');}
