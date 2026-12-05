<script setup lang="ts">
import { computed, ref, watch, reactive } from 'vue';
import { actions, checkoutDefaults } from '../runtime/storefront';
import { commerce, checkoutState } from '../stores/commerce';
import { remote } from "../services/customer";
import { PRODUCTS } from '../data/mockData';
import { makeProductSvgDataUrl } from '../utils/productArtwork';
import { formatMoney } from '../utils/formatMoney';
import { useCartTotals } from '../composables/useCartTotals';
import CommerceHeroCol from '../components/common/CommerceHeroCol.vue';
import CheckoutSummary from '../components/common/CheckoutSummary.vue';
import CommercePageShell from '../components/common/CommercePageShell.vue';
import CheckboxToggle from '../components/common/CheckboxToggle.vue';
const totals = useCartTotals();
const enriched = computed(()=>totals.value.enriched);
const selectedItems = computed(()=>totals.value.selectedItems);
const subtotal = computed(()=>totals.value.subtotal);
const shippingFee = computed(()=>totals.value.shippingFee);
const shippingDiscount = computed(()=>totals.value.shippingDiscount);
const couponDiscount = computed(()=>totals.value.couponDiscount);
const grandTotal = computed(()=>totals.value.grandTotal);
const appliedCoupon = computed(()=>checkoutState.coupon);
const allChecked = computed(()=>enriched.value.length>0 && enriched.value.every((x: {checked:boolean})=>x.checked));
</script>
<template>
<section class="commerce-view active" id="cart-view">
  <CommercePageShell>
    <template #hero>
      <CommerceHeroCol :subtitle="`Có ${enriched.length} sản phẩm trong giỏ`">
        Giỏ hàng<br />
        <span>của bạn</span>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FF5B57" stroke-width="2.5" stroke-linecap="round" style="vertical-align: middle; margin-left: 4px;">
          <line x1="4" y1="6" x2="12" y2="8"></line>
          <line x1="6" y1="12" x2="15" y2="12"></line>
          <line x1="4" y1="18" x2="12" y2="16"></line>
        </svg>
        <template #mascot>
          <div v-html="actions.getCartBasketSvg()"></div>
        </template>
      </CommerceHeroCol>
    </template>

    <template #center>
      <!-- Center White Cart Table Card -->
      <div class="commerce-card">
        <div class="cart-table-head">
          <div style="display: flex; align-items: center; gap: 12px; color: var(--text-main);">
            <CheckboxToggle :checked="allChecked" label="Chọn tất cả" @toggle="actions.toggleAllCartChecks" />
            <span>Sản phẩm ({{ enriched.length }})</span>
          </div>
          <div style="text-align: center;" class="desktop-only-icon">Đơn giá</div>
          <div style="text-align: center;" class="desktop-only-icon">Số lượng</div>
          <div style="text-align: right;" class="desktop-only-icon">Thành tiền</div>
          <div></div>
        </div>

        <template v-if="enriched.length === 0">
          <div style="text-align: center; padding: 36px 12px; color: var(--text-muted);">
            <p style="margin-bottom: 14px;">Giỏ hàng của bạn đang trống.</p>
            <button class="btn-pill-primary" @click="actions.switchView('storefront')">← Tiếp tục mua sắm</button>
          </div>
        </template>
        <template v-else>
          <template v-for="item in enriched" :key="item.id">
            <div class="cart-item-row">
              <div class="cart-item-prod">
                <CheckboxToggle :checked="item.checked" :label="`Chọn ${item.product.name}`" @toggle="actions.toggleCartItemCheck(item.id)" />
                <img class="cart-item-img" :src="`${makeProductSvgDataUrl(item.product.artType)}`" :alt="`${item.product.name}`" @click="actions.openDetail(item.id)" style="cursor:pointer;" />
                <div style="min-width: 0;">
                  <div style="font-size: 14px; font-weight: 700; color: var(--text-main); cursor: pointer;" @click="actions.openDetail(item.id)">{{ item.product.name }}</div>
                  <div class="cart-stock-dot">Còn {{ item.stock }} sản phẩm</div>
                </div>
              </div>

              <div class="cart-unit-price">{{ formatMoney(item.product.price) }}</div>

              <div class="cart-mobile-metrics">
                <div class="cart-qty-pill">
                  <button @click="actions.changeCart(item.id, -1)">−</button>
                  <span>{{ item.qty }}</span>
                  <button @click="actions.changeCart(item.id, 1)">+</button>
                </div>
                <div class="cart-line-total">{{ formatMoney(item.lineTotal) }}</div>
                <button class="cart-trash-btn" @click="actions.removeCartItem(item.id)" title="Xóa sản phẩm">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polyline points="3 6 5 6 21 6"></polyline>
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                  </svg>
                </button>
              </div>
            </div>
          </template>
        </template>

        <div class="cart-table-footer">
          <div style="display: flex; align-items: center; gap: 18px; flex-wrap: wrap;">
            <button style="background:none; border:none; display:inline-flex; align-items:center; gap:9px; font-size:13px; font-weight:600; color:var(--text-main); cursor:pointer;" @click="actions.toggleAllCartChecks()">
              <CheckboxToggle :checked="allChecked" label="Chọn tất cả" />
              <span>Chọn tất cả ({{ enriched.length }})</span>
            </button>
            <button style="background:none; border:none; display:inline-flex; align-items:center; gap:6px; font-size:13px; font-weight:500; color:var(--text-muted); cursor:pointer;" @click="actions.removeSelectedCartItems()">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"></polyline>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
              </svg>
              Xóa sản phẩm đã chọn
            </button>
          </div>

          <button class="btn-pill-sm" @click="actions.switchView('storefront')">
            <span style="color: var(--primary);">←</span> Tiếp tục mua sắm
          </button>
        </div>
      </div>
    </template>

    <template #summary>
      <!-- Right Summary Card -->
      <div class="commerce-card">
        <h2 style="font-size: 18px; font-weight: 800; margin-bottom: 14px;">Tóm tắt đơn hàng</h2>
        <CheckoutSummary v-if="!remote"
          :itemCount="selectedItems.length"
          :subtotal="subtotal"
          :shippingFee="shippingFee"
          :shippingDiscount="shippingDiscount"
          :couponDiscount="couponDiscount"
          :couponCode="appliedCoupon?.code"
          totalLabel="Tổng cộng"
          :grandTotal="grandTotal"
        />

        <div v-else class="summary-total-row"><span>Tạm tính</span><strong class="summary-total-amount">{{formatMoney(subtotal)}}</strong></div>
        <p v-if="remote" class="cart-delivery-note">Phí giao hàng và voucher được xác nhận ở bước thanh toán.</p>
        <button class="btn-pill-primary" style="width: 100%; margin-top: 14px; font-size: 15px;" :disabled="!selectedItems.length" @click="actions.proceedToCheckout()">
          Thanh toán →
        </button>

        <div class="group-order-banner">
          <div style="min-width: 0;">
            <div style="font-size: 12px; font-weight: 800; color: var(--pantry-green);">🤝 Gom đơn cùng đồng nghiệp</div>
            <div style="font-size: 11px; color: var(--text-muted); line-height: 1.35;">Chia sẻ cửa hàng để đồng nghiệp cùng chọn món.</div>
          </div>
          <button type="button" class="btn-pantry-share" @click="actions.copyGroupOrderInvite()">Mời team</button>
        </div>

        <button v-if="!remote" class="coupon-box-btn" @click="actions.openCouponModal()">
          <span style="display: inline-flex; align-items: center; gap: 7px; font-weight: 600; color: var(--text-main);">
            <span style="background: var(--primary-soft); color: var(--primary); padding: 2px 6px; border-radius: 6px; font-weight: 800;">%</span>
            Mã giảm giá
          </span>
          <span style="color: var(--primary); font-weight: 600;">
            {{ appliedCoupon ? appliedCoupon.code : 'Chọn / Nhập mã' }} ›
          </span>
        </button>

        <div class="summary-trust-row">
          <div class="summary-trust-item">
            <span>🚚</span>
            <span>Giao tận văn phòng</span>
          </div>
          <div class="summary-trust-item">
            <span>🛡️</span>
            <span>Thanh toán an toàn</span>
          </div>
          <div class="summary-trust-item">
            <span>🎧</span>
            <span>8:30 – 17:30</span>
          </div>
        </div>
      </div>
    </template>
  </CommercePageShell>
</section>
</template>
