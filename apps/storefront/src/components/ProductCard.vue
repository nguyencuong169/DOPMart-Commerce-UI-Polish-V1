<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount } from 'vue';
import { RouterLink } from 'vue-router';
import { Heart, ShoppingCart, Check, LoaderCircle } from '@lucide/vue';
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
const compactName = computed(() => props.product.unit
  ? props.product.name.replace(/\s+\d+(?:[.,]\d+)?\s*(?:ml|l|kg|g|cái)$/i, '')
  : props.product.name);
const emit = defineEmits<{ wish: [id: string] }>();
const favorite = computed(() => commerce.wishlist.includes(props.product.id));
const soldOut = computed(() => stockLimit(props.product)===0);
const discount = computed(() => discountPercent(props.product.price, props.product.oldPrice));
const inCart=computed(()=>commerce.cart.find(i=>i.id===props.product.id)?.qty??0);
const atLimit=computed(()=>inCart.value>=stockLimit(props.product));
const waiting=computed(()=>remote&&busy.value);
const adding=ref(false);
const {confirmed:showAdded,confirm,clear}=useTransientConfirmation(1000);
const wishing=computed(()=>wishlistPending.value===props.product.id);
const {confirmed:heartPop,confirm:popHeart,clear:resetHeart}=useTransientConfirmation(300);
let requestedWish: string | undefined;
function requestWish(){
  requestedWish = favorite.value ? undefined : props.product.id;
  emit('wish', props.product.id);
}
watch([favorite, wishing], ([saved, pending]) => {
  if (pending) return;
  if (saved && requestedWish === props.product.id) popHeart();
  else resetHeart();
  requestedWish = undefined;
});
let alive=true;
watch(()=>props.product.id,()=>{ clear(); resetHeart(); requestedWish=undefined; });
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
        <button type="button" class="wish-btn" :class="{ active: favorite, 'wish-pop': heartPop }" :aria-pressed="favorite"
          :aria-label="'Yêu thích ' + product.name" :disabled="loading || waiting || wishlistPending!==null" :aria-busy="wishing || undefined" @click="requestWish">
          <LoaderCircle v-if="wishing" class="commerce214-spinner" :size="19" aria-hidden="true"/><Heart v-else :size="19" :fill="favorite ? 'currentColor' : 'none'" aria-hidden="true"/>
        </button>
      </div>
      <div v-if="soldOut && !loading" class="commerce-stock-ribbon"><strong>DOP Mart · Out of stock</strong><span>Nhắn DOP để yêu cầu nhập hàng</span></div>
      <span v-if="!soldOut && (atLimit || inCart)" class="commerce218-card-status" :data-sold-out="soldOut" :data-in-cart="!soldOut&&!atLimit&&inCart>0">{{soldOut?'Hết hàng':atLimit?'Đã đạt giới hạn':inCart+' trong giỏ'}}</span>
    </div>
    <div class="commerce-card-copy">
      <RouterLink class="product-title" :to="{name:'pdp',query:{id:product.id}}" :title="product.name" :aria-label="product.name" :aria-disabled="loading || undefined" @click="loading && $event.preventDefault()">{{ compactName }}<span class="card-size-suffix">{{ product.name.slice(compactName.length) }}</span></RouterLink>
      <small v-if="product.unit" class="card-unit" :title="product.unit">{{ product.unit }}</small>
    </div>
    <div class="product-bottom">
      <PriceDisplay :price="product.price" :old-price="product.oldPrice"/>
      <button type="button" class="cart-add-btn" :class="{ added: showAdded }" :aria-label="'Thêm ' + product.name + ' vào giỏ'"
        :title="soldOut?'Hết hàng':atLimit?'Đã đạt giới hạn':'Thêm vào giỏ'" :disabled="soldOut || atLimit || loading || waiting || adding" :aria-busy="adding || undefined" @click="addOne">
        <LoaderCircle v-if="adding" class="commerce214-spinner" :size="19" aria-hidden="true"/>
        <Check v-else-if="showAdded" :size="17" aria-hidden="true"/>
        <ShoppingCart v-else :size="19" aria-hidden="true"/>
        <span class="commerce27-sr-only" aria-live="polite">{{ adding ? 'Đang thêm' : showAdded ? 'Đã thêm' : soldOut ? 'Hết hàng' : atLimit ? 'Đã đủ' : 'Thêm' }}</span>
      </button>
    </div>
  </article>
</template>
