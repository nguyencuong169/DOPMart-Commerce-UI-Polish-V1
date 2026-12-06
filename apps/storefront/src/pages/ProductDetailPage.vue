<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { ArrowRight, ChevronRight, Clock3, Heart, PackageCheck, ShoppingCart, Truck, Plus, Check } from '@lucide/vue';
import * as customer from '../services/customer';
import { actions } from '../runtime/storefront';
import { commerce } from '../stores/commerce';
import { products, categories, loadProducts, loadCategories } from '../stores/catalog';
import { catalogService } from '../services/catalog';
import ProductArtworkImage from '../components/common/ProductArtworkImage.vue';
import { discountPercent } from '../utils/discountPercent';
import { formatMoney } from '../utils/formatMoney';
import ProductGrid from '../components/ProductGrid.vue';
import SectionHeader from '../components/common/SectionHeader.vue';
import QuantitySelector from '../components/common/QuantitySelector.vue';
import { discovery, recordProductView, clearViewed } from '../stores/discovery';
import { recommendations, resolveRecent } from '../utils/recommendations';
import DiscoveryShelf from '../components/common/DiscoveryShelf.vue';
import type { Product } from '../types';

const route=useRoute();
const currentProduct = ref<Product | null>(null);
const p = computed(() => currentProduct.value);
const loading = ref(true), loadError=ref(false), qty=ref(1), pending=ref(false), added=ref(false);
const activeTab=ref<'details'|'reviews'>('details');
const cat=computed(()=> categories.find(c=>c.id===p.value?.category));
const favorite=computed(()=> !!p.value && commerce.wishlist.includes(p.value.id));
const inCart=computed(()=>commerce.cart.find(i=>i.id===p.value?.id)?.qty||0);
const maxQty=computed(()=>Math.max(0,Math.min(99,p.value?.inventory?.quantity??99)-inCart.value));
const soldOut=computed(()=>p.value?.inventory?.quantity===0);
const busy=computed(()=>pending.value || customer.busy.value);
const discount=computed(()=>p.value ? discountPercent(p.value.price,p.value.oldPrice) : 0);
const companion=computed(()=>p.value?recommendations(products,{mode:'pair',anchor:[p.value],cart:commerce.cart,limit:1})[0]:undefined);
const related=computed(()=>p.value?recommendations(products,{mode:'related',anchor:[p.value],cart:commerce.cart,exclude:companion.value?[companion.value.id]:[],limit:4}):[]);
const recentlyViewed=computed(()=>resolveRecent(products,discovery.viewed,p.value?.id,4));
const details=computed(()=>p.value ? [
  ['Thương hiệu',p.value.brand],['Quy cách',p.value.unit],['Xuất xứ',p.value.origin],['Hạn sử dụng',p.value.shelfLife],
  ['Năng lượng',p.value.calories],['Đường',p.value.sugar],['Natri',p.value.sodium],['Protein',p.value.protein]
].filter(([,value])=>value?.trim()) : []);
let requestId=0;
async function loadProduct(){
  const seq=++requestId;
  loading.value=true;loadError.value=false;currentProduct.value=null;
  qty.value=1;added.value=false;activeTab.value='details';
  const id=typeof route.query.id==='string'?route.query.id:'';
  if(!id){loading.value=false;return;}
  try {
    const result=await catalogService.detail(id);
    if(seq===requestId){currentProduct.value=result;if(result){if(!products.some(p=>p.id===result.id))products.push(result);recordProductView(result.id);}}
  } catch { if(seq===requestId)loadError.value=true; }
  finally {if(seq===requestId)loading.value=false;}
}
watch(()=>route.query.id,loadProduct,{immediate:true});
onBeforeUnmount(()=>{requestId++;});
watch(maxQty,max=>{qty.value=Math.max(1,Math.min(qty.value,max));});
watch(qty,()=>{added.value=false;});
async function addProduct(buy=false){
  const product=p.value;
  if(!product || busy.value || maxQty.value===0)return;
  pending.value=true;
  try {
    if(await actions.addToCart(product.id,qty.value)){
      if(buy){actions.selectOnlyCartItem(product.id);actions.proceedToCheckout();}
      else added.value=true;
    }
  } finally {pending.value=false;}
}
async function addBundle(){
  const product=p.value, other=companion.value;
  if(!product||!other||busy.value||maxQty.value===0)return;
  pending.value=true;
  try{
    if(await actions.addToCart(product.id,1)){
      if(await actions.addToCart(other.id,1))actions.showToast('Đã thêm cả hai sản phẩm vào giỏ');
      else actions.showToast('Đã thêm '+product.name+'; sản phẩm mua cùng chưa được thêm');
    }
  }finally{pending.value=false;}
}
void loadProducts();void loadCategories();
</script>
<template>
  <main id="pdp-view" class="pdp-view active purchase-page pdp25" :class="{'has-purchase-rail':p}">
    <div class="container">
      <nav class="purchase-breadcrumb" aria-label="Đường dẫn">
        <RouterLink to="/">Trang chủ</RouterLink><ChevronRight :size="14" aria-hidden="true"/>
        <RouterLink to="/products">Sản phẩm</RouterLink>
        <template v-if="cat"><ChevronRight :size="14" aria-hidden="true"/><RouterLink :to="{name:'catalog',query:{category:cat.id}}">{{cat.name}}</RouterLink></template>
      </nav>
      <div v-if="loading" class="pdp25-hero" aria-busy="true" aria-label="Đang tải sản phẩm">
        <div class="pdp25-stage commerce27-placeholder"></div><div class="pdp25-info"><div v-for="n in 5" :key="n" class="purchase-skeleton-line commerce27-placeholder"></div></div>
      </div>
      <template v-else-if="p">
        <div class="pdp25-hero">
          <div class="pdp25-stage">
            <span v-if="discount>0" class="pdp25-sale">−{{discount}}%</span><span v-else-if="p.isNew" class="pdp25-new">Mới</span>
            <ProductArtworkImage :product="p" priority/>
          </div>
          <div class="pdp25-info">
            <div class="pdp25-meta"><span v-if="p.brand">{{p.brand}}</span><span v-if="p.inventory" class="pdp25-stock" :class="{'out':soldOut}">{{ soldOut ? 'Hết hàng' : 'Còn hàng' }}</span></div>
            <h1>{{p.name}}</h1>
            <p v-if="p.unit || p.origin" class="pdp25-unit">{{[p.unit,p.origin].filter(Boolean).join(' · ')}}</p>
            <div class="pdp25-prices"><strong>{{formatMoney(p.price)}}</strong><del v-if="p.oldPrice && p.oldPrice>p.price">{{formatMoney(p.oldPrice)}}</del></div>
            <p v-if="discount>0" class="pdp25-saving">Tiết kiệm {{formatMoney(p.oldPrice!-p.price)}} / sản phẩm</p>
            <p class="pdp25-desc">{{p.desc || 'Thông tin chi tiết đang được cập nhật.'}}</p>
            <div class="pdp25-quantity-row">
              <span>Số lượng</span><QuantitySelector v-model="qty" :max="maxQty" :disabled="busy || !maxQty"/>
              <small v-if="p.inventory && maxQty>0">{{maxQty}} có thể thêm</small>
            </div>
            <p v-if="!maxQty" class="pdp25-unavailable">{{soldOut?'Sản phẩm hiện đã hết hàng.':'Bạn đã đạt số lượng có thể thêm vào giỏ.'}} <RouterLink v-if="inCart" to="/cart">Xem giỏ hàng</RouterLink></p>
            <div class="pdp25-subtotal"><span>Tạm tính</span><strong>{{formatMoney(p.price*qty)}}</strong></div>
            <div class="pdp25-actions purchase-mobile-rail">
              <button type="button" class="purchase-btn purchase-btn-outline" :disabled="busy || !maxQty" @click="addProduct()"><Check v-if="added" :size="19" aria-hidden="true"/><ShoppingCart v-else :size="19" aria-hidden="true"/>{{added?'Đã thêm':'Thêm vào giỏ'}}</button>
              <button type="button" class="purchase-btn purchase-btn-primary" :disabled="busy || !maxQty" @click="addProduct(true)">Mua ngay <ArrowRight :size="18" aria-hidden="true"/></button>
              <button type="button" class="purchase-btn pdp25-favorite" :aria-pressed="favorite" :aria-label="'Yêu thích '+p.name" :disabled="busy" @click="actions.toggleWish(p.id)"><Heart :size="21" :fill="favorite?'currentColor':'none'" aria-hidden="true"/></button>
            </div>
            <div class="pdp25-benefits">
              <div><Truck :size="22" aria-hidden="true"/><span><strong>Giao tận văn phòng</strong><small>Phí giao hàng tại thanh toán</small></span></div>
              <div><PackageCheck :size="22" aria-hidden="true"/><span><strong>Quy cách rõ ràng</strong><small>Kiểm tra thông tin trước khi mua</small></span></div>
              <div><Clock3 :size="22" aria-hidden="true"/><span><strong>Giờ phục vụ</strong><small>8:30 – 17:30</small></span></div>
            </div>
          </div>
        </div>

        <section v-if="companion" class="purchase-panel pdp25-bundle" aria-labelledby="bundle-heading">
          <div class="purchase-panel-heading"><h2 id="bundle-heading">Gợi ý mua cùng</h2><p>Thêm món yêu thích cho giờ nghỉ.</p></div>
          <div class="pdp25-bundle-grid">
            <div class="pdp25-bundle-item"><ProductArtworkImage :product="p"/><div><strong>{{p.name}}</strong><small>{{formatMoney(p.price)}}</small></div></div>
            <Plus :size="20" class="pdp25-plus" aria-hidden="true"/>
            <button type="button" class="pdp25-bundle-item" @click="actions.openDetail(companion.id)"><ProductArtworkImage :product="companion"/><div><strong>{{companion.name}}</strong><small>{{formatMoney(companion.price)}}</small></div></button>
            <div class="pdp25-bundle-total"><span>Tổng giá hai sản phẩm</span><strong>{{formatMoney(p.price+companion.price)}}</strong><button type="button" :disabled="busy || !maxQty" class="purchase-btn purchase-btn-primary" @click="addBundle">Thêm cả hai <Plus :size="16" aria-hidden="true"/></button></div>
          </div>
        </section>

        <section class="purchase-panel pdp25-details" aria-labelledby="details-heading">
          <div class="purchase-panel-heading"><h2 id="details-heading">Thông tin sản phẩm</h2></div>
          <div class="pdp25-tabs" role="group" aria-label="Nội dung sản phẩm">
            <button type="button" :aria-pressed="activeTab==='details'" @click="activeTab='details'">Chi tiết sản phẩm</button>
            <button type="button" :aria-pressed="activeTab==='reviews'" @click="activeTab='reviews'">Đánh giá</button>
          </div>
          <div v-if="activeTab==='details'" class="pdp25-detail-grid">
            <div><h3>Mô tả</h3><p>{{p.desc || 'Thông tin đang được cập nhật.'}}</p></div>
            <dl v-if="details.length"><div v-for="[label,value] in details" :key="label"><dt>{{label}}</dt><dd>{{value}}</dd></div></dl>
          </div>
          <p v-else class="purchase-muted">Chưa có đánh giá được xác thực cho sản phẩm này.</p>
        </section>
        <section v-if="related.length" class="pdp25-related" aria-label="Sản phẩm liên quan">
          <SectionHeader title="Có thể bạn cũng thích" actionLabel="Xem tất cả →" @action="actions.openCatalogCategory(p.category)"/>
          <div class="product-grid"><ProductGrid :items="related" @wish="actions.toggleWish"/></div>
        </section>
      </template>
      <div v-else class="purchase-empty purchase-panel" role="status">
        <PackageCheck :size="42" aria-hidden="true"/><h1>{{loadError?'Chưa tải được sản phẩm':'Không tìm thấy sản phẩm'}}</h1>
        <button v-if="loadError" type="button" class="purchase-btn purchase-btn-outline" @click="loadProduct">Thử lại</button>
        <RouterLink to="/products" class="purchase-btn purchase-btn-primary">Khám phá cửa hàng <ArrowRight :size="17" aria-hidden="true"/></RouterLink>
      </div>
      <DiscoveryShelf v-if="p" :items="recentlyViewed" title="Sản phẩm đã xem gần đây" description="Quay lại các món bạn vừa khám phá." kind="recent" clearable @clear="clearViewed"/>
    </div>
  </main>
</template>
