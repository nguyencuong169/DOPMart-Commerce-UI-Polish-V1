<script setup lang="ts">
import { computed, ref, watch, reactive } from 'vue';
import {remote} from '../services/customer';
import { actions, checkoutDefaults } from '../runtime/storefront';
import { commerce, checkoutState } from '../stores/commerce';
import { products, categories, loadProducts, loadCategories } from '../stores/catalog';
import { catalogService } from '../services/catalog';
import { makeProductSvgDataUrl } from '../utils/productArtwork';
import { formatMoney } from '../utils/formatMoney';
import ProductGrid from '../components/ProductGrid.vue';
import SectionHeader from '../components/common/SectionHeader.vue';
import type { Product } from '../types';
const emptyProduct: Product = { id:'', name:'', price:0, oldPrice:null, category:'', artType:'', badge:'', desc:'', unit:'', brand:'', origin:'', shelfLife:'', calories:'', sugar:'', sodium:'', protein:'', isNew:false, isFeatured:false };
const currentProduct = ref<Product | null>(null);
const p = computed(()=>currentProduct.value ?? emptyProduct);
const cat = computed(()=>{
  const c = categories.find(x=>x.id===p.value.category);
  return c ?? {id:p.value.category,name:p.value.category};
});
const fav = computed(()=>commerce.wishlist.includes(p.value.id));
const thumbs = computed(()=>[p.value.artType].filter(Boolean));
const soldOut=computed(()=>p.value.inventory?.quantity===0);
async function buyNow(){if(await actions.addToCart(p.value.id,pdpQty.value))actions.switchView("checkout");}
const companion = computed(()=>products.find(x=>x.id!==p.value.id && ['snacks','drinks'].includes(x.category)) ?? emptyProduct);
const bundleTotal = computed(()=> p.value.price + companion.value.price);
const related = computed(()=>products.filter(x=>x.id!==p.value.id && x.category===p.value.category).slice(0,4));
const loading=ref(true);
let requestId=0;
async function loadProduct(){
  const seq=++requestId;
  loading.value=true;
  if(!checkoutState.productId){loading.value=false;return; }
  currentProduct.value=null;
  try{
    const result=await catalogService.detail(checkoutState.productId);
    if(seq===requestId) currentProduct.value=result;
  }catch(e){
    console.error('loadProduct',e);
    if(seq===requestId)currentProduct.value = null;
  } finally {if(seq===requestId)loading.value=false;}
}
watch(()=>checkoutState.productId,async()=>{activePdpThumb.value=0;activePdpTab.value='desc';pdpQty.value=1;await loadProduct();});
import QuantitySelector from '../components/common/QuantitySelector.vue';
const activePdpThumb=ref(0), activePdpTab=ref('desc'), pdpQty=ref(1);
void loadProduct();
loadProducts(); loadCategories();
</script>
<template>
<section v-if="currentProduct" class="pdp-view active" id="pdp-view"><div class="container">
        <div class="pdp-breadcrumb">
          <button @click="actions.switchView('storefront')">Trang chủ</button>
          <span>›</span>
          <button @click="actions.openCatalogCategory(cat.id)">{{ cat.name }}</button>
          <span>›</span>
          <strong style="color: var(--text-main);">{{ p.name }}</strong>
        </div>

        <div class="pdp-main-card">
          <!-- Left Gallery -->
          <div class="pdp-gallery">
            <div v-if="thumbs.length>1" class="pdp-thumbs-col">
              <template v-for="(art, idx) in thumbs" :key="idx">
                <button :class="`pdp-thumb-btn ${activePdpThumb === idx ? 'active' : ''}`" @click="activePdpThumb=idx; ">
                  <img :src="`${makeProductSvgDataUrl(art)}`" :alt="`${p.name}`" style="max-height: 54px; width: auto;" />
                </button>
              </template>
            </div>

            <div class="pdp-stage">
              <span v-if="p.badge" :class="`${p.badge && p.badge.startsWith('-') ? 'pill-sale' : 'pill-new'}`" style="position: absolute; top: 16px; left: 16px;">{{ p.badge }}</span>
              <img :src="`${makeProductSvgDataUrl(thumbs[activePdpThumb])}`" :alt="`${p.name}`" :style="`transform: ${activePdpThumb === 1 ? 'scale(1.06) rotate(-4deg)' : activePdpThumb === 2 ? 'scale(0.95) rotate(4deg)' : 'none'};`" />
            </div>
          </div>

          <!-- Right Info & Actions -->
          <div>
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <span style="font-size: 12px; font-weight: 700; color: var(--primary); background: var(--primary-soft); padding: 3px 10px; border-radius: 999px;">{{ p.brand }}</span>
              <span v-if="p.inventory" class="product-stock" :class="{soldOut}">● {{soldOut ? 'Hết hàng' : 'Còn hàng'}}</span>
            </div>

            <h1 style="font-size: 26px; font-weight: 800; line-height: 1.25; margin-top: 8px;">{{ p.name }}</h1>
            <div style="font-size: 13px; color: var(--text-muted); margin-top: 4px;">Quy cách: <strong>{{ p.unit }}</strong> • Xuất xứ: {{ p.origin }}</div>

            <div style="display: flex; align-items: baseline; gap: 12px; margin-top: 14px;">
              <span style="font-family: 'Be Vietnam Pro', 'Inter', sans-serif; font-size: 28px; font-weight: 800; color: var(--primary);">{{ formatMoney(p.price) }}</span>
              <template v-if="p.oldPrice && p.oldPrice>p.price"><span style="font-size: 15px; color: var(--text-muted); text-decoration: line-through;">{{ formatMoney(p.oldPrice) }}</span></template>
            </div>

            <p style="font-size: 14px; color: var(--text-muted); line-height: 1.55; margin-top: 12px;">{{ p.desc }}</p>

            <!-- Quantity, Add to Cart, Buy Now, Wishlist -->
            <div class="pdp-cta-row">
              <QuantitySelector class="comp-stepper" v-model="pdpQty" :max="p.inventory?.quantity || 99"/>

              <button class="btn-add-outline-pill" :disabled="soldOut" @click="actions.addToCart(p.id, pdpQty)">
                Thêm vào giỏ
              </button>

              <button class="pdp-cta-primary-pill" :disabled="soldOut" @click="buyNow">
                Mua ngay →
              </button>

              <button :class="`comp-wish-square ${fav ? 'active' : ''}`" @click="actions.toggleWish(p.id)" title="Yêu thích">
                {{ fav ? '♥' : '♡' }}
              </button>
            </div>

            <!-- Nutrition Quick Pills -->
            <div class="pdp-nutrition-grid">
              <div class="pdp-nutri-pill">
                <div style="font-size: 11px; color: var(--text-muted);">Năng lượng</div>
                <div style="font-size: 13px; font-weight: 700; margin-top: 2px;">{{ p.calories }}</div>
              </div>
              <div class="pdp-nutri-pill">
                <div style="font-size: 11px; color: var(--text-muted);">Đường</div>
                <div style="font-size: 13px; font-weight: 700; margin-top: 2px;">{{ p.sugar }}</div>
              </div>
              <div class="pdp-nutri-pill">
                <div style="font-size: 11px; color: var(--text-muted);">Natri</div>
                <div style="font-size: 13px; font-weight: 700; margin-top: 2px;">{{ p.sodium }}</div>
              </div>
              <div class="pdp-nutri-pill">
                <div style="font-size: 11px; color: var(--text-muted);">Hạn sử dụng</div>
                <div style="font-size: 13px; font-weight: 700; margin-top: 2px;">{{ p.shelfLife || 'Xem bao bì' }}</div>
              </div>
            </div>

            <!-- Trust Perks -->
            <div class="pdp-perks-strip">
              <div class="pdp-perk-cell">
                <span class="pdp-perk-badge">⚡</span>
                <div><strong>Giao tận văn phòng</strong><div style="color:var(--text-muted);">Xem phí tại checkout</div></div>
              </div>
              <div class="pdp-perk-cell">
                <span class="pdp-perk-badge">✅</span>
                <div><strong>Thông tin sản phẩm</strong><div style="color:var(--text-muted);">Quy cách rõ ràng</div></div>
              </div>
              <div class="pdp-perk-cell">
                <span class="pdp-perk-badge">🔄</span>
                <div><strong>Giờ phục vụ</strong><div style="color:var(--text-muted);">8:30 – 17:30</div></div>
              </div>
            </div>
          </div>
        </div>

        <!-- Frequently Bought Together Bundle -->
        <div v-if="companion.id" class="pdp-bundle-card">
          <div style="font-size: 16px; font-weight: 800; margin-bottom: 12px;">Gợi ý mua cùng</div>
          <div class="pdp-bundle-row">
            <div class="pdp-bundle-cards-wrap">
              <div class="pdp-bundle-card-slot">
                <div class="product-card" style="cursor: default;">
                  <div class="product-media" style="height: 86px;"><img class="product-img" style="max-height: 76px;" :src="`${makeProductSvgDataUrl(p.artType)}`" :alt="`${p.name}`" /></div>
                  <div class="product-title">{{ p.name }}</div>
                  <div class="price-now">{{ formatMoney(p.price) }}</div>
                </div>
              </div>
              <span class="pdp-bundle-plus">+</span>
              <div class="pdp-bundle-card-slot">
                <div class="product-card" @click="actions.openDetail(companion.id)">
                  <div class="product-media" style="height: 86px;"><img class="product-img" style="max-height: 76px;" :src="`${makeProductSvgDataUrl(companion.artType)}`" :alt="`${companion.name}`" /></div>
                  <div class="product-title">{{ companion.name }}</div>
                  <div class="price-now">{{ formatMoney(companion.price) }}</div>
                </div>
              </div>
            </div>

            <div style="min-width: 210px;">
              <div style="font-size: 12.5px; color: var(--text-muted);">Tổng giá combo ưu đãi:</div>
              <div style="display: flex; align-items: baseline; gap: 8px; margin: 4px 0 10px;">
                <span style="font-family: 'Be Vietnam Pro', 'Inter', sans-serif; font-size: 22px; font-weight: 800; color: var(--primary);">{{ formatMoney(bundleTotal) }}</span>
                <span class="price-was">{{ formatMoney(p.price + companion.price) }}</span>
              </div>
              <button class="btn-pill-primary" style="width: 100%;" @click="actions.addToCart(p.id, 1); actions.addToCart(companion.id, 1);">
                Thêm cả combo vào giỏ
              </button>
            </div>
          </div>
        </div>

        <!-- Tabs: Description / Details / Reviews -->
        <div class="pdp-tabs-card">
          <div class="pdp-tab-bar">
            <button :class="`pdp-tab-btn ${activePdpTab === 'desc' ? 'active' : ''}`" @click="activePdpTab='desc'; ">Mô tả sản phẩm</button>
            <button :class="`pdp-tab-btn ${activePdpTab === 'info' ? 'active' : ''}`" @click="activePdpTab='info'; ">Thông tin chi tiết</button>
            <button :class="`pdp-tab-btn ${activePdpTab === 'reviews' ? 'active' : ''}`" @click="activePdpTab='reviews'; ">Đánh giá</button>
          </div>
          <template v-if="activePdpTab === 'desc'">
            <p style="font-size: 14px; color: var(--text-main); line-height: 1.65;">{{ p.desc }}</p>
          </template><template v-else-if="activePdpTab === 'info'">
            <div style="display: grid; gap: 8px; font-size: 13.5px;">
              <div><strong>Thương hiệu:</strong> {{ p.brand }}</div>
              <div><strong>Quy cách đóng gói:</strong> {{ p.unit }}</div>
              <div><strong>Xuất xứ:</strong> {{ p.origin }}</div>
              <div><strong>Hạn sử dụng:</strong> {{ p.shelfLife }}</div>
            </div>
          </template><template v-else>
            <div style="display: flex; flex-direction: column; gap: 10px; font-size: 13.5px;">
              <p>Chưa có đánh giá được xác thực cho sản phẩm này.</p>
            </div>
          </template>
        </div>

        <!-- Related Products -->
        <section class="section-block">
          <SectionHeader
            title="Có thể bạn cũng thích"
            actionLabel="Xem tất cả →"
            @action="actions.switchView('catalog')"
          />
          <div class="product-grid"><ProductGrid :items="related" @open="actions.openDetail" @wish="actions.toggleWish" @add="actions.addToCart" /></div>
        </section></div></section>
<section v-else id="pdp-view" class="container commerce-load-error" :aria-busy="loading"><p>{{loading?'Đang tải sản phẩm…':'Không tìm thấy sản phẩm.'}}</p><button @click="actions.openCatalogCategory('all')">Xem tất cả sản phẩm</button></section>
</template>
