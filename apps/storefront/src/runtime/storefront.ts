// @ts-nocheck
import * as customer from "../services/customer";
import { calculateCartTotals } from "../utils/cartTotals";
import {homeState} from "../stores/home";
import {dealsState} from "../stores/deals";
import { auth } from "../stores/auth";
import { orderState } from "../stores/orders";
import { createApp, type App } from "vue";
import ProductGrid from "../components/ProductGrid.vue";
import type { Product } from "../types";
import { catalog } from "../stores/catalog";
import { commerce, checkoutState } from "../stores/commerce";
import { makeProductSvgDataUrl } from "../utils/productArtwork";
import { CATEGORIES,PRODUCTS,DEFAULT_USER,DEFAULT_ADDRESSES,DEFAULT_ORDERS } from "../data/mockData";
let navigation: ((view: string, tab: string, productId: string)=>void) | undefined;
export function setNavigation(fn: typeof navigation) { navigation=fn; }
    let selectedCategory = null;
    let selectedRitual = null;
    let activeView = 'storefront'; // 'storefront' | 'account' | 'cart' | 'checkout' | 'orders' | 'login' | 'deals' | 'catalog' | 'pdp'
    let activeAccountTab = 'overview';
    let activePdpId = 'p1';
    let activePdpThumb = 0;
    let activePdpTab = 'desc'; // 'desc' | 'info' | 'reviews'
    let pdpQty = 1;
    let savedVouchers = ['FREESHIP'];
    let dealsFilterCat = 'all';
    let orderStatusTab = 'all';
    let orderSearchQuery = '';
    let orderFilterSelect = 'all';
    let orderDateFrom = '';
    let orderDateTo = '';
    let orderPage = 1;
    let authMode = 'login'; // 'login' | 'register'
    let showAuthPassword = false;
    let modalQty = 1;
    let unreadNotifs = true;
    let appliedCoupon = customer.remote ? null : { code: 'FREESHIP', amount: 20000 };
    let checkoutPayMethod = 'cod';
    let currentHeroSlide = 0;
    let heroAutoTimer = null;



    const userProfile = auth.profile;
    const addresses = auth.addresses;
    const orders = orderState.orders;
    let selectedPayment = auth.payment;
    let cart = (() => {
      if(customer.remote)return [];
      try {
        const saved = JSON.parse(localStorage.getItem('dop_v2_cart'));
        if (Array.isArray(saved)) return saved;
      } catch (_) {}
      return [
        { id: 'p1', qty: 2, checked: true, stock: 50 },
        { id: 'p2', qty: 1, checked: true, stock: 40 },
        { id: 'p5', qty: 2, checked: true, stock: 35 }
      ];
    })();

    let wishlist = (() => {
      if(customer.remote)return [];
      try {
        const saved = JSON.parse(localStorage.getItem('dop_v2_wish'));
        return Array.isArray(saved) ? saved : ['p1', 'p2', 'p3', 'p5'];
      } catch (_) {
        return ['p1', 'p2', 'p3', 'p5'];
      }
    })();

    function formatMoney(n) {
      return Number(n || 0).toLocaleString('vi-VN') + 'đ';
    }

    function showToast(msg) {
      const el = document.getElementById('toast');
      if (!el) return;
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(window.__toastTimer);
      window.__toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
    }

    function openStorefrontSection(sectionId) {
      switchView('storefront');
      setTimeout(() => scrollToSection(sectionId), 30);
    }

    function getStoreHoursStatus() {
      const now = new Date();
      const mins = now.getHours() * 60 + now.getMinutes();
      const isOpen = mins >= (8 * 60 + 30) && mins <= (17 * 60 + 30);
      return isOpen
        ? {
            isOpen: true,
            shortText: '🟢 Đang mở cửa (8:30 – 17:30) • Giao ngay trong 2h',
            checkoutBadge: '🟢 Đang mở cửa (8:30 – 17:30) • Dự kiến giao tận văn phòng trong 2 giờ'
          }
        : {
            isOpen: false,
            shortText: '🕒 Ngoài giờ (8:30 – 17:30) • Đặt trước giao 8:30 sáng mai',
            checkoutBadge: '🕒 Ngoài giờ hành chính (8:30 – 17:30) • Đơn sẽ được giao từ 8:30 sáng mai'
          };
    }

    function updateStoreHoursUI() {
      const status = getStoreHoursStatus();
      const stripEl = document.getElementById('top-strip-hours');
      if (stripEl) stripEl.textContent = status.shortText;
    }

    function computeCartTotals() { return calculateCartTotals(cart, PRODUCTS, appliedCoupon); }

    function toggleCartItemCheck(id) {
      
      const item = cart.find(x => x.id === id);
      if (!item) return;
      item.checked = item.checked === false ? true : false;
      persist();
      renderCartPage();
    }

    function toggleAllCartChecks() {
      const allChecked = cart.length > 0 && cart.every(x => x.checked !== false);
      cart.forEach(x => { x.checked = !allChecked; });
      persist();
      renderCartPage();
    }

    function removeCartItem(id) {
      if(customer.remote){void remoteMutation(id,0,true);return;}
      cart = cart.filter(x => x.id !== id);
      persist();
      refreshBadges();
      renderCartPage();
      showToast('Đã xóa sản phẩm khỏi giỏ');
    }

    function removeSelectedCartItems() {
      if(customer.remote){void removeRemoteSelected();return;}
      const before = cart.length;
      cart = cart.filter(x => x.checked === false);
      if (cart.length === before) {
        showToast('Chưa chọn sản phẩm nào để xóa');
        return;
      }
      persist();
      refreshBadges();
      renderCartPage();
      showToast('Đã xóa các sản phẩm đã chọn');
    }

    function openCouponModal() {
      document.getElementById('account-modal-title').textContent = 'Mã giảm giá DOP Mart';
      document.getElementById('account-modal-body').innerHTML = `
        <div class="form-group">
          <label class="form-label">Nhập mã ưu đãi</label>
          <div style="display: flex; gap: 8px;">
            <input id="coupon-code-input" class="form-input" type="text" placeholder="VD: DOP10K" value="${appliedCoupon ? appliedCoupon.code : ''}" />
            <button class="btn-pill-primary" style="height: 40px; padding: 0 18px; flex-shrink: 0;" onclick="applyCouponCode()">Áp dụng</button>
          </div>
        </div>
        <div style="display: flex; flex-direction: column; gap: 8px; margin-top: 12px;">
          <div class="acc-addr-item" style="align-items: center; cursor: pointer;" onclick="document.getElementById('coupon-code-input').value='DOP10K'; applyCouponCode();">
            <div>
              <div style="font-weight: 700; font-size: 13px; color: var(--primary);">DOP10K</div>
              <div style="font-size: 12px; color: var(--text-muted);">Giảm trực tiếp 10.000đ cho đơn hàng</div>
            </div>
            <span class="acc-action-link">Dùng mã</span>
          </div>
          <div class="acc-addr-item" style="align-items: center; cursor: pointer;" onclick="document.getElementById('coupon-code-input').value='FREESHIP'; applyCouponCode();">
            <div>
              <div style="font-weight: 700; font-size: 13px; color: var(--primary);">FREESHIP</div>
              <div style="font-size: 12px; color: var(--text-muted);">Miễn phí giao nhanh 2 giờ (20.000đ)</div>
            </div>
            <span class="acc-action-link">Đang áp dụng</span>
          </div>
        </div>
      `;
      openModal('account-modal');
    }

    function applyCouponCode() {
      if(customer.remote){showToast('Nhập voucher tại trang thanh toán');return;}
      const code = (document.getElementById('coupon-code-input').value || '').trim().toUpperCase();
      if (!code) {
        appliedCoupon = null;
      } else if (code === 'DOP10K') {
        appliedCoupon = { code: 'DOP10K', amount: 10000 };
        showToast('Đã áp dụng mã DOP10K (-10.000đ)');
      } else if (code === 'FREESHIP') {
        appliedCoupon = { code, amount: 20000 };
      } else {
        showToast('Mã giảm giá không hợp lệ'); return;
      }
      closeModal('account-modal');
      if (activeView === 'cart') renderCartPage();
      if (activeView === 'checkout') renderCheckoutPage();
    }

    function proceedToCheckout() {
      const { selectedItems } = computeCartTotals();
      if (!selectedItems.length) {
        showToast('Vui lòng chọn ít nhất 1 sản phẩm để thanh toán');
        return;
      }
      switchView('checkout');
    }

    /* Render Cart Page matching 6331.png top */
    function renderCartPage() { refreshBadges(); }

    function renderCheckoutPage() { refreshBadges(); }

    function selectCheckoutPay(id) {
      checkoutPayMethod = id;
      renderCheckoutPage();
    }

    function toggleAccountView() {
      if (activeView === 'account') {
        switchView('storefront');
      } else {
        switchView('account', 'overview');
      }
    }

    function submitCheckoutOrder(form, payment) {
      if(customer.remote){showToast('Sử dụng nút đặt hàng tại trang thanh toán');return;}
      const name = (form.name || '').trim();
      const phone = (form.phone || '').trim();
      const street = (form.street || '').trim();
      if (!name || !phone || !street) {
        showToast('Vui lòng điền đầy đủ thông tin giao hàng');
        return;
      }

      const { selectedItems, grandTotal } = computeCartTotals();
      if (!selectedItems.length) {
        showToast('Không có sản phẩm nào để đặt hàng');
        return;
      }

      const summary = selectedItems.map(x => `${x.qty}x ${x.product.name}`).join(', ');
      const newOrderId = 'DOP' + new Date().toISOString().slice(2, 10).replace(/-/g, '') + '-' + Math.floor(1000 + Math.random() * 9000);

      orders.unshift({
        id: newOrderId,
        dateLabel: 'Hôm nay • Vừa đặt',
        isoDate: new Date().toISOString().slice(0, 10),
        statusKey: 'pending',
        status: 'Chờ xác nhận',
        statusNote: 'Đang xử lý đơn hàng',
        items: selectedItems.map(x => ({ id: x.id, qty: x.qty })),
        itemsSummary: summary,
        delivery: {...form}, payment,
        total: grandTotal
      });
      localStorage.setItem('dop_v2_orders', JSON.stringify(orders));

      if (form.save) {
        const detail = [street, form.ward, form.city].filter(Boolean).join(', ');
        if (!addresses.some(a => a.detail === detail)) { addresses.push({id:'addr'+Date.now(),label:'Địa chỉ giao hàng',detail,isDefault:false,type:'home'}); localStorage.setItem('dop_v2_addr',JSON.stringify(addresses)); }
      }
      // Remove ordered items from cart
      const orderedIds = new Set(selectedItems.map(x => x.id));
      cart = cart.filter(x => !orderedIds.has(x.id));
      appliedCoupon = null;
      persist();
      refreshBadges();

      showToast('🎉 Đặt hàng thành công! Mã đơn #' + newOrderId);
      switchView('orders');
    }

    /* Crisp Inline SVGs for Avatar, Bag Mascot, and Gift Box matching 6335.png */
    function getUserAvatarSvg() {
      return `<svg viewBox="0 0 120 120" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="avBg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#D6CFC4"/>
            <stop offset="100%" stop-color="#B8AFA2"/>
          </linearGradient>
        </defs>
        <rect width="120" height="120" fill="url(#avBg)"/>
        <path d="M24 120 C26 94 42 84 62 84 C82 84 96 94 98 120 Z" fill="#1E1B18"/>
        <rect x="52" y="68" width="16" height="20" rx="7" fill="#E8BEA2"/>
        <ellipse cx="58" cy="52" rx="18" ry="22" fill="#F2CCB2"/>
        <path d="M40 48 C39 30 52 22 68 25 C80 28 82 40 77 48 C72 39 58 36 46 43 Z" fill="#1C1917"/>
        <circle cx="51" cy="51" r="2" fill="#1C1917"/>
        <path d="M46 61 Q52 64 57 61" stroke="#B97A57" stroke-width="1.8" stroke-linecap="round" fill="none"/>
      </svg>`;
    }

    function getBagMascotSvg() {
      return `<svg width="165" height="132" viewBox="0 0 180 145" fill="none" xmlns="http://www.w3.org/2000/svg">
        <!-- Yellow sparkle dashes -->
        <g stroke="#F59E0B" stroke-width="3.2" stroke-linecap="round">
          <line x1="22" y1="42" x2="38" y2="54"/>
          <line x1="34" y1="24" x2="44" y2="42"/>
          <line x1="12" y1="62" x2="32" y2="66"/>
        </g>
        <!-- Mascot Arms & Legs -->
        <path d="M62 78 C46 72 38 62 42 52" stroke="#17140D" stroke-width="3.5" stroke-linecap="round"/>
        <circle cx="42" cy="50" r="5" fill="#FFFFFF" stroke="#17140D" stroke-width="2.5"/>
        <path d="M138 78 C154 72 162 60 158 50" stroke="#17140D" stroke-width="3.5" stroke-linecap="round"/>
        <circle cx="158" cy="48" r="5" fill="#FFFFFF" stroke="#17140D" stroke-width="2.5"/>
        <path d="M84 114 V130 H74" stroke="#17140D" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M116 114 V130 H126" stroke="#17140D" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
        <!-- Shopping Bag Handle -->
        <path d="M82 46 C82 28 118 28 118 46" stroke="#17140D" stroke-width="3.5" stroke-linecap="round"/>
        <!-- Red Shopping Bag Body -->
        <path d="M64 46 H136 L142 108 C143 113 139 117 134 117 H66 C61 117 57 113 58 108 L64 46 Z" fill="#FF5B57" stroke="#17140D" stroke-width="2.5"/>
        <!-- Cute Eyes & Smile -->
        <ellipse cx="89" cy="76" rx="7" ry="9" fill="#FFFFFF" stroke="#17140D" stroke-width="2"/>
        <ellipse cx="111" cy="76" rx="7" ry="9" fill="#FFFFFF" stroke="#17140D" stroke-width="2"/>
        <circle cx="90" cy="76" r="3" fill="#17140D"/>
        <circle cx="110" cy="76" r="3" fill="#17140D"/>
        <path d="M92 92 Q100 100 108 92" stroke="#17140D" stroke-width="2.5" stroke-linecap="round" fill="none"/>
      </svg>`;
    }

    function getGiftBoxSvg(size = 56) {
      return `<svg width="${size}" height="${size}" viewBox="0 0 72 72" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="14" y="28" width="44" height="34" rx="6" fill="#FF5B57"/>
        <rect x="11" y="20" width="50" height="10" rx="4" fill="#FF7571"/>
        <rect x="32" y="20" width="8" height="42" fill="#FFC531"/>
        <path d="M36 20 C26 10 18 14 22 20 Z" fill="#FFC531"/>
        <path d="M36 20 C46 10 54 14 50 20 Z" fill="#FFC531"/>
      </svg>`;
    }

    /* Render Account Sidebar & Main View */
    function renderAccountDashboard() {}
    function renderAccountSubtab() { return ""; }
    function selectAccountTab(tab) { if(tab === 'orders') switchView('orders'); else switchView('account',tab); }

    function choosePayment(method) {
      selectedPayment = method; auth.payment = method;
      localStorage.setItem('dop_v2_pay', method);
      renderAccountDashboard();
      const labels = {
        qr: 'Đã chọn Chuyển khoản ngân hàng (VietQR)',
        cod: 'Đã chọn Thanh toán khi nhận hàng (COD)',
        ewallet: 'Đã chọn Ví điện tử (MoMo / ZaloPay)',
        card: 'Đã chọn Thẻ ATM / Visa / Mastercard'
      };
      showToast(labels[method] || 'Đã cập nhật phương thức thanh toán');
    }

    function addAllWishlistToCart() {
      const items = PRODUCTS.filter(p => wishlist.includes(p.id));
      if (!items.length) return;
      items.forEach(p => {
        const found = cart.find(c => c.id === p.id);
        if (found) {
          found.qty += 1;
          found.checked = true;
        } else {
          cart.push({ id: p.id, qty: 1, checked: true, stock: 45 });
        }
      });
      persist();
      refreshBadges();
      showToast(`Đã thêm ${items.length} sản phẩm yêu thích vào giỏ`);
    }

    function getCategorySvg(id) {
      const map = {
        drinks: `<svg width="36" height="36" viewBox="0 0 40 40" fill="none"><path d="M13 13H27L25 32C24.8 33.4 23.6 34.5 22.2 34.5H17.8C16.4 34.5 15.2 33.4 15 32L13 13Z" fill="#FF8A65" stroke="#17140D" stroke-width="2"/><path d="M11 13H29" stroke="#17140D" stroke-width="2.2" stroke-linecap="round"/><path d="M21 13L25 6H29" stroke="#17140D" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
        snacks: `<svg width="36" height="36" viewBox="0 0 40 40" fill="none"><rect x="11" y="7" width="18" height="26" rx="4" fill="#FFC531" stroke="#17140D" stroke-width="2"/><circle cx="20" cy="20" r="5" fill="#FF5B57"/></svg>`,
        noodles: `<svg width="36" height="36" viewBox="0 0 40 40" fill="none"><path d="M9 18H31L28 30C27.5 32 25.8 33.5 23.8 33.5H16.2C14.2 33.5 12.5 32 12 30L9 18Z" fill="#FF7043" stroke="#17140D" stroke-width="2"/><path d="M13 18C13 13 17 11 20 14C23 11 27 13 27 18" stroke="#FFC531" stroke-width="2.5" stroke-linecap="round"/></svg>`,
        candy: `<svg width="36" height="36" viewBox="0 0 40 40" fill="none"><ellipse cx="20" cy="20" rx="8" ry="6" fill="#FF75A0" stroke="#17140D" stroke-width="2"/><path d="M12 20L6 15V25L12 20ZM28 20L34 15V25L28 20Z" fill="#FFC531" stroke="#17140D" stroke-width="1.8" stroke-linejoin="round"/></svg>`,
        dry: `<svg width="36" height="36" viewBox="0 0 40 40" fill="none"><rect x="12" y="13" width="16" height="20" rx="5" fill="#FBBF24" stroke="#17140D" stroke-width="2"/><rect x="14" y="9" width="12" height="5" rx="2" fill="#FFFFFF" stroke="#17140D" stroke-width="2"/></svg>`,
        combo: `<svg width="36" height="36" viewBox="0 0 40 40" fill="none"><path d="M9 14L20 9L31 14V27L20 32L9 27V14Z" fill="#FDE68A" stroke="#17140D" stroke-width="2" stroke-linejoin="round"/><path d="M9 14L20 19L31 14M20 19V32" stroke="#17140D" stroke-width="2"/></svg>`,
        sale: `<svg width="36" height="36" viewBox="0 0 40 40" fill="none"><path d="M14 8H26L31 15V30C31 31.7 29.7 33 28 33H12C10.3 33 9 31.7 9 30V15L14 8Z" fill="#FF5B57" stroke="#17140D" stroke-width="2" stroke-linejoin="round"/><circle cx="20" cy="14" r="2.2" fill="#FFFFFF"/><text x="20" y="27" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-weight="800" font-size="11">%</text></svg>`
      };
      return map[id] || map.snacks;
    }

    function getCartBasketSvg() {
      return `<svg width="215" height="150" viewBox="0 0 240 165" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="64" y="16" width="24" height="58" rx="6" transform="rotate(-10 64 16)" fill="#DC2626"/>
        <rect x="92" y="12" width="36" height="64" rx="5" fill="#FACC15"/>
        <ellipse cx="144" cy="48" rx="22" ry="6" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="2"/>
        <path d="M124 52 H164 L158 92 H130 Z" fill="#F43F5E"/>
        <path d="M44 82 H196 L184 142 C182 149 176 154 169 154 H71 C64 154 58 149 56 142 L44 82 Z" fill="#FF5B57"/>
        <rect x="38" y="76" width="164" height="12" rx="6" fill="#FF7571"/>
        <text x="120" y="116" text-anchor="middle" fill="#FFFFFF" font-family="Be Vietnam Pro, Inter, sans-serif" font-weight="800" font-size="16">DOP</text>
        <text x="120" y="135" text-anchor="middle" fill="#FFFFFF" font-family="Be Vietnam Pro, Inter, sans-serif" font-weight="700" font-size="14">Mart</text>
      </svg>`;
    }

    function getCheckoutBagSvg() {
      return `<svg width="215" height="155" viewBox="0 0 240 170" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M68 58 C68 34 112 34 112 58" stroke="#FF5B57" stroke-width="6" stroke-linecap="round"/>
        <path d="M42 58 H138 L148 148 C149 154 144 158 138 158 H42 C36 158 31 154 32 148 L42 58 Z" fill="#FF5B57"/>
        <text x="88" y="112" text-anchor="middle" fill="#FFFFFF" font-family="Be Vietnam Pro, Inter, sans-serif" font-weight="800" font-size="18">DOP</text>
        <text x="88" y="133" text-anchor="middle" fill="#FFFFFF" font-family="Be Vietnam Pro, Inter, sans-serif" font-weight="700" font-size="16">Mart</text>
        <rect x="124" y="34" width="64" height="84" rx="10" transform="rotate(8 124 34)" fill="#FFFFFF" stroke="#E5E2DC" stroke-width="2"/>
        <circle cx="176" cy="112" r="20" fill="#22C55E"/>
        <path d="M167 112 L173 118 L185 106" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;
    }

    /* Hero Red Shopping Basket Cutout matching 6341.jpg */
    function saveAndApplyVoucher(code,amount) {if(customer.remote){if(!dealsState.saved.includes(code))dealsState.saved.push(code);appliedCoupon={code,amount:0};refreshBadges();showToast("Đã chọn mã "+code+"; kiểm tra tại thanh toán");return;}if(!dealsState.saved.includes(code))dealsState.saved.push(code);appliedCoupon={code,amount};refreshBadges();showToast(`Đã lưu & áp dụng mã ${code} (-${formatMoney(amount)})`);}
    function renderDealsPage() {} // Vue owns the page
    function copyGroupOrderInvite() {
      const { selectedItems, grandTotal } = computeCartTotals();
      const itemNames = selectedItems.slice(0, 3).map(x => x.product.name).join(', ');
      const inviteText = `🏢 [DOP Mart - Đặt chung văn phòng 8:30–17:30]\nMình đang gom đơn ăn vặt (${itemNames || 'Snack & Đồ uống'} • Tạm tính ${formatMoney(grandTotal)}). Ai đặt thêm nhắn mình gom chung để được Freeship tận bàn nhé!`;
      try {
        const ta = document.createElement('textarea');
        ta.value = inviteText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      } catch (_) {}
      showToast('🤝 Đã sao chép lời mời gom đơn gửi nhóm chat công ty!');
    }

    const mountedGrids = new Map<string, { app: App; el: HTMLElement }>();
    function renderGrid(targetId: string, items: Product[]) {
      for (const [key, mounted] of mountedGrids) {
        if (!mounted.el.isConnected || key === targetId) {
          mounted.app.unmount(); mountedGrids.delete(key);
        }
      }
      const el = document.getElementById(targetId);
      if (!el) return;
      const app = createApp(ProductGrid, { items: items || [], onOpen: openDetail, onWish: toggleWish, onAdd: addToCart });
      app.mount(el); mountedGrids.set(targetId, { app, el });
    }

    function addToCart(id, qty = 1) {
      if(customer.remote){void remoteMutation(id,qty);return;}
      const p = PRODUCTS.find(x => x.id === id);
      if (!p) return;
      const found = cart.find(x => x.id === id);
      if (found) {
        found.qty = Math.min(found.stock || 45, found.qty + Math.max(1, Math.floor(Number(qty) || 1)));
        found.checked = true;
      } else {
        cart.push({ id, qty: Math.min(45, Math.max(1, Math.floor(Number(qty) || 1))), checked: true, stock: 45 });
      }
      persist();
      refreshBadges();
      if (activeView === 'cart') renderCartPage();
      if (activeView === 'checkout') renderCheckoutPage();
      showToast('Đã thêm ' + p.name + ' vào giỏ');
    }

    function changeCart(id, d) {
      if(customer.remote){void remoteMutation(id,d);return;}
      const idx = cart.findIndex(x => x.id === id);
      if (idx === -1) return;
      cart[idx].qty = Math.min(cart[idx].stock || 45, cart[idx].qty + d);
      if (cart[idx].qty <= 0) cart.splice(idx, 1);
      persist();
      refreshBadges();
      renderCart();
      if (activeView === 'cart') renderCartPage();
      if (activeView === 'checkout') renderCheckoutPage();
    }

    function openCart() {
      switchView('cart');
    }

    function renderCart() {
      const body = document.getElementById('cart-body');
      if (!cart.length) {
        body.innerHTML = `
          <div style="text-align: center; padding: 24px 8px; color: var(--text-muted);">
            <p style="margin-bottom: 14px;">Giỏ hàng của bạn đang trống.</p>
            <button class="btn-pill-primary" onclick="closeModal('cart-modal'); scrollToSection('new-shelf');">Mua ngay →</button>
          </div>
        `;
        return;
      }

      let sum = 0;
      const rows = cart.map(item => {
        const p = PRODUCTS.find(x => x.id === item.id);
        if (!p) return '';
        sum += p.price * item.qty;
        return `
          <div class="cart-row">
            <img class="cart-thumb" src="${makeProductSvgDataUrl(p.artType)}" alt="${p.name}" />
            <div style="flex: 1; min-width: 0;">
              <div style="font-size: 13.5px; font-weight: 600;">${p.name}</div>
              <div style="font-size: 12.5px; color: var(--primary); font-weight: 700;">${formatMoney(p.price)}</div>
            </div>
            <div class="qty-box-sm">
              <button onclick="changeCart('${p.id}', -1)">−</button>
              <span>${item.qty}</span>
              <button onclick="changeCart('${p.id}', 1)">+</button>
            </div>
          </div>
        `;
      }).join('');

      const freeshipLeft = Math.max(0, 199000 - sum);
      body.innerHTML = `
        <div style="background: var(--accent-soft); border-radius: 12px; padding: 8px 12px; font-size: 12px; margin-bottom: 10px;">
          ${freeshipLeft === 0
            ? '🎉 Bạn đã được <strong>Freeship</strong> cho đơn hàng này!'
            : `Mua thêm <strong>${formatMoney(freeshipLeft)}</strong> để được <strong>Freeship</strong>!`}
        </div>
        <div>${rows}</div>
        <div style="display: flex; align-items: center; justify-content: space-between; margin-top: 14px;">
          <span style="font-size: 14px; font-weight: 600;">Tổng cộng</span>
          <span style="font-size: 18px; font-weight: 800; color: var(--primary);">${formatMoney(sum)}</span>
        </div>
        <button class="btn-pill-primary" style="width: 100%; margin-top: 14px;" onclick="placeOrder()">
          Đặt hàng ngay →
        </button>
      `;
    }

    function placeOrder() {
 if(customer.remote){switchView('login');return;} closeModal('cart-modal'); proceedToCheckout(); }

    function openWishlist() {
      switchView('account', 'wishlist');
    }

    function openCollection(title, mode) {
      if (mode === 'new') {
        catalog.category = 'all';
        catalog.quick = 'new'; catalog.page = 1;
        switchView('catalog');
        return;
      }
      if (mode === 'combo') {
        catalog.category = 'combo'; catalog.page = 1;
        catalog.quick = 'all';
        switchView('catalog');
        return;
      }
      if (mode === 'sale') {
        catalog.category = 'all';
        catalog.quick = 'sale'; catalog.page = 1;
        switchView('catalog');
        return;
      }
      if (mode === 'featured') {
        catalog.category = 'all';
        catalog.quick = 'featured'; catalog.page=1;
        switchView('catalog');
        return;
      }
      document.getElementById('collection-title').textContent = title;
      renderGrid('collection-grid', PRODUCTS);
      openModal('collection-modal');
    }
    function toggleWish(id) {
      if(customer.remote){void remoteWish(id);return;}
      const idx = wishlist.indexOf(id);
      if (idx > -1) {
        wishlist.splice(idx, 1);
        showToast('Đã xóa khỏi yêu thích');
      } else {
        wishlist.push(id);
        showToast('Đã lưu vào yêu thích');
      }
      persist();
      refreshBadges();
      if (activeView === 'catalog') renderCatalogPage();
      if (activeView === 'pdp') renderPdpPage();
      if (activeView === 'deals') renderDealsPage();
    }

    function handleSearch(val) {
      const desktopInput = document.getElementById('desktop-search');
      const mobileInput = document.getElementById('mobile-search');
      if (desktopInput && desktopInput.value !== val) desktopInput.value = val;
      if (mobileInput && mobileInput.value !== val) mobileInput.value = val;

      const dClear = document.getElementById('desktop-search-clear');
      const mClear = document.getElementById('mobile-search-clear');
      if (dClear) dClear.style.display = val.trim() ? 'inline-flex' : 'none';
      if (mClear) mClear.style.display = val.trim() ? 'inline-flex' : 'none';

      homeState.query=val;
      if(val.trim() && activeView!=='storefront')switchView('storefront');
    }

    function clearSearch() {
      
      handleSearch('');
    }

    function toggleMobileSearch() {
      const bar = document.getElementById('mobile-search-bar');
      bar.classList.toggle('open');
      if (bar.classList.contains('open')) {
        setTimeout(() => document.getElementById('mobile-search').focus(), 50);
      }
    }

    function toggleDrawer(open) {
      document.getElementById('drawer-backdrop').classList.toggle('open', open);
      document.getElementById('mobile-drawer').classList.toggle('open', open);
    }

    function setMobileNav(key) {
      ['home', 'products', 'wishlist', 'orders', 'account'].forEach(k => {
        const el = document.getElementById('mnav-' + k);
        if (el) el.classList.toggle('active', k === key);
      });
    }

    function handleMobileNav(key) {
      setMobileNav(key);
      if (key === 'home') {
        switchView('storefront');
        scrollToSection('top');
      } else if (key === 'products') {
        switchView('catalog');
      } else if (key === 'wishlist') {
        switchView('account', 'wishlist');
      } else if (key === 'orders') {
        switchView('orders');
      } else if (key === 'account') {
        switchView('account', 'overview');
      }
    }

    function scrollToSection(id) {
      if (id === 'top') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function openModal(id) {
      document.getElementById(id).classList.add('open');
    }

    function closeModal(id) {
      document.getElementById(id).classList.remove('open');
    }

    function backdropClose(e, id) {
      if (e.target && e.target.id === id) closeModal(id);
    }

    function persist() {
      if(customer.remote)return;
      try {
        localStorage.setItem('dop_v2_cart', JSON.stringify(cart));
        localStorage.setItem('dop_v2_wish', JSON.stringify(wishlist));
      } catch (_) {}
    }

    function refreshBadges() {
      checkoutState.coupon = appliedCoupon;
      commerce.cart = cart.map(item => ({ ...item }));
      commerce.wishlist = [...wishlist];

    }

    function switchView(viewName, subTab = 'overview') {
      activeView = viewName; checkoutState.view = viewName;
      navigation?.(viewName, subTab, activePdpId);
      if (subTab) { activeAccountTab = subTab; auth.tab = subTab; }

      const accBtn = document.getElementById('hdr-account-btn');
      if (accBtn) accBtn.classList.toggle('account-active', viewName === 'account');

      const prodLink = document.getElementById('nav-products-link');
      if (prodLink) prodLink.classList.toggle('nav-pill-active', viewName === 'catalog' || viewName === 'pdp');

      const dealsLink = document.getElementById('nav-deals-link');
      if (dealsLink) dealsLink.classList.toggle('nav-pill-active', viewName === 'deals');

      if (viewName === 'account') renderAccountDashboard();
      if (viewName === 'cart') renderCartPage();
      if (viewName === 'checkout') renderCheckoutPage();
      if (viewName === 'orders') renderOrdersPage();
      if (viewName === 'login') renderLoginPage();
      if (viewName === 'deals') renderDealsPage();
      if (viewName === 'catalog') renderCatalogPage();
      if (viewName === 'pdp') renderPdpPage();

      if (viewName === 'orders') setMobileNav('orders');
      else if (viewName === 'account') setMobileNav(subTab === 'wishlist' ? 'wishlist' : 'account');
      else if (viewName === 'catalog' || viewName === 'pdp') setMobileNav('products');
      else if (viewName === 'storefront' || viewName === 'deals') setMobileNav('home');

      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function openDetail(id) {
      if(!PRODUCTS.length){showToast("Chưa có sản phẩm");return;}
      id = PRODUCTS.some(p => p.id === id) ? id : PRODUCTS[0].id; activePdpId = id; checkoutState.productId = id;
      activePdpThumb = 0;
      activePdpTab = 'desc';
      pdpQty = 1;
      switchView('pdp');
    }

    function renderCatalogPage() { /* CatalogPage owns rendering. */ }

    function renderPdpPage() { refreshBadges(); }

    function renderOrdersPage() {}
    function rebuyOrder(orderId) {
      const ord = orders.find(o => o.id === orderId);
      if (!ord || !Array.isArray(ord.items)) return;
      ord.items.forEach(it => {
        const found = cart.find(c => c.id === it.id);
        if (found) {
          found.qty += it.qty;
          found.checked = true;
        } else {
          cart.push({ id: it.id, qty: it.qty, checked: true, stock: 45 });
        }
      });
      persist();
      refreshBadges();
      showToast('Đã thêm lại sản phẩm từ đơn #' + orderId + ' vào giỏ');
      switchView('cart');
    }

    function renderLoginPage() {}
    function submitAuthForm() {
 if(customer.remote){switchView('login');return;}
      showToast(authMode === 'register' ? '🎉 Đăng ký thành công! Chào mừng ' + userProfile.name : '👋 Đăng nhập thành công!');
      switchView('account', 'overview');
    }

    function openEditProfileModal() {
      document.getElementById('account-modal-title').textContent = 'Chỉnh sửa thông tin cá nhân';
      document.getElementById('account-modal-body').innerHTML = `
        <div class="form-group">
          <label class="form-label">Họ và tên</label>
          <input id="prof-name" class="form-input" type="text" value="${userProfile.name}" />
        </div>
        <div class="form-group">
          <label class="form-label">Số điện thoại</label>
          <input id="prof-phone" class="form-input" type="text" value="${userProfile.phone}" />
        </div>
        <div class="form-group">
          <label class="form-label">Email</label>
          <input id="prof-email" class="form-input" type="email" value="${userProfile.email}" />
        </div>
        <div class="form-group">
          <label class="form-label">Ngày sinh</label>
          <input id="prof-dob" class="form-input" type="text" value="${userProfile.dob}" />
        </div>
        <button class="btn-pill-primary" style="width: 100%; margin-top: 8px;" onclick="saveProfileModal()">Lưu thay đổi</button>
      `;
      openModal('account-modal');
    }

    function saveProfileModal() {
      userProfile.name = (document.getElementById('prof-name').value || '').trim() || userProfile.name;
      userProfile.phone = (document.getElementById('prof-phone').value || '').trim() || userProfile.phone;
      userProfile.email = (document.getElementById('prof-email').value || '').trim() || userProfile.email;
      userProfile.dob = (document.getElementById('prof-dob').value || '').trim() || userProfile.dob;
      localStorage.setItem('dop_v2_user', JSON.stringify(userProfile));
      closeModal('account-modal');
      renderAccountDashboard();
      showToast('Đã cập nhật thông tin cá nhân');
    }

    function openAddAddressModal() {
      document.getElementById('account-modal-title').textContent = 'Thêm địa chỉ nhận hàng';
      document.getElementById('account-modal-body').innerHTML = `
        <div class="form-group">
          <label class="form-label">Tên gợi nhớ (VD: Nhà riêng, Công ty)</label>
          <input id="addr-label" class="form-input" type="text" placeholder="Nhà riêng" />
        </div>
        <div class="form-group">
          <label class="form-label">Địa chỉ chi tiết</label>
          <input id="addr-detail" class="form-input" type="text" placeholder="Số nhà, tên đường, phường/xã, Hà Nội" />
        </div>
        <button class="btn-pill-primary" style="width: 100%; margin-top: 8px;" onclick="saveNewAddress()">Thêm địa chỉ</button>
      `;
      openModal('account-modal');
    }

    function saveNewAddress() {
      const label = (document.getElementById('addr-label').value || '').trim() || 'Địa chỉ mới';
      const detail = (document.getElementById('addr-detail').value || '').trim();
      if (!detail) {
        showToast('Vui lòng nhập địa chỉ chi tiết');
        return;
      }
      addresses.push({
        id: 'addr' + Date.now(),
        label,
        detail,
        isDefault: addresses.length === 0,
        type: 'home'
      });
      localStorage.setItem('dop_v2_addr', JSON.stringify(addresses));
      closeModal('account-modal');
      renderAccountDashboard();
      showToast('Đã thêm địa chỉ nhận hàng mới');
    }

    function setDefaultAddress(id) {
      addresses.forEach(a => { a.isDefault = a.id === id; });
      localStorage.setItem('dop_v2_addr', JSON.stringify(addresses));
      renderAccountDashboard();
      showToast('Đã đặt làm địa chỉ mặc định');
    }

    function deleteAddress(id) {
      if (addresses.length <= 1) {
        showToast('Cần giữ lại ít nhất 1 địa chỉ nhận hàng');
        return;
      }
      addresses.splice(addresses.findIndex(a => a.id === id), 1);
      if (!addresses.some(a => a.isDefault)) addresses[0].isDefault = true;
      localStorage.setItem('dop_v2_addr', JSON.stringify(addresses));
      renderAccountDashboard();
      showToast('Đã xóa địa chỉ');
    }

    function openMemberModal() {
      document.getElementById('account-modal-title').textContent = 'Ưu đãi Thành viên DOP Mart';
      document.getElementById('account-modal-body').innerHTML = `
        <div style="text-align: center; padding: 8px 0 14px;">
          ${getGiftBoxSvg(64)}
          <div style="font-size: 18px; font-weight: 800; margin-top: 8px;">Hạng ${userProfile.tier} • ${userProfile.points} điểm</div>
          <p style="font-size: 13px; color: var(--text-muted); margin-top: 4px;">Tích lũy thêm 80 điểm để nâng hạng Vàng và nhận Freeship mọi đơn hàng!</p>
        </div>
        <button class="btn-pill-primary" style="width: 100%;" onclick="closeModal('account-modal'); switchView('deals');">Khám phá ưu đãi ngay →</button>
      `;
      openModal('account-modal');
    }

    export function initializeStorefront() {
      updateStoreHoursUI();
      cart = cart.filter(item => PRODUCTS.some(p => p.id === item.id) && Number.isFinite(item.qty) && item.qty > 0);
      wishlist = wishlist.filter(id => PRODUCTS.some(p => p.id === id));
      persist();
      refreshBadges();
    }
function openCatalogCategory(id: string) { catalog.category=id; catalog.page=1; switchView("catalog"); }
export const actions = {openCatalogCategory,formatMoney,showToast,openStorefrontSection,getStoreHoursStatus,updateStoreHoursUI,computeCartTotals,toggleCartItemCheck,toggleAllCartChecks,removeCartItem,removeSelectedCartItems,openCouponModal,applyCouponCode,proceedToCheckout,renderCartPage,renderCheckoutPage,selectCheckoutPay,toggleAccountView,submitCheckoutOrder,getUserAvatarSvg,getBagMascotSvg,getGiftBoxSvg,renderAccountDashboard,renderAccountSubtab,selectAccountTab,choosePayment,addAllWishlistToCart,getCategorySvg,makeProductSvgDataUrl,getCartBasketSvg,getCheckoutBagSvg,saveAndApplyVoucher,renderDealsPage,copyGroupOrderInvite,renderGrid,addToCart,changeCart,openCart,renderCart,placeOrder,openWishlist,openCollection,toggleWish,handleSearch,clearSearch,toggleMobileSearch,toggleDrawer,setMobileNav,handleMobileNav,scrollToSection,openModal,closeModal,backdropClose,persist,refreshBadges,switchView,openDetail,renderCatalogPage,renderPdpPage,renderOrdersPage,rebuyOrder,renderLoginPage,submitAuthForm,openEditProfileModal,saveProfileModal,openAddAddressModal,saveNewAddress,setDefaultAddress,deleteAddress,openMemberModal};
export function installHandlers(){Object.assign(window,actions);}

export function checkoutDefaults(): {name:string;phone:string;street:string} { const a=addresses.find(a=>a.isDefault)||addresses[0]; return {name:userProfile.name,phone:userProfile.phone,street:a?a.detail:customer.remote?'':'Số 428 Lạc Long Quân, Phường Tây Hồ, Hà Nội'}; }

export async function reloadRemoteCart(){const rows=await customer.request('/commerce/cart');cart=rows.map(i=>({id:i.productId,qty:i.quantity,checked:cart.find(x=>x.id===i.productId)?.checked??true,stock:PRODUCTS.find(p=>p.id===i.productId)?.inventory?.quantity??i.quantity}));refreshBadges();}
export function clearRemoteCart(){cart=[];wishlist=[];appliedCoupon=null;refreshBadges();}
async function remoteMutation(id,delta,absolute=false){if(!customer.connected.value){switchView('login');return;}if(customer.busy.value)return;customer.busy.value=true;try{const current=cart.find(i=>i.id===id)?.qty||0;const qty=absolute?delta:current+delta;await customer.request('/commerce/cart/'+encodeURIComponent(id),'PUT',{quantity:Math.max(0,Math.min(99,qty))});await reloadRemoteCart();}catch(e){showToast(String(e));}finally{customer.busy.value=false;}}

export async function reloadRemoteWishlist(){const rows=await customer.request('/commerce/wishlist');wishlist=rows.map(x=>x.productId);refreshBadges();}
async function remoteWish(id){if(!customer.connected.value){switchView('login');return;}if(customer.busy.value)return;customer.busy.value=true;try{await customer.request('/commerce/wishlist/'+encodeURIComponent(id),wishlist.includes(id)?'DELETE':'PUT');await reloadRemoteWishlist();}catch(e){showToast(String(e));}finally{customer.busy.value=false;}}
async function removeRemoteSelected(){if(customer.busy.value)return;customer.busy.value=true;try{for(const i of cart.filter(x=>x.checked))await customer.request('/commerce/cart/'+encodeURIComponent(i.id),'PUT',{quantity:0});}catch(e){showToast(String(e));}finally{try{await reloadRemoteCart();}catch(e){showToast(String(e));}customer.busy.value=false;}}
