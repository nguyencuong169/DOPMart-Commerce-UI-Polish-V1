<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import CheckoutPage from './CheckoutPage.vue';
import GuestCheckoutPanel from '../components/checkout/GuestCheckoutPanel.vue';
import { connected,sessionReady, apiUrl } from '../services/customer';
import { imageForSaleUnit, resolveProductImageUrl } from '../utils/productArtwork';
import { commerce } from '../stores/commerce';
import { readGuestAttempt, subtractGuestOrder, type GuestLine } from '../utils/guestCheckout';
import { readGuestCart, writeGuestCart } from '../utils/guestCart';
import { products, hasCatalogSnapshot, error as catalogError } from '../stores/catalog';
const router=useRouter();
const v1 = __STOREFRONT_DESIGN__ === 'v1';
const rows=computed(()=>commerce.cart.filter(row=>row.checked!==false).map(row=>{
  const productId=row.productId||row.id.split(':')[0],unitId=row.unitId||'';
  const product=products.find(p=>p.id===productId)??row.product,unit=product?.units?.find(u=>u.id===unitId);
  return { productId,unitId,quantity:row.qty,name:product?.name??productId,unitPrice:unit?.price??row.unitPrice??product?.price??0,
    unitName:unit?.name??row.unitName,partner:Boolean(product?.partnerStoreId||product?.partnerStore),
    image:resolveProductImageUrl(product?imageForSaleUnit(product,unit):null) };
}));
const ready=computed(()=>sessionReady.value&&(!commerce.cart.length||hasCatalogSnapshot.value||Boolean(catalogError.value)));
function purchased(lines:GuestLine[]){
  if(connected.value)return; // Never alter a newly signed-in account's cart.
  const remaining=subtractGuestOrder(readGuestCart(localStorage),lines);
  writeGuestCart(localStorage,remaining);commerce.cart=remaining;
}
const resumeGuest=Boolean(readGuestAttempt(sessionStorage));
</script>
<template>
  <CheckoutPage v-if="connected && !resumeGuest" />
  <main v-else class="guest-checkout-page">
    <div class="container">
      <GuestCheckoutPanel :rows="rows" :api-base="apiUrl('')" :ready="ready" :v1-rail="v1" @purchased="purchased"
        @login="router.push({name:'login',query:{redirect:'/checkout'}})" @back="router.push({name:'cart'})" @browse="router.push({name:'catalog'})"/>
    </div>
  </main>
</template>
