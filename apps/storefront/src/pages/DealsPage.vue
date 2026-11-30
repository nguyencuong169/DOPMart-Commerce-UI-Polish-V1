<script setup lang="ts">import {actions} from '../runtime/storefront';import {dealsState,hotItems} from '../stores/deals';import {vouchers as demoVouchers,catDealCards} from '../data/dealsData';import {cartCount} from '../stores/commerce';import ProductGrid from '../components/ProductGrid.vue';import VoucherCard from '../components/deals/VoucherCard.vue';import DealsFilter from '../components/deals/DealsFilter.vue';import DealsArtwork from '../components/deals/DealsArtwork.vue';import {formatMoney} from '../utils/formatMoney';import {makeProductSvgDataUrl} from '../utils/productArtwork';import {computed,ref,onMounted} from 'vue';import {PRODUCTS} from '../data/mockData';import * as customer from '../services/customer';const vouchers=ref(customer.remote?[]:demoVouchers);const comboDeals=computed(()=>PRODUCTS.filter(p=>p.category==='combo'));onMounted(async()=>{if(customer.remote)try{const rows=await customer.request<{code:string;kind:string;value:number;minimum:number}[]>('/promotions');vouchers.value=rows.map(p=>({code:p.code,title:p.code,desc:`${p.kind==='percent'?p.value+'%':formatMoney(p.value)} · Đơn từ ${formatMoney(p.minimum)}`,amount:p.kind==='percent'?0:p.value,tone:'peach',icon:'🎟',iconBg:'#FAD8D2'}));}catch(e){actions.showToast(String(e));}});function pick(id:string){dealsState.category=id;actions.scrollToSection('deals-hot-shelf');}</script><template><section aria-label="Ưu đãi và khuyến mãi DOP Mart" class="deals-view active" id="deals-view">
        <!-- 1. Hero Banner matching 6333.png -->
        <section class="deals-hero">
          <div class="container">
            <div class="deals-hero-grid">
              <div>
                <div class="deals-pill-badge">🎉 Ưu đãi đặc biệt</div>
                <div>
                  <h1 class="deals-hero-brand">
                    DOP Mart
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#FF5B57" stroke-width="2.6" stroke-linecap="round">
                      <line x1="4" y1="6" x2="14" y2="9"></line>
                      <line x1="6" y1="13" x2="17" y2="13"></line>
                      <line x1="4" y1="20" x2="14" y2="17"></line>
                    </svg>
                  </h1>
                </div>
                <div>
                  <span class="deals-slogan-pill">Shop Happy. Live Colorful.</span>
                </div>
                <p style="margin-top: 18px; font-size: 14.5px; color: var(--text-muted); max-width: 390px; line-height: 1.55;">
                  Hàng ngàn ưu đãi, combo siêu hời mỗi tuần chỉ có tại DOP Mart!
                </p>
                <div style="margin-top: 18px; display: flex; align-items: center; gap: 18px; flex-wrap: wrap;">
                  <button class="btn-pill-primary" @click="actions.scrollToSection('deals-combos-sec')">
                    Săn ưu đãi ngay →
                  </button>
                  <div class="hero-dots" style="margin-top: 0;">
                    <span class="hero-dot active" style="background: var(--primary);"></span>
                    <span class="hero-dot"></span>
                    <span class="hero-dot"></span>
                  </div>
                </div>
              </div>

              <div>
                <DealsArtwork />
              </div>
            </div>

            <!-- 2. Today's Promo Vouchers Strip matching 6333.png -->
            <div class="coupon-strip-card">
              <div style="display: flex; align-items: flex-start; gap: 11px;">
                <span style="width: 36px; height: 36px; border-radius: 10px; background: var(--primary-soft); color: var(--primary); display: inline-flex; align-items: center; justify-content: center; font-size: 18px; flex-shrink: 0;">🎟</span>
                <div>
                  <h2 style="font-size: 17px; font-weight: 800; line-height: 1.2;">Mã ưu đãi hôm nay</h2>
                  <p style="font-size: 12px; color: var(--text-muted); margin-top: 3px; line-height: 1.4;">
                    Sưu tầm mã ngay, tiết kiệm hơn khi mua sắm!
                  </p>
                </div>
              </div>

              <VoucherCard v-for="v in vouchers" :key="v.code" :v="v" :is-saved="dealsState.saved.includes(v.code)" @save="actions.saveAndApplyVoucher"/>
            </div>
          </div>
        </section>

        <!-- 3. 'Combo ưu đãi — Tiết kiệm hơn mỗi ngày' matching 6333.png -->
        <section id="deals-combos-sec" class="section-block">
          <div class="container">
            <div class="section-head" style="align-items: flex-end;">
              <div>
                <h2 class="section-heading" style="display: inline-flex; align-items: center; gap: 6px;">
                  <span>Combo ưu đãi</span>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FF5B57" stroke-width="2.5" stroke-linecap="round">
                    <line x1="4" y1="6" x2="12" y2="8"></line>
                    <line x1="6" y1="12" x2="15" y2="12"></line>
                    <line x1="4" y1="18" x2="12" y2="16"></line>
                  </svg>
                </h2>
                <div style="font-size: 13.5px; font-weight: 600; color: var(--text-main); margin-top: 1px;">Tiết kiệm hơn mỗi ngày</div>
              </div>
              <button class="inline-link" @click="actions.openCollection('Tất cả Combo tiết kiệm', 'combo')">
                Xem tất cả combo →
              </button>
            </div>

            <div class="combo-deals-grid">
              
                <article v-for="c in comboDeals" :key="c.id" class="combo-deal-card" @click="actions.openDetail(c.id)">
                  <div class="combo-media-box">
                    <span class="combo-discount-tag">{{ c.badge }}</span>
                    <img :src="makeProductSvgDataUrl(c.artType)" :alt="c.name" style="max-height: 88px; width: auto;" />
                  </div>
                  <div style="flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: space-between; gap: 8px;">
                    <div style="font-size: 14px; font-weight: 700; color: var(--text-main); line-height: 1.3;">{{ c.name }}</div>
                    <div style="display: flex; align-items: flex-end; justify-content: space-between; gap: 8px;">
                      <div>
                        <div class="price-was" style="font-size: 12px;">{{ formatMoney(c.oldPrice) }}</div>
                        <div class="price-now" style="font-size: 17px;">{{ formatMoney(c.price) }}</div>
                      </div>
                      <button class="cart-add-btn" type="button" title="Thêm combo vào giỏ" @click.stop="actions.addToCart(c.id,1)">
                        <svg viewBox="0 0 24 24">
                          <circle cx="9" cy="21" r="1.1"></circle>
                          <circle cx="20" cy="21" r="1.1"></circle>
                          <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
                        </svg>
                      </button>
                    </div>
                  </div>
                </article>
              
            </div>
          </div>
        </section>

        <!-- 4. 'Ưu đãi theo danh mục' 5-Column Pastel Cards matching 6333.png -->
        <section id="deals-category-sec" class="section-block">
          <div class="container">
            <div class="section-head">
              <h2 class="section-heading" style="display: inline-flex; align-items: center; gap: 6px;">
                <span>Ưu đãi theo danh mục</span>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FF5B57" stroke-width="2.5" stroke-linecap="round">
                  <line x1="4" y1="6" x2="12" y2="8"></line>
                  <line x1="6" y1="12" x2="15" y2="12"></line>
                  <line x1="4" y1="18" x2="12" y2="16"></line>
                </svg>
              </h2>
              <button class="inline-link" @click="actions.scrollToSection('deals-hot-shelf')">
                Xem tất cả ưu đãi →
              </button>
            </div>

            <div class="cat-deals-grid">
              
                <div v-for="card in (customer.remote?[]:catDealCards)" :key="card.id" class="cat-deal-card" :class="card.tone" role="button" tabindex="0" @click="pick(card.id)" @keydown.enter="pick(card.id)">
                  <div style="display: flex; flex-direction: column; justify-content: space-between; z-index: 1; min-width: 0;">
                    <div>
                      <div class="cat-deal-title">{{ card.title }}</div>
                      <div style="font-size: 11.5px; color: var(--text-muted); margin-top: 4px; line-height: 1.3;">{{ card.prefix }}</div>
                      <div class="cat-deal-discount">{{ card.discount }}</div>
                    </div>
                    <span class="cat-deal-arrow">→</span>
                  </div>
                  <div style="display: flex; align-items: flex-end; justify-content: flex-end; flex-shrink: 0;">
                    <img :src="makeProductSvgDataUrl(card.art)" :alt="card.title" style="height: 98px; width: auto; filter: drop-shadow(0 8px 12px rgba(23, 20, 13, 0.12));" />
                  </div>
                </div>
              
            </div>
          </div>
        </section>

        <!-- 5. Expanded Section: 'Săn deal hot trong tuần' with Filter Chips -->
        <section id="deals-hot-shelf" class="section-block">
          <div class="container">
            <div class="section-head" style="flex-wrap: wrap;">
              <div>
                <h2 class="section-heading">Săn deal hot trong tuần</h2>
                <div style="font-size: 13px; color: var(--text-muted); margin-top: 2px;">Số lượng ưu đãi có hạn — Giao nhanh trong 2 giờ tại Hà Nội</div>
              </div>
              <button class="inline-link" @click="actions.switchView('cart')">
                Đến giỏ hàng ({{cartCount}}) →
              </button>
            </div>

            <DealsFilter v-model="dealsState.category"/>

            <div id="deals-hot-grid" class="product-grid"><ProductGrid :items="hotItems" @open="actions.openDetail" @wish="actions.toggleWish" @add="actions.addToCart"/></div>
          </div>
        </section></section></template>