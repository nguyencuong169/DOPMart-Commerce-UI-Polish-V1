<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import type { Product } from '../../types';
import type { CartPendingSide } from '../../composables/useCartActionScope';
import CatalogProductArtwork from '../common/CatalogProductArtwork.vue';
import CartProductName from '../common/CartProductName.vue';
import QuantitySelector from '../common/QuantitySelector.vue';
import DopAsyncButton from '../common/DopAsyncButton.vue';
import { formatMoney } from '../../utils/formatMoney';

export interface SmartCartItemView {
  id:string; productId:string; name:string; product:Product; unitId?:string; unitName?:string; unitPrice:number;
  oldUnitPrice?:number|null; qty:number; optimisticQty?:number|null; lineTotal:number; stock:number; maxLimit:number; checked:boolean;
}
const props=withDefaults(defineProps<{
  item:SmartCartItemView; to:RouteLocationRaw; variant?:'full'|'compact'|'group';
  selectable?:boolean; editable?:boolean; removable?:boolean; busy?:boolean; pendingSide?:CartPendingSide;
  removing?:boolean; stockReview?:boolean; sharedStockNote?:string|null; error?:string; v2?:boolean; v3?:boolean;
}>(),{variant:'full',selectable:false,editable:true,removable:true});
const emit=defineEmits<{toggleCheck:[];changeQty:[next:number];step:[delta:number,event:MouseEvent];remove:[];fixStock:[targetQty:number]}>();
defineSlots<{'meta-extra'?():unknown;'actions-extra'?():unknown}>();
const group=computed(()=>props.variant==='group');
const compact=computed(()=>props.variant==='compact');
const side=computed(()=>props.pendingSide==='inc'||props.pendingSide==='dec'?props.pendingSide:null);
const state=computed(()=>props.removing?'removing':side.value?'updating':props.error?'error':props.stockReview?'stock-review':props.selectable&&!props.item.checked?'unchecked':'ready');
const qty=computed(()=>props.item.optimisticQty??props.item.qty);
const total=computed(()=>props.item.optimisticQty!=null?props.item.unitPrice*qty.value:props.item.lineTotal);
const unit=computed(()=>props.item.unitName||props.item.product.unit||'sản phẩm');
const quantityLabel=computed(()=>'Số lượng '+props.item.name);
const decreaseLabel=computed(()=>group.value
  ? (props.item.qty===1?'Xóa '+props.item.name:'Giảm số lượng '+props.item.name.toLowerCase())+' · '+unit.value
  : compact.value?'Giảm '+props.item.name:undefined);
const increaseLabel=computed(()=>group.value?'Tăng số lượng '+props.item.name.toLowerCase()+' · '+unit.value:compact.value?'Tăng '+props.item.name:undefined);
function change(next:number){if(!props.busy&&!side.value&&props.editable)emit('changeQty',next);}
</script>
<template>
  <article :class="compact?'cart-row smart-cart-row--compact':['cart25-row',group?'gs-line':null,group&&editable?'gs-line-edit':null]" class="smart-cart-row" :data-state="state" :aria-busy="side||removing?true:undefined">
    <template v-if="compact">
      <RouterLink :to="to" class="cart-thumb" :aria-label="'Xem '+item.name"><CatalogProductArtwork :product="item.product" eager/></RouterLink>
      <div class="cart-row-info">
        <CartProductName :name="item.name" :to="to"/>
        <div class="cart-row-meta"><span v-if="item.unitName" class="cart-row-unit">{{item.unitName}}</span><span class="cart-row-price">{{formatMoney(item.unitPrice)}}</span></div>
      </div>
      <QuantitySelector v-if="editable" class="smart-cart-compact-stepper" :model-value="item.qty" :display-value="item.optimisticQty" :min="0" :max="item.maxLimit" :disabled="busy&&!side" :pending-side="side" :label="quantityLabel" :decrease-label="decreaseLabel" :increase-label="increaseLabel" @update:model-value="change" @step="(delta,event)=>emit('step',delta,event)"/>
    </template>
    <template v-else>
      <div class="cart25-product">
        <label v-if="selectable" class="purchase-check cart25-item-check"><input type="checkbox" :checked="item.checked" :aria-label="'Chọn '+item.name" :disabled="busy" @change="emit('toggleCheck')"/></label>
        <span v-if="group" class="cart25-image gs-photo-tile"><CatalogProductArtwork class="gs-photo" :product="item.product"/></span>
        <RouterLink v-else :to="to" class="cart25-image" :aria-label="'Xem '+item.name"><CatalogProductArtwork :product="item.product"/></RouterLink>
        <div class="cart25-product-copy">
          <strong v-if="group" class="cart25-product-name">{{item.name}}</strong>
          <CartProductName v-else :to="to" :name="item.name"/>
          <div v-if="group" class="gs-cart-copy-meta"><span class="cart25-item-unit-badge">{{unit}}</span><slot name="meta-extra"/></div>
          <template v-else>
            <span v-if="item.unitName||item.product.unit" class="cart25-item-unit-badge">{{unit}}</span><slot name="meta-extra"/>
            <small v-if="item.product.inventory" class="cart25-stock" :class="{'cart25-stock--review':stockReview}"><template v-if="stockReview">Đã chọn {{item.qty}} · </template>Còn {{item.stock}} {{item.unitName||'sản phẩm'}}</small>
            <span class="cart25-mobile-price">
              <template v-if="stockReview">{{formatMoney(item.unitPrice)}}<span class="cart25-unit-suffix"> / {{item.unitName||'sản phẩm'}}</span></template>
              <template v-else><small v-if="qty>1">{{formatMoney(item.unitPrice)}} × {{qty}} =</small><strong>{{formatMoney(total)}}</strong></template>
            </span>
          </template>
        </div>
      </div>
      <template v-if="group">
        <div class="gs-line-calculation">
          <div class="cart25-quantity gs-qty"><QuantitySelector v-if="editable" :model-value="item.qty" :display-value="item.optimisticQty" :min="0" :max="item.maxLimit" :disabled="busy&&!side" :pending-side="side" :label="quantityLabel" :decrease-label="decreaseLabel" :increase-label="increaseLabel" @update:model-value="change" @step="(delta,event)=>emit('step',delta,event)"/><span v-else class="gs-read-quantity">{{item.qty}}</span></div>
          <div class="gs-calc-prices"><div class="gs-calc-operand"><div class="cart25-unit-price"><strong>{{formatMoney(item.unitPrice)}}</strong></div><span class="gs-calc-sign" aria-hidden="true">×</span></div><div class="gs-calc-result" role="group" aria-label="Thành tiền"><span class="gs-calc-sign" aria-hidden="true">=</span><strong class="cart25-line-total gs-line-price">{{formatMoney(total)}}</strong></div></div>
        </div>
      </template>
      <template v-else>
        <div class="cart25-unit-price"><strong>{{formatMoney(item.unitPrice)}}</strong><del v-if="item.oldUnitPrice!=null&&item.oldUnitPrice>item.unitPrice">{{formatMoney(item.oldUnitPrice)}}</del></div>
        <div class="cart25-quantity">
          <QuantitySelector v-if="editable" :model-value="item.qty" :display-value="item.optimisticQty" :max="item.maxLimit" :disabled="busy&&!side" :pending-side="side" :tabindex="-1" :label="quantityLabel" @update:model-value="change" @step="(delta,event)=>emit('step',delta,event)"/>
          <span v-else>{{item.qty}}</span>
          <button v-if="stockReview" type="button" class="purchase-text-link cart25-stock-review" :disabled="busy" @click="emit('fixStock',Math.min(99,item.stock))">{{v2?'Cập nhật số lượng':'Giảm còn '+item.stock}}</button>
          <small v-else-if="sharedStockNote" class="cart25-shared-stock-note">{{sharedStockNote}}</small>
        </div>
        <strong class="cart25-line-total"><template v-if="stockReview"><span aria-hidden="true">—</span><span class="sr-only">Chưa tính thành tiền</span></template><template v-else>{{formatMoney(total)}}</template></strong>
        <DopAsyncButton v-if="removable" icon="trash" icon-only variant="ghost" class="cart25-trash" :label="(removing?'Đang xóa ':'Xóa ')+item.name" :phase="removing?'pending':'idle'" :disabled="busy" @click="emit('remove')"/>
      </template>
    </template>
    <slot name="actions-extra"/>
    <small v-if="error" class="smart-cart-row-error" role="alert">{{error}}</small>
  </article>
</template>
