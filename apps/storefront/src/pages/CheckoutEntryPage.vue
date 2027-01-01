<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import CheckoutPage from './CheckoutPage.vue';
import BreadcrumbTrail from '../components/common/BreadcrumbTrail.vue';
import GuestCheckoutPanel from '../components/checkout/GuestCheckoutPanel.vue';
import * as customer from '../services/customer';
import { imageForSaleUnit, resolveProductImageUrl } from '../utils/productArtwork';
import { commerce } from '../stores/commerce';
import { readGuestAttempt, readGuestHandoff, saveGuestHandoff, guestHandoffKey, guestReceiptKey, readSharedGuestCheckout, finishSharedGuestCheckout, guestRequest, type GuestHandoff } from '../utils/guestCheckout';
import { readGuestCart, readGuestTransfer, readGuestClaim, withGuestBasketLock } from '../utils/guestCart';
import { products, hasCatalogSnapshot, error as catalogError } from '../stores/catalog';
import { claimGuestCart, refreshGuestCart, useGuestCartRefresh, guestRecoveryRevision } from '../runtime/storefront';
import type { CartItem } from '../types';
const router=useRouter();const route=useRoute();
const v1=__STOREFRONT_DESIGN__==='v1';
const {connected,sessionReady,apiUrl}=customer;
useGuestCartRefresh();
const foreignPending=ref(v1&&!readGuestAttempt(sessionStorage)&&!!readSharedGuestCheckout(localStorage));
const canAbandon=ref(false);
const handoff=ref<GuestHandoff|null>(foreignPending.value
  ? {kind:'review',message:'Đơn khách ở tab khác chưa được đối soát. Kiểm tra trước khi chuyển giỏ hoặc đặt đơn mới.'}
  : readGuestHandoff(sessionStorage)??(readGuestTransfer(sessionStorage)||(v1&&readGuestClaim(localStorage))
  ? {kind:'review',message:'Chưa xác nhận được lần chuyển giỏ khách. Kiểm tra lại trước khi chuyển tiếp.'}:v1&&route.query.guest==='1'&&readGuestCart(localStorage).length?{kind:'review',message:'Giỏ khách còn món chưa chuyển vào giỏ tài khoản.'}:null));
const resumeGuest=Boolean(readGuestAttempt(sessionStorage)||(handoff.value&&(!handoff.value.deferred||route.query.guest==='1')));
const pendingClaim=computed(()=>{void guestRecoveryRevision.value;void guestBasket.value;return !!readGuestTransfer(sessionStorage)||(v1&&!!readGuestClaim(localStorage));});
const claimLogin=computed(()=>v1&&!connected.value&&pendingClaim.value);
watch(guestRecoveryRevision,()=>{
  if(!v1||readGuestAttempt(sessionStorage))return;
  const fence=readSharedGuestCheckout(localStorage);
  if(fence&&!foreignPending.value){
    foreignPending.value=true;canAbandon.value=false;
    handoff.value={kind:'review',message:'Đơn khách ở tab khác chưa được đối soát. Kiểm tra trước khi chuyển giỏ hoặc đặt đơn mới.'};
  }else if(!fence&&foreignPending.value){
    foreignPending.value=false;canAbandon.value=false;
    handoff.value={kind:'review',message:'Giỏ khách đã được đối soát ở tab khác. Kiểm tra lại các món còn lại.'};
  }
  guestBasket.value=readGuestCart(localStorage);
});
const guestBasket=ref(readGuestCart(localStorage));
const guestRows=computed(()=>connected.value?guestBasket.value:commerce.cart);
const productsById=computed(()=>new Map(products.map(p=>[p.id,p])));
const rows=computed(()=>guestRows.value.filter(row=>row.checked!==false).map(row=>{
  const productId=row.productId||row.id.split(':')[0],unitId=row.unitId||'';
  const product=productsById.value.get(productId)??row.product,unit=product?.units?.find(u=>u.id===unitId);
  const imagePath=product && (!unitId || unit) ? imageForSaleUnit(product,unit) : null;
  return { productId,unitId,quantity:row.qty,name:product?.name??productId,unitPrice:unit?.price??row.unitPrice??product?.price??0,
    unitName:unit?.name??row.unitName,partner:Boolean(product?.partnerStoreId||product?.partnerStore),
    imagePath,image:resolveProductImageUrl(imagePath) };
}));
const ready=computed(()=>sessionReady.value&&(!guestRows.value.length||hasCatalogSnapshot.value||Boolean(catalogError.value)));
function syncGuestBasket(remaining:CartItem[]){
  guestBasket.value=remaining;
  if(!connected.value)commerce.cart=remaining;
}
function purchased(remaining:CartItem[]){
  // GuestCheckoutPanel already persisted the exact residual guest basket.
  // Never edit the signed-in account's cart when recovering a guest receipt.
  syncGuestBasket(remaining);
  if(connected.value)handoff.value={kind:'receipt'};
}
function reviewed(message:string){
  guestBasket.value=readGuestCart(localStorage);
  handoff.value={kind:'review',message};
}
const transferring=ref(false),transferError=ref('');
function leave(destination:'cart'|'catalog',defer=true){
  if(defer&&connected.value&&handoff.value&&(guestBasket.value.length||pendingClaim.value)){
    // The customer may deliberately use their account cart first. Keep the
    // guest remainder discoverable from Cart without hijacking signed checkout.
    saveGuestHandoff(sessionStorage,{...handoff.value,deferred:true});
  }else{
    sessionStorage.removeItem(guestHandoffKey);handoff.value=null;
    sessionStorage.removeItem(guestReceiptKey);
  }
  void router.push({name:destination});
}
async function transfer(){
  if(!connected.value||transferring.value||customer.busy.value||readGuestAttempt(sessionStorage)||(v1&&readSharedGuestCheckout(localStorage)))return;
  transferring.value=true;customer.busy.value=true;transferError.value='';
  try{
    const ok=await claimGuestCart(false,true);
    guestBasket.value=readGuestCart(localStorage);
    if(!ok&&guestBasket.value.length){
      transferError.value='Một số món chưa chuyển được. Các món này vẫn được giữ trong giỏ khách.';
      return;
    }
    if(!ok)return;
    leave('cart',false);
  }catch(e){
    guestBasket.value=readGuestCart(localStorage);
    transferError.value=e instanceof Error?e.message:'Chưa đồng bộ được giỏ. Vui lòng kiểm tra lại.';
  }finally{transferring.value=false;customer.busy.value=false;}
}
async function reconcile(abandon=false){
  if(!foreignPending.value||transferring.value||abandon&&!canAbandon.value)return;
  transferring.value=true;transferError.value='';
  try{
    const fence=readSharedGuestCheckout(localStorage);
    if(!fence){foreignPending.value=false;guestBasket.value=readGuestCart(localStorage);return;}
    if(!fence.proof){transferError.value='Mở lại tab đã đặt đơn để kiểm tra. Không chuyển các món khi chưa xác nhận.';return;}
    const result=await guestRequest<{outcome:'consumed'|'retained'|'pending'}>(apiUrl(''),'reconcile',{recoveryId:fence.id,recoveryProof:fence.proof,abandon});
    if(result.outcome==='pending'){
      canAbandon.value=true;transferError.value='Chưa thấy đơn trên máy chủ. Kiểm tra ở tab cũ hoặc hủy lần đặt chưa ghi nhận để giữ giỏ.';
      return;
    }
    if(result.outcome!=='consumed'&&result.outcome!=='retained')throw Error('Chưa nhận được kết quả đối soát.');
    const remaining=await withGuestBasketLock(()=>finishSharedGuestCheckout(localStorage,fence.id,result.outcome==='consumed'));
    syncGuestBasket(remaining);
    foreignPending.value=false;canAbandon.value=false;
    handoff.value={kind:'review',message:result.outcome==='consumed'?'Đơn khách đã được ghi nhận. Các món đã đặt không chuyển vào giỏ nữa.':'Lần đặt trước không còn hiệu lực. Các món vẫn được giữ trong giỏ khách.'};
    if(connected.value)saveGuestHandoff(sessionStorage,handoff.value);
  }catch(e){transferError.value=e instanceof Error?e.message:'Chưa đối soát được đơn khách. Vui lòng thử lại.';}
  finally{transferring.value=false;}
}
</script>
<template>
  <CheckoutPage v-if="connected && !resumeGuest" />
  <main v-else tabindex="-1" class="guest-checkout-page">
    <div class="container">
      <BreadcrumbTrail v-if="v1" :parents="[{ label: 'Giỏ hàng', to: '/cart' }]" current="Thanh toán" />
      <GuestCheckoutPanel :rows="rows" :api-base="apiUrl('')" :ready="ready" :v1-rail="v1"
        :sync-cart="v1 ? refreshGuestCart : undefined"
        :signed-in="connected" :handoff="handoff" :remaining-count="guestBasket.length" :transferring="transferring" :transfer-error="transferError" :foreign-pending="foreignPending" :can-abandon="canAbandon" :claim-login="claimLogin" :pending-claim="pendingClaim"
        @purchased="purchased" @restored="syncGuestBasket" @reviewed="reviewed" @transfer="transfer" @reconcile="reconcile"
        @login="router.push({name:'login',query:{redirect:'/checkout'}})" @back="leave('cart')" @browse="leave('catalog')"/>
    </div>
  </main>
</template>
