<script setup lang="ts">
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
const allChecked = computed(()=>enriched.value.length>0 && enriched.value.every((x: {checked:boolean})=>x.checked));
</script>
<template>
<section class="commerce-view active" id="cart-view"><div class="container">
        <div class="cart-layout-3col">
          <!-- Left Editorial Title & Basket Cutout -->
          <div class="commerce-hero-col">
            <div>
              <h1 class="commerce-page-title">
                Giỏ hàng<br />
                <span>của bạn</span>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FF5B57" stroke-width="2.5" stroke-linecap="round" style="vertical-align: middle; margin-left: 4px;">
                  <line x1="4" y1="6" x2="12" y2="8"></line>
                  <line x1="6" y1="12" x2="15" y2="12"></line>
                  <line x1="4" y1="18" x2="12" y2="16"></line>
                </svg>
              </h1>
              <p class="commerce-page-sub">Có {{ enriched.length }} sản phẩm trong giỏ</p>
            </div>
            <div class="commerce-mascot-wrap">
              <div v-html="actions.getCartBasketSvg()"></div>
            </div>
          </div>

          <!-- Center White Cart Table Card -->
          <div class="commerce-card">
            <div class="cart-table-head">
              <div style="display: flex; align-items: center; gap: 12px; color: var(--text-main);">
                <button :class="`dop-checkbox ${allChecked ? 'checked' : ''}`" @click="actions.toggleAllCartChecks()" aria-label="Chọn tất cả">
                  {{ allChecked ? '✓' : '' }}
                </button>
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
            </template><template v-else><template v-for="item in enriched" :key="item.id">
              <div class="cart-item-row">
                <div class="cart-item-prod">
                  <button :class="`dop-checkbox ${item.checked ? 'checked' : ''}`" @click="actions.toggleCartItemCheck(item.id)" :aria-label="`Chọn ${item.product.name}`">
                    {{ item.checked ? '✓' : '' }}
                  </button>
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
            </template></template>

            <div class="cart-table-footer">
              <div style="display: flex; align-items: center; gap: 18px; flex-wrap: wrap;">
                <button style="background:none; border:none; display:inline-flex; align-items:center; gap:9px; font-size:13px; font-weight:600; color:var(--text-main); cursor:pointer;" @click="actions.toggleAllCartChecks()">
                  <span :class="`dop-checkbox ${allChecked ? 'checked' : ''}`">{{ allChecked ? '✓' : '' }}</span>
                  Chọn tất cả ({{ enriched.length }})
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

          <!-- Right Summary Card -->
          <div class="commerce-card">
            <h2 style="font-size: 18px; font-weight: 800; margin-bottom: 14px;">Tóm tắt đơn hàng</h2>
            <div class="summary-row">
              <span style="color: var(--text-muted);">Tạm tính ({{ selectedItems.length }} sản phẩm)</span>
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
              <span style="font-size: 15px; font-weight: 700;">Tổng cộng</span>
              <span class="summary-total-amount">{{ formatMoney(grandTotal) }}</span>
            </div>

            <button class="btn-pill-primary" style="width: 100%; margin-top: 14px; font-size: 15px;" @click="actions.proceedToCheckout()">
              Thanh toán →
            </button>

            <div class="group-order-banner">
              <div style="min-width: 0;">
                <div style="font-size: 12px; font-weight: 800; color: var(--pantry-green);">🤝 Gom đơn cùng đồng nghiệp</div>
                <div style="font-size: 11px; color: var(--text-muted); line-height: 1.35;">Gửi link rủ cả team đặt chung để nhận Freeship nội bộ văn phòng!</div>
              </div>
              <button type="button" class="btn-pantry-share" @click="actions.copyGroupOrderInvite()">Mời team</button>
            </div>

            <button class="coupon-box-btn" @click="actions.openCouponModal()">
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
                <span>Giao nhanh trong 2 giờ</span>
              </div>
              <div class="summary-trust-item">
                <span>🛡️</span>
                <span>Thanh toán an toàn</span>
              </div>
              <div class="summary-trust-item">
                <span>🎧</span>
                <span>Hỗ trợ 24/7</span>
              </div>
            </div>
          </div>
        </div></div></section>
</template>
