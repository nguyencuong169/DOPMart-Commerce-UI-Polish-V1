<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import CheckoutPage from './CheckoutPage.vue';
import GuestCheckoutPanel from '../components/checkout/GuestCheckoutPanel.vue';
import * as customer from '../services/customer';
import { imageForSaleUnit, resolveProductImageUrl } from '../utils/productArtwork';
import { commerce } from '../stores/commerce';
import { readGuestAttempt, readGuestHandoff, saveGuestHandoff, guestHandoffKey, guestReceiptKey, type GuestHandoff } from '../utils/guestCheckout';
import { readGuestCart, readGuestTransfer } from '../utils/guestCart';
import { products, hasCatalogSnapshot, error as catalogError } from '../stores/catalog';
import { claimGuestCart, refreshGuestCart, useGuestCartRefresh } from '../runtime/storefront';
import type { CartItem } from '../types';
const router=useRouter();const route=useRoute();
const v1=__STOREFRONT_DESIGN__==='v1';
const {connected,sessionReady,apiUrl}=customer;
useGuestCartRefresh();
const handoff=ref<GuestHandoff|null>(readGuestHandoff(sessionStorage)??(readGuestTransfer(sessionStorage)
  ? {kind:'review',message:'Chưa xác nhận được lần chuyển giỏ khách. Kiểm tra lại trước khi chuyển tiếp.'}:null));
const resumeGuest=Boolean(readGuestAttempt(sessionStorage)||(handoff.value&&(!handoff.value.deferred||route.query.guest==='1')));
const guestBasket=ref(readGuestCart(localStorage));
const guestRows=computed(()=>connected.value?guestBasket.value:commerce.cart);
const rows=computed(()=>guestRows.value.filter(row=>row.checked!==false).map(row=>{
  const productId=row.productId||row.id.split(':')[0],unitId=row.unitId||'';
  const product=products.find(p=>p.id===productId)??row.product,unit=product?.units?.find(u=>u.id===unitId);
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
  if(defer&&connected.value&&handoff.value&&(guestBasket.value.length||readGuestTransfer(sessionStorage))){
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
  if(!connected.value||transferring.value||customer.busy.value||readGuestAttempt(sessionStorage))return;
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
</script>
<template>
  <CheckoutPage v-if="connected && !resumeGuest" />
  <main v-else tabindex="-1" class="guest-checkout-page">
    <div class="container">
      <GuestCheckoutPanel :rows="rows" :api-base="apiUrl('')" :ready="ready" :v1-rail="v1"
        :sync-cart="v1 ? refreshGuestCart : undefined"
        :signed-in="connected" :handoff="handoff" :remaining-count="guestBasket.length" :transferring="transferring" :transfer-error="transferError"
        @purchased="purchased" @restored="syncGuestBasket" @reviewed="reviewed" @transfer="transfer"
        @login="router.push({name:'login',query:{redirect:'/checkout'}})" @back="leave('cart')" @browse="leave('catalog')"/>
    </div>
  </main>
</template>
