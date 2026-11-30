<script setup lang="ts">
import * as customer from '../services/customer';
import { reloadRemoteCart } from '../runtime/storefront';
import { computed, ref, watch, reactive } from 'vue';
import { actions, checkoutDefaults } from '../runtime/storefront';
import { commerce, checkoutState } from '../stores/commerce';
import { PRODUCTS, CATEGORIES } from '../data/mockData';
import { makeProductSvgDataUrl } from '../utils/productArtwork';
import { formatMoney } from '../utils/formatMoney';
import { useCartTotals } from '../composables/useCartTotals';
const totals = useCartTotals();
const enriched = computed(()=>totals.value.enriched);
const selectedItems = computed(()=>totals.value.selectedItems);
const subtotal = computed(()=>totals.value.subtotal);
const shippingFee = computed(()=>totals.value.shippingFee);
const shippingDiscount = computed(()=>totals.value.shippingDiscount);
const couponDiscount = computed(()=>totals.value.couponDiscount);
const grandTotal = computed(()=>totals.value.grandTotal);
const appliedCoupon = computed(()=>checkoutState.coupon);
const form=reactive({ ...checkoutDefaults(), city:'Thành phố Hà Nội', ward:'Phường Tây Hồ', save:!customer.remote });
watch(()=>checkoutState.view, v=>{if(v==='checkout') Object.assign(form,checkoutDefaults());});
const checkoutPayMethod=ref('cod');
const getStoreHoursStatus=actions.getStoreHoursStatus;
const payMethods=customer.remote?[{id:'cod',title:'Thanh toán khi nhận hàng (COD)',sub:'',icon:'📦'}]:[{id:'cod',title:'Thanh toán khi nhận hàng (COD)',sub:'',icon:'📦'},{id:'bank',title:'Chuyển khoản ngân hàng',sub:'',icon:'🏛️'},{id:'ewallet',title:'Ví điện tử',sub:'(Momo, ZaloPay)',icon:'👛'},{id:'card',title:'Thẻ ngân hàng',sub:'(ATM / Visa / Mastercard)',icon:'💳'}];
const voucher=ref(customer.remote?checkoutState.coupon?.code||'':''), serverQuote=ref<customer.Quote|null>(null), failure=ref('');let key=crypto.randomUUID();let quoteSequence=0;const savedAddresses=ref<{id:string;recipient:string;phone:string;address:string}[]>([]);const addressId=ref('');function chooseAddress(){const a=savedAddresses.value.find(x=>x.id===addressId.value);if(a)Object.assign(form,{name:a.recipient,phone:a.phone,street:a.address});}if(customer.remote)void customer.request<typeof savedAddresses.value>('/commerce/addresses').then(rows=>savedAddresses.value=rows).catch(e=>failure.value=String(e));
async function preview(){const seq=++quoteSequence;serverQuote.value=null;failure.value='';try{const result=await customer.request<customer.Quote>('/commerce/quote','POST',{productIds:selectedItems.value.map(i=>i.id),code:voucher.value.trim()||undefined});if(seq===quoteSequence)serverQuote.value=result;}catch(e){if(seq===quoteSequence)failure.value=String(e);}}
watch([voucher,()=>JSON.stringify(selectedItems.value.map(i=>[i.id,i.qty]))],()=>{quoteSequence++;serverQuote.value=null;});
async function submit(){if(!customer.remote){actions.submitCheckoutOrder(form,checkoutPayMethod.value);return;}if(customer.busy.value||!serverQuote.value)return;customer.busy.value=true;try{const order=await customer.request<customer.ServerOrder>('/commerce/checkout','POST',{key,recipient:form.name,phone:form.phone,address:form.street.trim(),payment:'cod',productIds:selectedItems.value.map(i=>i.id),code:voucher.value.trim()||undefined});key=crypto.randomUUID();serverQuote.value=null;actions.showToast('Đã tạo đơn '+order.id);await reloadRemoteCart();actions.switchView('orders');}catch(e){failure.value=String(e);}finally{customer.busy.value=false;}}


</script>
<template>
<section class="commerce-view active" id="checkout-view"><div class="container">
        <!-- Top 3-Step Progress Stepper -->
        <div class="checkout-stepper">
          <button class="step-node done" @click="actions.switchView('cart')">
            <span class="step-circle">✓</span>
            <span>Giỏ hàng</span>
          </button>
          <span class="step-line done"></span>
          <div class="step-node active">
            <span class="step-circle">2</span>
            <span>Thanh toán</span>
          </div>
          <span class="step-line"></span>
          <div class="step-node">
            <span class="step-circle">3</span>
            <span>Hoàn tất</span>
          </div>
        </div>

        <div class="checkout-layout-3col">
          <!-- Left Title & Red Bag + Receipt Illustration -->
          <div class="commerce-hero-col">
            <div>
              <h1 class="commerce-page-title">
                Thanh toán<br />
                <span>đơn hàng</span>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FF5B57" stroke-width="2.5" stroke-linecap="round" style="vertical-align: middle; margin-left: 4px;">
                  <line x1="4" y1="6" x2="12" y2="8"></line>
                  <line x1="6" y1="12" x2="15" y2="12"></line>
                  <line x1="4" y1="18" x2="12" y2="16"></line>
                </svg>
              </h1>
              <p class="commerce-page-sub">Hoàn tất đơn hàng và nhận ngay sản phẩm từ DOP Mart!</p>
            </div>
            <div class="commerce-mascot-wrap">
              <div v-html="actions.getCheckoutBagSvg()"></div>
            </div>
          </div>

          <!-- Center Shipping Form & Payment Method Cards -->
          <div style="display: flex; flex-direction: column; gap: 16px;">
            <div class="commerce-card">
              <div :class="`store-hours-pill ${getStoreHoursStatus().isOpen ? 'open' : 'closed'}`">
                {{ getStoreHoursStatus().checkoutBadge }}
              </div>

              <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 14px;">
                <span class="section-num-badge">1</span>
                <h2 style="font-size: 16px; font-weight: 800;">Thông tin giao hàng</h2>
              </div>

              <div class="checkout-form-grid">
                <div>
                  <label class="form-label">Họ và tên <span style="color: var(--primary);">*</span></label>
                  <input id="chk-name" class="checkout-input" type="text" v-model="form.name" />
                </div>
                <div>
                  <label class="form-label">Số điện thoại <span style="color: var(--primary);">*</span></label>
                  <input id="chk-phone" class="checkout-input" type="text" v-model="form.phone" />
                </div>
              </div>

              <div style="margin-top: 12px;">
                <label class="form-label">Địa chỉ nhận hàng <span style="color: var(--primary);">*</span></label>
                <select v-if="customer.remote && savedAddresses.length" v-model="addressId" @change="chooseAddress" class="checkout-select"><option value="">Nhập địa chỉ mới</option><option v-for="a in savedAddresses" :key="a.id" :value="a.id">{{a.address}}</option></select><div v-if="!customer.remote" class="checkout-form-grid">
                  <select v-model="form.city" id="chk-city" class="checkout-select">
                    <option value="Thành phố Hà Nội" selected>Thành phố Hà Nội</option>
                    <option value="TP. Hồ Chí Minh">TP. Hồ Chí Minh</option>
                    <option value="Thành phố Đà Nẵng">Thành phố Đà Nẵng</option>
                  </select>
                  <select v-model="form.ward" id="chk-ward" class="checkout-select">
                    <option value="Phường Tây Hồ" selected>Phường Tây Hồ</option>
                    <option value="Phường Việt Hưng">Phường Việt Hưng</option>
                    <option value="Phường Hoàn Kiếm">Phường Hoàn Kiếm</option>
                  </select>
                </div>
                <input
                  id="chk-street"
                  class="checkout-input"
                  style="margin-top: 10px;"
                  type="text"
                  v-model="form.street" :placeholder="customer.remote ? 'Địa chỉ đầy đủ (số nhà, đường, phường, tỉnh/thành)' : ''"
                />
              </div>

              <label v-if="!customer.remote" style="display: inline-flex; align-items: center; gap: 9px; margin-top: 12px; font-size: 12.5px; font-weight: 600; cursor: pointer;">
                <input :disabled="customer.remote" v-model="form.save" id="chk-save-addr" type="checkbox" style="accent-color: var(--primary); width: 16px; height: 16px;" />
                Lưu địa chỉ này cho lần mua sau
              </label>
            </div>

            <div class="commerce-card">
              <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 14px;">
                <span class="section-num-badge">2</span>
                <h2 style="font-size: 16px; font-weight: 800;">Phương thức thanh toán</h2>
              </div>

              <div class="pay-method-grid-4">
                <template v-for="m in payMethods" :key="m.id">
                  <div :class="`pay-tile ${checkoutPayMethod === m.id ? 'selected' : ''}`" @click="checkoutPayMethod = m.id">
                    <span style="font-size: 20px;">{{ m.icon }}</span>
                    <div class="pay-tile-title">{{ m.title }}</div>
                    <template v-if="m.sub"><div class="pay-tile-sub">{{ m.sub }}</div></template>
                  </div>
                </template>
              </div>
            </div>
          </div>

          <!-- Right Order Summary Card -->
          <div class="commerce-card">
            <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 12px;">
              <span class="section-num-badge">3</span>
              <h2 style="font-size: 16px; font-weight: 800;">Đơn hàng của bạn</h2>
            </div>

            <div style="border-bottom: 1px solid var(--border-hairline); padding-bottom: 8px; margin-bottom: 12px;">
              <template v-for="item in selectedItems" :key="item.id">
                <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 7px 0;">
                  <div style="display: flex; align-items: center; gap: 10px; min-width: 0;">
                    <img :src="`${makeProductSvgDataUrl(item.product.artType)}`" :alt="`${item.product.name}`" style="width: 38px; height: 38px; object-fit: contain; flex-shrink: 0;" />
                    <div style="min-width: 0;">
                      <div style="font-size: 12.5px; font-weight: 700; color: var(--text-main); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">{{ item.product.name }}</div>
                      <div style="font-size: 11.5px; color: var(--text-muted);">x {{ item.qty }}</div>
                    </div>
                  </div>
                  <div style="font-size: 13px; font-weight: 700; color: var(--primary); flex-shrink: 0;">{{ formatMoney(item.lineTotal) }}</div>
                </div>
              </template>
            </div>

            <div v-if="customer.remote"><p>Thanh toán sản phẩm đã chọn · COD</p><input v-model="voucher" placeholder="Mã voucher" class="checkout-input"/><button @click="preview">Kiểm tra tổng tiền</button><p role="alert">{{failure}}</p><div v-if="serverQuote">Tiền hàng: {{formatMoney(serverQuote.subtotal)}} · Ship: {{formatMoney(serverQuote.shippingFee)}} · Giảm: {{formatMoney(serverQuote.discount)}}<h3>{{formatMoney(serverQuote.total)}}</h3></div></div><div v-if="!customer.remote"><div class="summary-row">
              <span style="color: var(--text-muted);">Tạm tính</span>
              <span style="font-weight: 700;">{{ formatMoney(subtotal) }}</span>
            </div>
            <div class="summary-row">
              <span style="color: var(--text-muted);">Phí giao hàng ⓘ</span>
              <span style="font-weight: 700;">{{ formatMoney(shippingFee) }}</span>
            </div>
            <div class="summary-row">
              <span style="color: #16A34A; font-weight: 600;">Ưu đãi vận chuyển</span>
              <span style="color: #16A34A; font-weight: 700;">-{{ formatMoney(shippingDiscount) }}</span>
            </div>
            <template v-if="couponDiscount > 0">
              <div class="summary-row">
                <span style="color: var(--primary); font-weight: 600;">Mã {{ appliedCoupon?.code }}</span>
                <span style="color: var(--primary); font-weight: 700;">-{{ formatMoney(couponDiscount) }}</span>
              </div>
            </template>

            <div class="summary-total-row">
              <span style="font-size: 15px; font-weight: 700;">Tổng thanh toán</span>
              <span class="summary-total-amount">{{ formatMoney(grandTotal) }}</span>
            </div>

            </div><button class="btn-pill-primary" style="width: 100%; margin-top: 14px; font-size: 15px;" :disabled="customer.remote && (!serverQuote || customer.busy.value)" @click="submit()">
              🔒 Đặt hàng
            </button>
          </div>
        </div></div></section>
</template>
