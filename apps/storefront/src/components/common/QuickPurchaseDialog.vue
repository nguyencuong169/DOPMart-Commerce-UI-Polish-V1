<script setup lang="ts">
import { shoppingMode, myGroupMember, activeGroup, canAddGroup } from '../../stores/groupShopping';
import { computed, onMounted, onBeforeUnmount, ref, useId, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { ArrowRight, CheckCircle2, ShoppingCart, X } from '@lucide/vue';
import type { Product } from '../../types';
import { actions } from '../../runtime/storefront';
import { commerce } from '../../stores/commerce';
import { busy as customerBusy } from '../../services/customer';
import { purchasePlan } from '../../utils/productPurchase';
import { formatMoney } from '../../utils/formatMoney';
import ProductArtworkImage from './ProductArtworkImage.vue';
import { comboComponents } from '../../stores/catalog';
import ComboArtwork from './ComboArtwork.vue';
import QuantitySelector from './QuantitySelector.vue';
import PriceDisplay from './PriceDisplay.vue';

const props=defineProps<{product:Product}>();
const emit=defineEmits<{close:[]}>();
const components=computed(()=>comboComponents.value.get(props.product.id)??[]);
const titleId=useId(), dialog=ref<HTMLDialogElement|null>(null);
const quantity=ref(1), pending=ref(false), notice=ref(''), failed=ref(false);
const shoppingCart=computed(()=>shoppingMode.value==='group'?(myGroupMember.value?.items??[]).map(i=>({id:i.productId,qty:i.quantity,stock:99,checked:true})):commerce.cart);
const plan=computed(()=>purchasePlan(props.product,shoppingCart.value,quantity.value));
const busy=computed(()=>pending.value||customerBusy.value);
let active=true;
watch(()=>plan.value.maxAdd,max=>{quantity.value=max?Math.max(1,Math.min(max,quantity.value)):0;},{immediate:true});
function close(){if(!pending.value&&dialog.value?.open)dialog.value.close();}
function cancelled(event:Event){if(pending.value)event.preventDefault();}
function backdrop(event:MouseEvent){if(event.target===dialog.value)close();}
onMounted(()=>dialog.value?.showModal());
onBeforeUnmount(()=>{active=false;if(dialog.value?.open)dialog.value.close();});
async function purchase(buy=false){
  if(buy&&shoppingMode.value==='group')return;
  if(busy.value)return;
  const intent=plan.value,id=props.product.id,destination=shoppingMode.value;
  if(buy?!intent.canBuy:!intent.canAdd)return;
  pending.value=true; notice.value='';failed.value=false;
  try{
    if(intent.addQuantity>0&&!await actions.addToCart(id,intent.addQuantity,destination)){
      if(active){failed.value=true;notice.value='Chưa thêm được sản phẩm. Vui lòng thử lại.';}
      return;
    }
    if(!active)return;
    if(buy){
      actions.selectOnlyCartItem(id);
      pending.value=false;
      close();
      actions.proceedToCheckout();
    }else{
      notice.value=`Đã thêm ${intent.addQuantity} sản phẩm vào ${destination==='group'?'nhóm':'giỏ cá nhân'}.`;
      quantity.value=plan.value.maxAdd?1:0;
    }
  }catch{
    if(active){failed.value=true;notice.value='Không thể cập nhật giỏ hàng. Vui lòng thử lại.';}
  }finally{pending.value=false;}
}
</script>
<template>
  <Teleport to="body">
    <dialog ref="dialog" class="commerce219-quick" :aria-labelledby="titleId" @cancel="cancelled" @close="emit('close')" @click="backdrop">
      <div class="commerce219-quick-inner" :aria-busy="pending||undefined">
        <div class="commerce219-quick-head">
          <span>MUA SẮM NHANH</span>
          <button type="button" class="commerce219-close" aria-label="Đóng mua nhanh" :disabled="pending" @click="close"><X :size="22" aria-hidden="true"/></button>
        </div>
        <div class="commerce219-quick-layout">
          <div class="commerce219-quick-photo"><ComboArtwork v-if="components.length" :items="components" eager/><ProductArtworkImage v-else :product="product" eager priority/></div>
          <div class="commerce219-quick-info">
            <p v-if="product.brand" class="commerce219-brand">{{product.brand}}</p>
            <h2 :id="titleId">{{product.name}}</h2>
            <PriceDisplay :price="product.price" :old-price="product.oldPrice"/>
            <p v-if="product.desc" class="commerce219-quick-description">{{product.desc}}</p>
            <p v-if="product.inventory" class="commerce219-stock">{{plan.limit?'Còn '+product.inventory.quantity+' sản phẩm':'Sản phẩm đã hết hàng'}}</p>
            <p v-if="plan.inCart" class="commerce219-in-cart"><CheckCircle2 :size="16" aria-hidden="true"/> Đã có {{plan.inCart}} trong giỏ</p>
            <div v-if="plan.maxAdd" class="commerce219-quantity">
              <span>Số lượng thêm</span>
              <QuantitySelector v-model="quantity" :max="plan.maxAdd" :disabled="busy" label="Số lượng mua nhanh"/>
            </div>
            <p v-else class="commerce219-stock">{{plan.limit?'Đã đạt giới hạn số lượng.':'Chưa thể đặt thêm sản phẩm này.'}}</p>
            <div v-if="plan.maxAdd" class="commerce219-amount"><span>Tạm tính phần thêm</span><strong>{{formatMoney(plan.addSubtotal)}}</strong></div>
            <p v-if="shoppingMode==='group'" class="commerce219-checkout-note">Thêm vào nhóm {{activeGroup?.name}}. Chủ nhóm sẽ đặt hàng chung.</p><div class="commerce219-quick-actions" :style="shoppingMode==='group'?{gridTemplateColumns:'1fr'}:undefined">
              <button type="button" class="commerce219-action commerce219-outline" :disabled="busy||!plan.canAdd||(shoppingMode==='group'&&!canAddGroup())" @click="purchase()"><ShoppingCart :size="18" aria-hidden="true"/> {{pending?'Đang xử lý…':(shoppingMode==='group'?'Thêm vào nhóm':'Thêm vào giỏ')}}</button>
              <button type="button" v-if="shoppingMode==='personal'" class="commerce219-action commerce219-primary" :disabled="busy||!plan.canBuy" @click="purchase(true)">Mua ngay <ArrowRight :size="18" aria-hidden="true"/></button>
            </div>
            <p v-if="plan.canBuy && shoppingMode==='personal'" class="commerce219-checkout-note">Mua ngay chỉ thanh toán món này: {{plan.checkoutQuantity}} sản phẩm · {{formatMoney(plan.checkoutSubtotal)}}. Các món khác vẫn được giữ trong giỏ.</p>
            <p v-if="notice" class="commerce219-notice" :data-error="failed" :role="failed?'alert':'status'">{{notice}}</p>
            <div class="commerce219-links">
              <RouterLink :to="{name:'pdp',query:{id:product.id}}" @click="close">Xem chi tiết <ArrowRight :size="15" aria-hidden="true"/></RouterLink>
              <RouterLink v-if="activeGroup&&shoppingMode==='group'" :to="{name:'group-order',params:{code:activeGroup.inviteCode}}" @click="close">Xem giỏ nhóm <ArrowRight :size="15" aria-hidden="true"/></RouterLink><RouterLink v-if="plan.inCart && shoppingMode==='personal'" to="/cart" @click="close">Xem giỏ hàng <ArrowRight :size="15" aria-hidden="true"/></RouterLink>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  </Teleport>
</template>
