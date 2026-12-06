<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount, nextTick } from 'vue';
import { RouterLink } from 'vue-router';
import { Heart, ShoppingCart, Check, LoaderCircle, Eye } from '@lucide/vue';
import type { Product } from '../types';
import { commerce } from '../stores/commerce';
import { actions } from '../runtime/storefront';
import ProductArtworkImage from './common/ProductArtworkImage.vue';
import { busy, remote } from '../services/customer';
import { discountPercent } from '../utils/discountPercent';
import PriceDisplay from './common/PriceDisplay.vue';
import { stockLimit } from '../utils/guestCart';

import QuickPurchaseDialog from './common/QuickPurchaseDialog.vue';
const quickOpen=ref(false), quickTrigger=ref<HTMLButtonElement|null>(null);
function closeQuick(){quickOpen.value=false;void nextTick(()=>quickTrigger.value?.focus({preventScroll:true}));}
const props = defineProps<{ product: Product; loading?: boolean; eager?: boolean; comboImages?: string[] }>();
const emit = defineEmits<{ wish: [id: string] }>();
const favorite = computed(() => commerce.wishlist.includes(props.product.id));
const soldOut = computed(() => stockLimit(props.product)===0);
const discount = computed(() => discountPercent(props.product.price, props.product.oldPrice));
const inCart=computed(()=>commerce.cart.find(i=>i.id===props.product.id)?.qty??0);
const atLimit=computed(()=>inCart.value>=stockLimit(props.product));
const waiting=computed(()=>remote&&busy.value);
const added = ref(false), adding=ref(false);
const isCombo = computed(() => Boolean(props.comboImages && props.comboImages.length > 0));
async function addOne(){
  if(adding.value||waiting.value||props.loading||soldOut.value||atLimit.value)return;
  adding.value=true;
  try{await actions.addToCart(props.product.id,1);}finally{adding.value=false;}
}
let timer: ReturnType<typeof setTimeout> | undefined;
watch(() => commerce.cart.find(i => i.id === props.product.id)?.qty || 0, (qty, previous) => {
  if (qty <= previous) return;
  added.value = true;
  clearTimeout(timer);
  timer = setTimeout(() => (added.value = false), 1000);
});
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <article class="product-card commerce-product-card" :class="{ loading, 'commerce-combo-card':product.category==='combo' }" :aria-busy="loading || adding || undefined">
      <div class="commerce-card-visual">
        <RouterLink class="product-media" :to="{name:'pdp',query:{id:product.id}}" :aria-label="'Xem ' + product.name" :aria-disabled="loading || undefined" @click="loading && $event.preventDefault()">
          <span v-if="loading" class="skeleton-row" aria-hidden="true"></span>
          <template v-if="isCombo">
            <div class="combo-media-grid">
              <img
                v-for="(imgSrc, idx) in props.comboImages"
                :key="idx"
                class="combo-thumb-img"
                :src="imgSrc"
                :alt="product.name + ' thành phần ' + (idx+1)"
                :loading="idx===0&&eager?'eager':'lazy'"
              />
            </div>
          </template>
          <template v-else>
            <ProductArtworkImage class="product-img" :product="product" :eager="eager"/>
          </template>
        </RouterLink>
      <div class="product-top">
        <span v-if="discount > 0" class="badge badge-sale">−{{ discount }}%</span>
        <span v-else-if="product.isNew" class="badge badge-new">Mới</span>
        <span v-else-if="product.isFeatured" class="badge badge-hot">Nổi bật</span>
        <button type="button" class="wish-btn" :class="{ active: favorite }" :aria-pressed="favorite"
          :aria-label="'Yêu thích ' + product.name" :disabled="loading || waiting" @click="emit('wish', product.id)">
          <Heart :size="19" :fill="favorite ? 'currentColor' : 'none'" aria-hidden="true"/>
        </button>
      </div>
      <span v-if="soldOut || atLimit || inCart" class="commerce218-card-status" :data-sold-out="soldOut" :data-in-cart="!soldOut&&!atLimit&&inCart>0">{{soldOut?'Hết hàng':atLimit?'Đã đạt giới hạn':inCart+' trong giỏ'}}</span>
      <button ref="quickTrigger" type="button" class="commerce219-quick-trigger" :disabled="loading || waiting" :aria-label="'Mua nhanh '+product.name" aria-haspopup="dialog" title="Mua nhanh" @click="quickOpen=true"><Eye :size="19" aria-hidden="true"/></button>
    </div>
    <div class="commerce-card-copy">
      <RouterLink class="product-title" :to="{name:'pdp',query:{id:product.id}}" :title="product.name" :aria-disabled="loading || undefined" @click="loading && $event.preventDefault()">{{ product.name }}</RouterLink>
    </div>
    <div class="product-bottom">
      <PriceDisplay :price="product.price" :old-price="product.oldPrice"/>
      <button type="button" class="cart-add-btn" :class="{ added }" :aria-label="'Thêm ' + product.name + ' vào giỏ'"
        :title="soldOut?'Hết hàng':atLimit?'Đã đạt giới hạn':'Thêm vào giỏ'" :disabled="soldOut || atLimit || loading || waiting || adding" :aria-busy="adding || undefined" @click="addOne">
        <LoaderCircle v-if="adding" class="commerce214-spinner" :size="19" aria-hidden="true"/>
        <Check v-else-if="added" :size="17" aria-hidden="true"/>
        <ShoppingCart v-else :size="19" aria-hidden="true"/>
        <span class="add-caption" aria-live="polite">{{ adding ? 'Đang thêm' : added ? 'Đã thêm' : soldOut ? 'Hết hàng' : atLimit ? 'Đã đủ' : 'Thêm' }}</span>
      </button>
    </div>
    <QuickPurchaseDialog v-if="quickOpen" :product="product" @close="closeQuick"/>
  </article>
</template>
