import { notify, type FeedbackTone, type FeedbackAction } from '../stores/feedback';
import { checkoutDraft, clearCheckoutDraft } from '../stores/checkoutDraft';
import { commerce, checkoutState, wishlistPending } from '../stores/commerce';
import { catalog, products, loadProducts, resetCatalog } from '../stores/catalog';
import { auth } from '../stores/auth';
import { orderState } from '../stores/orders';
import { modalState } from '../stores/modal';
import { setDrawerOpen } from '../stores/mobileUi';
import { homeState } from '../stores/home';
import { formatMoney } from '../utils/formatMoney';
import { createId } from '../utils/createId';
import { calculateCartTotals } from '../utils/cartTotals';
import * as customer from '../services/customer';
import { router } from '../router';
import type { CartItem } from '../types';
import { watch } from 'vue';
import { readGuestCart, writeGuestCart, stockLimit, mergeQuantity } from '../utils/guestCart';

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
  resetCatalog();
  catalog.category=id;
  void router.push({name:'catalog',query:id==='all'?{}:{category:id}});
}
function openCollection(_title:string, mode:string){
  if(mode==='combo')return openCatalogCategory('combo');
  resetCatalog();catalog.quick=['new','featured','sale'].includes(mode)?mode:'all';
  void router.push({name:'catalog',query:catalog.quick==='all'?{}:{quick:catalog.quick}});
}
function openDetail(id:string){if(!id)return;checkoutState.productId=id;checkoutState.view='pdp';if(router.currentRoute.value.name!=='pdp'||router.currentRoute.value.query.id!==id)void router.push({name:'pdp',query:{id}});}
function product(id:string){return products.find(p=>p.id===id);}
async function remoteMutation(id:string,qty:number,absolute=false){
  if(!customer.connected.value){switchView('login');return false;}
  if(customer.busy.value)return false;
  customer.busy.value=true;
  try {
    const old=commerce.cart.find(i=>i.id===id)?.qty||0;
    const stock=product(id)?stockLimit(product(id)!):99;
    const desired=absolute?qty:old+qty;
    if(desired>stock&&desired>old){showToast('Đã đạt số lượng tồn kho','error');return false;}
    await customer.request('/commerce/cart/'+encodeURIComponent(id),'PUT',{quantity:Math.max(0,Math.min(99,desired))});
    await reloadRemoteCart();return true;
  }catch(e){showToast(String(e),'error');return false;}finally{customer.busy.value=false;}
}
async function addToCart(id:string,qty=1){
  const p=product(id);
  if(!p){showToast('Chưa tìm thấy sản phẩm. Vui lòng thử lại.','error');return false;}
  if(stockLimit(p)===0){showToast('Sản phẩm đã hết hàng','error');return false;}
  qty=Math.max(1,Math.floor(qty)||1);
  const current=commerce.cart.find(i=>i.id===id)?.qty??0;
  if(qty>Math.max(0,stockLimit(p)-current)){
    showToast('Không đủ số lượng để thêm vào giỏ. Vui lòng kiểm tra tồn kho.','error');
    return false;
  }
  if(customer.remote&&customer.connected.value){if(!await remoteMutation(id,qty))return false;}
  else {
    const stock=stockLimit(p);
    const item=commerce.cart.find(i=>i.id===id);
    if(item){item.stock=stock;if(item.qty>=stock){showToast('Đã đạt số lượng tối đa','error');return false;}item.qty=Math.min(stock,item.qty+qty);item.checked=true;}
    else commerce.cart.push({id,qty:Math.min(stock,qty),stock,checked:true});
    persist();
  }
  showToast('Đã thêm '+(qty>1?qty+' × ':'')+p.name+' vào giỏ','success','cart');return true;
}
async function changeCart(id:string,delta:number){
  if(customer.remote&&customer.connected.value){await remoteMutation(id,delta);return;}
  const item=commerce.cart.find(i=>i.id===id);if(!item)return;
  item.qty=Math.min(99,item.stock,product(id)?stockLimit(product(id)!):item.stock,item.qty+delta);
  if(item.qty<=0)commerce.cart=commerce.cart.filter(i=>i.id!==id);
  persist();
}
async function removeCartItem(id:string){if(customer.remote&&customer.connected.value){await remoteMutation(id,0,true);return;}commerce.cart=commerce.cart.filter(i=>i.id!==id);persist();}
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
function scrollToSection(id:string){if(id==='top')window.scrollTo({top:0,behavior:'smooth'});else document.getElementById(id)?.scrollIntoView({behavior:'smooth',block:'start'});}
async function openStorefrontSection(id='top'){if(router.currentRoute.value.name!=='storefront')await router.push({name:'storefront'});requestAnimationFrame(()=>scrollToSection(id));}
function selectOnlyCartItem(id:string){commerce.cart.forEach(i=>i.checked=i.id===id);persist();}
function toggleCartItemCheck(id:string){const item=commerce.cart.find(i=>i.id===id);if(item)item.checked=!item.checked;persist();}
function toggleAllCartChecks(){const all=commerce.cart.every(i=>i.checked);commerce.cart.forEach(i=>i.checked=!all);persist();}
function totals(){return calculateCartTotals(commerce.cart,products,checkoutState.coupon);}
function proceedToCheckout(){if(!totals().selectedItems.length){showToast('Vui lòng chọn sản phẩm để thanh toán');return;}if(customer.remote&&!customer.connected.value){void router.push({name:'login',query:{redirect:'/checkout'}});return;}switchView('checkout');}
function applyCouponCode(_code:string){showToast('Nhập voucher tại trang thanh toán');}
function closeModal(_id?:string){modalState.active=null;modalState.mode=null;}
function submitCheckoutOrder(){showToast('Đơn hàng phải được tạo qua API thanh toán.','error');}
function getCartBasketSvg(){return '';}
function getCheckoutBagSvg(){return '';}


export const actions={
  switchView,openCatalogCategory,openCollection,openDetail,addToCart,changeCart,removeCartItem,removeSelectedCartItems,toggleWish,selectOnlyCartItem,toggleCartItemCheck,toggleAllCartChecks,proceedToCheckout,applyCouponCode,submitCheckoutOrder,showToast,scrollToSection,openStorefrontSection,toggleDrawer,
  openCart:()=>switchView('cart'),openWishlist:()=>switchView('account','wishlist'),toggleAccountView:()=>switchView('account'),
  handleSearch(value:string){homeState.query=value;void router.push({name:'catalog',query:value.trim()?{q:value.trim()}:{}});},
  clearSearch(){homeState.query='';void router.push({name:'catalog'});},
  toggleMobileSearch(){document.getElementById('desktop-search')?.focus();},
  handleMobileNav(key:string){switchView(({home:'storefront',products:'catalog',orders:'orders',account:'account',cart:'cart',deals:'deals',wishlist:'account'} as Record<string,string>)[key]||'storefront',key==='wishlist'?'wishlist':'overview');},
  getStoreHoursStatus(){const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date()).replace(':',''));return {isOpen:hour>=830&&hour<1730,checkoutBadge:'Giờ phục vụ: 8:30 – 17:30'};},
  getCartBasketSvg,getCheckoutBagSvg,getCategorySvg:(_id:string)=>'',formatMoney,
  openCouponModal(){modalState.active='account-modal';modalState.mode='coupon';},
  closeModal,backdropClose(event:MouseEvent,modalId:string){if((event.target as HTMLElement)?.id===modalId)closeModal();},
  saveAndApplyVoucher(code:string){applyCouponCode(code);},
  async copyGroupOrderInvite(){try{await navigator.clipboard.writeText(window.location.origin+'/products');showToast('Đã sao chép liên kết cửa hàng','success');}catch{showToast('Không thể sao chép liên kết','error');}},
  setDefaultAddress(id:string){auth.addresses.forEach(a=>a.isDefault=a.id===id);localStorage.setItem('dop_v2_addr',JSON.stringify(auth.addresses));},
  deleteAddress(id:string){auth.addresses=auth.addresses.filter(a=>a.id!==id);localStorage.setItem('dop_v2_addr',JSON.stringify(auth.addresses));},
  choosePayment(id:string){auth.payment=id;localStorage.setItem('dop_v2_pay',id);},
  saveProfileModal(name?:string,phone?:string,email?:string,dob?:string){Object.assign(auth.profile,{name:name||auth.profile.name,phone:phone||auth.profile.phone,email:email||auth.profile.email,dob:dob||auth.profile.dob});closeModal();},
  saveNewAddress(label?:string,detail?:string){if(!label||!detail)return;auth.addresses.push({id:createId(),label,detail,type:'home',isDefault:false});localStorage.setItem('dop_v2_addr',JSON.stringify(auth.addresses));closeModal();},
};
export function initializeStorefront(){
  if(!customer.connected.value)commerce.cart=readGuestCart(localStorage);
  void loadProducts();
}
watch(customer.connected,(connected,previous)=>{if(customer.remote&&!connected&&previous){commerce.cart=readGuestCart(localStorage);commerce.wishlist=[];checkoutState.coupon=null;clearCheckoutDraft();}},{flush:'sync'});
watch(()=>auth.signedIn,(signedIn,previous)=>{if(!signedIn&&previous){checkoutState.coupon=null;clearCheckoutDraft();}else if(signedIn&&!previous)checkoutDraft.delivery=null;},{flush:'sync'});
export function installHandlers(){}
export function setNavigation(handler:typeof navigationHandler){navigationHandler=handler;}
export function clearRemoteCart(){commerce.cart=readGuestCart(localStorage);commerce.wishlist=[];checkoutState.coupon=null;clearCheckoutDraft();}
export function checkoutDefaults(){return {name:auth.profile.name||'',phone:auth.profile.phone||'',street:'',city:'Thành phố Hà Nội',ward:'',save:false};}
export async function reloadRemoteCart(){
  const rows=await customer.request<customer.ServerCart>('/commerce/cart');
  if(!products.length)await loadProducts();
  commerce.cart=rows.map(i=>{
    const cached=product(i.productId);
    const fresh=i.product;
    const index=products.findIndex(p=>p.id===i.productId);
    if(fresh?.active===true&&index>=0)products.splice(index,1,{...fresh,inventory:fresh.inventory??cached?.inventory});
    else if(fresh?.active===false&&index>=0)products.splice(index,1);
    const current=fresh?{...fresh,inventory:fresh.inventory??cached?.inventory}:cached;
    return {id:i.productId,qty:i.quantity,checked:commerce.cart.find(x=>x.id===i.productId)?.checked??true,stock:fresh?.active===false||!current?0:stockLimit(current),product:current};
  });
}
// Transfer guest quantities only after authentication; the server still enforces available stock.
export async function claimGuestCart(reviewExistingCart=false){
  const guest=readGuestCart(localStorage);
  await reloadRemoteCart();
  const serverIds=new Set(commerce.cart.map(i=>i.id));
  let remaining=[...guest];
  let adjusted=false;
  try{for(const item of guest){
    const p=product(item.id);
    if(!p||stockLimit(p)===0){adjusted=true;continue;}
    const current=commerce.cart.find(x=>x.id===item.id)?.qty??0;
    const quantity=Math.max(current,mergeQuantity(current,item.qty,stockLimit(p)));
    if(quantity-current<item.qty)adjusted=true;
    if(quantity>current)await customer.request('/commerce/cart/'+encodeURIComponent(item.id),'PUT',{quantity});
    remaining=remaining.filter(x=>x.id!==item.id);
    writeGuestCart(localStorage,remaining);
  }}finally{if(customer.connected.value){await reloadRemoteCart();for(const item of guest){if(!serverIds.has(item.id)){const line=commerce.cart.find(i=>i.id===item.id);if(line)line.checked=item.checked;}}}}
  if(adjusted)showToast('Một số món chưa thể chuyển đủ vào giỏ do tồn kho. Vui lòng kiểm tra lại.','info');
  return !adjusted && !(reviewExistingCart && serverIds.size>0 && guest.length>0);
}
export async function reloadRemoteWishlist(){const rows=await customer.request<{productId:string}[]>('/commerce/wishlist');commerce.wishlist=rows.map(i=>i.productId);}
export function renderLoginPage(){switchView('login');}
