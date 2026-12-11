<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount } from 'vue';
import { RouterLink } from 'vue-router';
import { Heart, Plus, Minus, ShoppingCart, Check, LoaderCircle } from '@lucide/vue';
import type { Product } from '../types';
import { commerce, wishlistPending } from '../stores/commerce';
import { useTransientConfirmation } from '../composables/useTransientConfirmation';
import { actions } from '../runtime/storefront';
import ProductPackshot from './common/ProductPackshot.vue';
import { busy, remote } from '../services/customer';
import { discountPercent } from '../utils/discountPercent';
import PriceDisplay from './common/PriceDisplay.vue';
import { stockLimit } from '../utils/guestCart';

import { comboComponents, productDisplayNames } from '../stores/catalog';
import ComboArtwork from './common/ComboArtwork.vue';
const props = defineProps<{ product: Product; loading?: boolean; eager?: boolean }>();
const emit = defineEmits<{ wish: [id: string] }>();
const displayName = computed(() => productDisplayNames.value.get(props.product.id) ?? props.product.name);
const favorite = computed(() => commerce.wishlist.includes(props.product.id));
const soldOut = computed(() => stockLimit(props.product)===0);
const discount = computed(() => discountPercent(props.product.price, props.product.oldPrice));
const inCart=computed(()=>commerce.cart.find(i=>i.id===props.product.id)?.qty??0);
const atLimit=computed(()=>inCart.value>=stockLimit(props.product));
const displayedStock=computed(()=>props.product.inventory?.quantity??0);
const stockCaption=computed(()=>{
  if(displayedStock.value<=0)return 'Hết hàng';
  if(displayedStock.value<=5)return `Còn ${displayedStock.value} sản phẩm`;
  return 'Còn hàng';
});
const waiting=computed(()=>remote&&busy.value);
const adding=ref(false);
const stepping=ref(false);
const {confirmed:showAdded,confirm,clear}=useTransientConfirmation();
const wishing=computed(()=>wishlistPending.value===props.product.id);
let alive=true;
watch(()=>props.product.id,clear);
const components = computed(()=>comboComponents.value.get(props.product.id)??[]);
async function addOne(){
  if(adding.value||stepping.value||waiting.value||props.loading||soldOut.value||atLimit.value)return;
  const id=props.product.id;clear();adding.value=true;
  try{if(await actions.addToCart(id,1)&&alive&&props.product.id===id)confirm();}
  finally{adding.value=false;}
}
async function stepQuantity(delta:number){
  if(stepping.value||adding.value||waiting.value||props.loading)return;
  if(delta>0&&(soldOut.value||atLimit.value))return;
  stepping.value=true;
  try{
    if(inCart.value===0&&delta>0){
      await actions.addToCart(props.product.id,1);
    }else{
      await actions.changeCart(props.product.id,delta);
    }
  }finally{stepping.value=false;}
}
onBeforeUnmount(()=>{alive=false;});
</script>

<template>
  <article class="product-card commerce-product-card" :class="{ loading, 'commerce-combo-card':product.category==='combo', 'commerce-sold-out':soldOut&&!loading }" :aria-busy="loading || adding || stepping || wishing || undefined">
      <div class="commerce-card-visual">
        <div class="product-top">
          <span v-if="discount > 0" class="badge badge-sale">−{{ discount }}%</span>
          <span v-else-if="product.isNew" class="badge badge-new">Mới</span>
          <span v-else-if="product.isFeatured" class="badge badge-hot">Nổi bật</span>
          <span v-else class="badge-spacer" aria-hidden="true"></span>
          <button type="button" class="wish-btn" :class="{ active: favorite }" :aria-pressed="favorite"
            :aria-label="'Yêu thích ' + product.name" :disabled="loading || waiting || wishlistPending!==null" :aria-busy="wishing || undefined" @click="emit('wish', product.id)">
            <LoaderCircle v-if="wishing" class="commerce214-spinner" :size="17" aria-hidden="true"/><Heart v-else :size="17" :fill="favorite ? 'currentColor' : 'none'" aria-hidden="true"/>
          </button>
        </div>
        <RouterLink class="product-media" :to="{name:'pdp',query:{id:product.id}}" :aria-label="'Xem ' + product.name" :aria-disabled="loading || undefined" @click="loading && $event.preventDefault()">
          <span v-if="loading" class="skeleton-row" aria-hidden="true"></span>
          <ComboArtwork v-if="components.length" :items="components" :eager="eager"/>
          <ProductPackshot v-else class="catalog-packshot" :product="product" alt="" :eager="eager"/>
        </RouterLink>
      <div v-if="soldOut && !loading" class="commerce-stock-ribbon"><strong>{{displayedStock>0?"Tạm hết hàng":"DOP Mart · Hết hàng"}}</strong><span>{{displayedStock>0?"Số lượng đang được giữ cho các đơn khác":"Nhắn DOP để yêu cầu nhập hàng"}}</span></div>
    </div>
    <div class="commerce-card-copy">
      <RouterLink class="product-title" :to="{name:'pdp',query:{id:product.id}}" :title="product.name" :aria-label="product.name" :aria-disabled="loading || undefined" @click="loading && $event.preventDefault()">{{ displayName }}</RouterLink>
      <span class="commerce-stock-quantity" :data-low="displayedStock>0&&displayedStock<=5">{{ stockCaption }}</span>
    </div>
    <div class="product-bottom">
      <PriceDisplay :price="product.price" :old-price="product.oldPrice"/>

      <!-- Inline Quantity Stepper (- qty +) when item is already in cart -->
      <div v-if="inCart > 0 && !soldOut" class="card-qty-stepper" role="group" :aria-label="'Số lượng ' + product.name + ' trong giỏ'">
        <button
          type="button"
          class="card-qty-btn"
          :aria-label="inCart === 1 ? 'Xóa ' + product.name + ' khỏi giỏ' : 'Giảm số lượng ' + product.name"
          :disabled="loading || waiting || stepping || adding"
          @click="stepQuantity(-1)"
        >
          <Minus :size="14" aria-hidden="true" />
        </button>
        <span class="card-qty-value" aria-live="polite">{{ inCart }}</span>
        <button
          type="button"
          class="card-qty-btn card-qty-btn--plus"
          :aria-label="'Tăng số lượng ' + product.name"
          :disabled="atLimit || loading || waiting || stepping || adding"
          @click="stepQuantity(1)"
        >
          <Plus :size="14" aria-hidden="true" />
        </button>
      </div>

      <!-- Compact Add Button (+) when item is not yet in cart -->
      <button v-else type="button" class="cart-add-btn" :class="{ added: showAdded }" :aria-label="'Thêm ' + product.name + ' vào giỏ'"
        :title="soldOut?'Hết hàng':atLimit?'Đã đạt giới hạn':'Thêm vào giỏ'" :disabled="soldOut || atLimit || loading || waiting || adding" :aria-busy="adding || undefined" @click="addOne">
        <LoaderCircle v-if="adding" class="commerce214-spinner" :size="17" aria-hidden="true"/>
        <Check v-else-if="showAdded" :size="16" aria-hidden="true"/>
        <Plus v-else class="cart-add-plus-icon" :size="18" aria-hidden="true"/>
        <ShoppingCart class="cart-add-cart-icon" :size="17" aria-hidden="true"/>
        <span class="add-caption" aria-live="polite">{{ adding ? 'Đang thêm' : showAdded ? 'Đã thêm' : soldOut ? 'Hết hàng' : atLimit ? 'Đã đủ' : 'Thêm' }}</span>
      </button>
    </div>
  </article>
</template>
<style scoped>
.commerce-stock-quantity{display:block;margin-top:3px;font-size:12px;line-height:1.35;color:var(--commerce-muted);font-variant-numeric:tabular-nums}
.badge-spacer{flex:1}
.commerce-product-card .product-media > .catalog-packshot {
  width: min(100%, 160px);
  height: auto;
  max-height: 160px;
  align-self: center;
}
@media (max-width: 767px) {
  .commerce-product-card .product-media > .catalog-packshot {
    width: min(100%, 112px);
    max-height: 112px;
  }
}
</style>
