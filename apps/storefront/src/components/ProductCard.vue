<script setup lang="ts">
import { shoppingMode, myGroupMember, canAddGroup } from '../stores/groupShopping';
import { computed, ref, watch, onBeforeUnmount } from 'vue';
import { RouterLink } from 'vue-router';
import { Heart, ShoppingCart, Check, LoaderCircle, WifiOff } from '@lucide/vue';
import type { Product } from '../types';
import { commerce, wishlistPending } from '../stores/commerce';
import { useTransientConfirmation } from '../composables/useTransientConfirmation';
import { actions } from '../runtime/storefront';
import ProductArtworkImage from './common/ProductArtworkImage.vue';
import { busy, remote } from '../services/customer';
import { discountPercent } from '../utils/discountPercent';
import PriceDisplay from './common/PriceDisplay.vue';
import { stockLimit } from '../utils/guestCart';

import { comboComponents } from '../stores/catalog';
import ComboArtwork from './common/ComboArtwork.vue';
const props = defineProps<{ product: Product; loading?: boolean; eager?: boolean }>();
const emit = defineEmits<{ wish: [id: string] }>();
const favorite = computed(() => commerce.wishlist.includes(props.product.id));
const soldOut = computed(() => stockLimit(props.product)===0);
const discount = computed(() => discountPercent(props.product.price, props.product.oldPrice));
const inCart=computed(()=>(shoppingMode.value==='group'?myGroupMember.value?.items.find(i=>i.productId===props.product.id)?.quantity:commerce.cart.find(i=>i.id===props.product.id)?.qty)??0);
const atLimit=computed(()=>inCart.value>=stockLimit(props.product));
const waiting=computed(()=>remote&&busy.value);
const adding=ref(false);
const {confirmed:showAdded,confirm,clear}=useTransientConfirmation();
const wishing=computed(()=>wishlistPending.value===props.product.id);
let alive=true;
watch(()=>props.product.id,clear);
const components = computed(()=>comboComponents.value.get(props.product.id)??[]);
async function addOne(){
  if(adding.value||waiting.value||props.loading||soldOut.value||atLimit.value)return;
  const id=props.product.id;clear();adding.value=true;
  try{if(await actions.addToCart(id,1)&&alive&&props.product.id===id)confirm();}
  finally{adding.value=false;}
}
onBeforeUnmount(()=>{alive=false;});
</script>

<template>
  <article class="product-card commerce-product-card" :class="{ loading, 'commerce-combo-card':product.category==='combo', 'commerce-sold-out':soldOut&&!loading }" :aria-busy="loading || adding || wishing || undefined">
      <div class="commerce-card-visual">
        <RouterLink class="product-media" :to="{name:'pdp',query:{id:product.id}}" :aria-label="'Xem ' + product.name" :aria-disabled="loading || undefined" @click="loading && $event.preventDefault()">
          <span v-if="loading" class="skeleton-row" aria-hidden="true"></span>
          <ComboArtwork v-if="components.length" :items="components" :eager="eager"/>
          <ProductArtworkImage v-else class="product-img" :product="product" :eager="eager"/>
        </RouterLink>
      <div class="product-top">
        <span v-if="discount > 0" class="badge badge-sale">−{{ discount }}%</span>
        <span v-else-if="product.isNew" class="badge badge-new">Mới</span>
        <span v-else-if="product.isFeatured" class="badge badge-hot">Nổi bật</span>
        <button type="button" class="wish-btn" :class="{ active: favorite }" :aria-pressed="favorite"
          :aria-label="'Yêu thích ' + product.name" :disabled="loading || waiting || wishlistPending!==null" :aria-busy="wishing || undefined" @click="emit('wish', product.id)">
          <LoaderCircle v-if="wishing" class="commerce214-spinner" :size="19" aria-hidden="true"/><Heart v-else :size="19" :fill="favorite ? 'currentColor' : 'none'" aria-hidden="true"/>
        </button>
      </div>
      <RouterLink v-if="soldOut && !loading" class="commerce-stock-ribbon" :to="{name:'pdp',query:{id:product.id}}" :aria-label="'Hết hàng – xem chi tiết ' + product.name"><strong><WifiOff :size="15" aria-hidden="true"/> Hết hàng</strong><span>Nhắn DOP để yêu cầu nhập hàng</span></RouterLink>
      <span v-if="!loading && !soldOut && (atLimit || inCart)" class="commerce218-card-status" :data-sold-out="soldOut" :data-in-cart="!soldOut&&!atLimit&&inCart>0">{{soldOut?'Hết hàng':atLimit?'Đã đạt giới hạn':inCart+(shoppingMode==='group'?' trong nhóm':' trong giỏ')}}</span>
    </div>
    <div class="commerce-card-copy">
      <RouterLink class="product-title" :to="{name:'pdp',query:{id:product.id}}" :title="product.name" :aria-disabled="loading || undefined" @click="loading && $event.preventDefault()">{{ product.name }}</RouterLink>
    </div>
    <div class="product-bottom">
      <PriceDisplay :price="product.price" :old-price="product.oldPrice"/>
      <button type="button" class="cart-add-btn" :class="{ added: showAdded }" :aria-label="soldOut ? product.name + ' – hết hàng' : atLimit ? product.name + ' – đã đạt giới hạn' : 'Thêm ' + product.name + ' vào giỏ'"
        :title="soldOut?'Hết hàng':atLimit?'Đã đạt giới hạn':(shoppingMode==='group'?'Thêm vào nhóm':'Thêm vào giỏ')" :disabled="soldOut || atLimit || loading || waiting || adding || (shoppingMode==='group'&&!canAddGroup())" :aria-busy="adding || undefined" @click="addOne">
        <LoaderCircle v-if="adding" class="commerce214-spinner" :size="19" aria-hidden="true"/>
        <Check v-else-if="showAdded" :size="17" aria-hidden="true"/>
        <ShoppingCart v-else :size="19" aria-hidden="true"/>
        <span class="add-caption" aria-live="polite">{{ soldOut ? 'Hết hàng' : adding ? 'Đang thêm' : showAdded ? 'Đã thêm' : atLimit ? 'Đã đủ' : 'Thêm' }}</span>
      </button>
    </div>
  </article>
</template>
