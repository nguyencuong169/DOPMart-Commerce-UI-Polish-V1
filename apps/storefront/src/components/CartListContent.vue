<script setup lang="ts">
import { displayedSellerGroups } from '../utils/v1SellerDisplay';
import { computed, onMounted, ref } from 'vue';
import { Truck, ArrowRight, Tag } from '@lucide/vue';
import type { CartItem } from '../types';
import { products, loadProducts } from '../stores/catalog';
import * as customer from '../services/customer';
import { formatMoney } from '../utils/formatMoney';
import {
  computeVoucherProgress,
  isDopVoucherEligible,
  normalizePromoThresholds,
  type PromoThreshold,
} from '../utils/voucherProgress';
import { imageForSaleUnit } from '../utils/productArtwork';
import CatalogProductArtwork from './common/CatalogProductArtwork.vue';
import SmartCartItemCard, {type SmartCartItemView} from './cart/SmartCartItemCard.vue';
import DopAsyncButton from './common/DopAsyncButton.vue';
import VoucherProgressMeter from './common/VoucherProgressMeter.vue';
import {useCartActionScope} from '../composables/useCartActionScope';
import {actions} from '../runtime/storefront';
import {homeUnitDetailLink} from '../utils/homeSaleUnit';
const v1=__STOREFRONT_DESIGN__==='v1';

const props = defineProps<{ items: CartItem[]; applied: { code: string; amount: number } | null; mutate?: (id:string,delta:number)=>Promise<unknown> }>();
const availablePromos = ref<PromoThreshold[]>([]);
onMounted(async () => {
  void loadProducts();
  try {
    const rows = await customer.request<PromoThreshold[]>('/promotions');
    availablePromos.value = normalizePromoThresholds(rows);
  } catch {
    availablePromos.value = [];
  }
});
const emit = defineEmits<{ change: [id: string, delta: number]; order: []; close: []; gotoShelf: [] }>();

function itemProduct(item: CartItem) {
  const pid = item.productId || item.id.split(':')[0];
  const product = products.find(p => p.id === pid) ?? item.product;
  if (!product) return undefined;
  if (item.unitId) {
    const matched = product.units?.find(u => u.id === item.unitId);
    return { ...product, imagePath: matched ? imageForSaleUnit(product, matched) : null };
  }
  return product;
}

function itemUnitPrice(item: CartItem) {
  if (typeof item.unitPrice === 'number') return item.unitPrice;
  const product = itemProduct(item);
  if (!product) return 0;
  if (item.unitId && product.units?.length) {
    const matched = product.units.find(u => u.id === item.unitId);
    if (matched) return matched.price;
  }
  return product.price;
}

function itemDisplayName(item: CartItem) {
  return itemProduct(item)?.name || item.product?.name || 'Sản phẩm DOP Mart';
}

const total = computed(() =>
  props.items.reduce((sum, it) => sum + itemUnitPrice(it) * it.qty, 0)
);

const showSeller = __STOREFRONT_DESIGN__ !== 'v2';
const itemGroups = computed(() => displayedSellerGroups(props.items, itemProduct, showSeller));
const hasPartner = computed(() => itemGroups.value.some(group => group.storeId));
const hasSelfFulfilled = computed(() => itemGroups.value.some(group => group.selfFulfilled));
const dopSubtotal = computed(() => props.items.filter(item => isDopVoucherEligible(itemProduct(item),item.unitId,itemUnitPrice(item)))
  .reduce((sum,item)=>sum+itemUnitPrice(item)*item.qty,0));
const voucherProgress = computed(() =>
  dopSubtotal.value > 0
    ? computeVoucherProgress(dopSubtotal.value, availablePromos.value)
    : null
);

const cartActions=useCartActionScope();
const rowState=(id:string)=>cartActions.getLineState(id);
function row(item:CartItem):SmartCartItemView {
  const product=itemProduct(item)??{id:item.productId||item.id,name:itemDisplayName(item),price:itemUnitPrice(item),oldPrice:null,category:'',badge:'',isNew:false,isFeatured:false,desc:'',unit:item.unitName||'',brand:'',origin:'',shelfLife:'',calories:'',sugar:'',sodium:'',protein:''};
  return {id:item.id,productId:item.productId||product.id,name:itemDisplayName(item),product,unitId:item.unitId,unitName:item.unitName,
    unitPrice:itemUnitPrice(item),qty:item.qty,optimisticQty:rowState(item.id).optimisticQty,lineTotal:itemUnitPrice(item)*item.qty,
    stock:item.stock,maxLimit:Math.min(99,Math.max(0,item.stock)),checked:item.checked};
}
async function change(id:string,d:number){
  if(!v1){emit('change',id,d);return;}
  const current=props.items.find(item=>item.id===id);
  if(!current||cartActions.pendingCount.value)return;
  const next=Math.max(0,current.qty+d);
  if(next===current.qty||d>0&&next>Math.min(99,current.stock))return;
  await cartActions.runLineMutation(id,{side:d>0?'inc':'dec',confirmedQty:current.qty,nextQty:next,
    work:async()=>{await (props.mutate??actions.changeCart)(id,d);return (props.items.find(item=>item.id===id)?.qty??0)===next;},
    errorMessage:'Chưa cập nhật được số lượng. Kiểm tra lại giỏ và thử lại.'});
}
function placeOrder() { emit('order'); }
</script>
<template>
<div>
  <div v-if="props.items.length" class="cart-list-content">
    <div class="cart-freeship reached">
      <Truck :size="15" aria-hidden="true" />
      <span>{{ hasSelfFulfilled ? 'Quầy tự vận hành giao phần của mình' : 'Miễn phí giao hàng nội bộ văn phòng' }}</span>
    </div>
    <VoucherProgressMeter v-if="v1" :progress="voucherProgress" :applied-code="applied?.code" compact/>
    <div
      v-else-if="voucherProgress"
      class="mini-voucher-progress"
      :class="{ 'is-unlocked': voucherProgress.unlocked }"
      role="status"
    >
      <div class="mini-voucher-head">
        <Tag :size="14" aria-hidden="true" />
        <span>{{ voucherProgress.label }}</span>
      </div>
      <div class="mini-voucher-track" aria-hidden="true">
        <div
          class="mini-voucher-fill"
          :style="{ width: `${voucherProgress.pct}%` }"
        ></div>
      </div>
    </div>
    <div class="cart-rows">
      <template v-for="sellerGroup in itemGroups" :key="sellerGroup.storeId ? 'seller:' + sellerGroup.storeId : 'dop'">
      <h4 v-if="sellerGroup.name" class="market-seller-group">{{ sellerGroup.name }}</h4>
      <template v-for="item in sellerGroup.lines" :key="item.id">
      <SmartCartItemCard v-if="v1" :item="row(item)" :to="homeUnitDetailLink(item.productId||item.id.split(':')[0],itemProduct(item)?.units?.find(unit=>unit.id===item.unitId))"
        variant="compact" :removable="false" :busy="cartActions.pendingCount.value>0" :pending-side="rowState(item.id).side" :error="rowState(item.id).error"
        @change-qty="change(item.id,$event-item.qty)"/>
      <div v-else class="cart-row">
        <div v-if="itemProduct(item)" class="cart-thumb">
          <CatalogProductArtwork :product="itemProduct(item)!" eager />
        </div>
        <div class="cart-row-info">
          <div class="cart-row-name">{{ itemDisplayName(item) }}</div>
          <div class="cart-row-meta">
            <span v-if="item.unitName" class="cart-row-unit">{{ item.unitName }}</span>
            <span class="cart-row-price">{{ formatMoney(itemUnitPrice(item)) }}</span>
          </div>
        </div>
        <div class="qty-box-sm" role="group" :aria-label="'Số lượng ' + itemDisplayName(item)">
          <button type="button" :aria-label="'Giảm ' + itemDisplayName(item)" @click="change(item.id, -1)">−</button>
          <span>{{ item.qty }}</span>
          <button type="button" :aria-label="'Tăng ' + itemDisplayName(item)" @click="change(item.id, 1)">+</button>
        </div>
      </div>
      </template>
      </template>
    </div>
    <div class="cart-total">
      <span>Tạm tính</span>
      <span>{{ formatMoney(total) }}</span>
    </div>
    <DopAsyncButton v-if="v1" class="btn-pill-primary cart-order-cta" label="Thanh toán ngay" icon="arrow" lock-width :phase-labels="{idle:'Thanh toán ngay'}" :disabled="cartActions.pendingCount.value>0" @click="placeOrder"/>
    <button v-else class="btn-pill-primary cart-order-cta" type="button" @click="placeOrder">
      <span>Thanh toán ngay</span>
      <ArrowRight :size="16" aria-hidden="true" />
    </button>
  </div>
  <div v-else class="cart-empty">
    <p class="cart-empty-copy">Giỏ hàng của bạn đang trống.</p>
    <button class="btn-pill-primary cart-order-cta" type="button" @click="emit('close'); emit('gotoShelf')">
      <span>Khám phá cửa hàng</span>
      <ArrowRight :size="16" aria-hidden="true" />
    </button>
  </div>
</div>
</template>

<style scoped>
.cart-list-content { display: flex; flex-direction: column; gap: 10px; }
.cart-freeship { display: flex; align-items: center; gap: 7px; background: var(--commerce-success-bg); border-radius: 10px; padding: 8px 12px; font-size: 12.5px; }
.cart-freeship.reached { color: var(--commerce-success); font-weight: 650; }
.mini-voucher-progress { display: flex; flex-direction: column; gap: 6px; padding: 9px 12px; border-radius: 10px; background: var(--commerce-neutral); border: 1px solid var(--commerce-line); }
.mini-voucher-progress.is-unlocked { background: var(--commerce-success-bg); border-color: var(--commerce-success-line); }
.mini-voucher-head { display: flex; align-items: flex-start; gap: 7px; font-size: 12.5px; line-height: 1.4; font-weight: 600; color: var(--commerce-ink); }
.mini-voucher-head svg { flex-shrink: 0; margin-top: 2px; color: var(--commerce-action); }
.mini-voucher-progress.is-unlocked .mini-voucher-head, .mini-voucher-progress.is-unlocked .mini-voucher-head svg { color: var(--commerce-success); }
.mini-voucher-track { height: 6px; border-radius: 999px; background: var(--commerce-line); overflow: hidden; }
.mini-voucher-fill { height: 100%; border-radius: 999px; background: var(--commerce-action); transition: width 220ms var(--ease-out); }
.mini-voucher-progress.is-unlocked .mini-voucher-fill { background: var(--commerce-success); }
.cart-rows { display: flex; flex-direction: column; gap: 6px; max-height: 320px; overflow-y: auto; overscroll-behavior: contain; }
.cart-row { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--commerce-line); }
.cart-thumb { width: 48px; height: 48px; display: grid; place-items: center; overflow: hidden; background: var(--commerce-neutral); border-radius: 10px; flex-shrink: 0; }
.cart-thumb :deep(img), .cart-thumb :deep(.commerce223-combo-art) { width: 100%; height: 100%; object-fit: contain; }
.cart-row-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.cart-row-name { font-size: 13.5px; font-weight: 600; color: var(--commerce-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cart-row-meta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.cart-row-unit { font-size: 12px; font-weight: 650; padding: 1px 6px; border-radius: 4px; background: var(--commerce-action-soft); color: var(--commerce-action); }
.cart-row-price { font-size: 12.5px; color: var(--commerce-action); font-weight: 700; font-variant-numeric: tabular-nums; }
.qty-box-sm { display: flex; align-items: center; gap: 6px; font-variant-numeric: tabular-nums; }
.qty-box-sm button { width: 30px; height: 30px; border-radius: 8px; border: 1px solid var(--commerce-control-line); background: var(--commerce-paper); cursor: pointer; font-size: 16px; font-weight: 700; color: var(--commerce-ink); display: flex; align-items: center; justify-content: center; transition: border-color 140ms var(--ease-out), background-color 140ms var(--ease-out); }
.qty-box-sm button:hover { border-color: var(--commerce-action); background: var(--commerce-neutral); }
.qty-box-sm span { min-width: 20px; text-align: center; font-weight: 700; font-size: 13px; color: var(--commerce-ink); }
.cart-total { display: flex; align-items: center; justify-content: space-between; margin-top: 6px; padding-top: 8px; font-size: 14px; font-weight: 600; color: var(--commerce-ink); font-variant-numeric: tabular-nums; }
.cart-total span:last-child { color: var(--commerce-action); font-weight: 800; font-size: 18px; }
.cart-order-cta { width: 100%; margin-top: 10px; display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; }
.cart-empty { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 24px 8px; color: var(--commerce-muted); }
.cart-empty-copy { margin: 0 0 14px; font-size: 14px; }
</style>
