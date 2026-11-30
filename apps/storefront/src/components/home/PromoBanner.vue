<script setup lang="ts">import {actions} from "../../runtime/storefront";const {openCollection}=actions;</script><template><section class="section-block" id="promo-banners">
<div class="container">
<div class="promo-grid">
<div class="promo-card red">
<div>
<h3 class="promo-title">Combo<br/>Tiết Kiệm</h3>
<p class="promo-sub">Mua theo combo, tiết kiệm hơn mỗi ngày.</p>
<button class="promo-cta" @click="openCollection('Combo Tiết Kiệm', 'combo')">Xem combo →</button>
</div>
<div class="promo-art-wrap" id="promo-combo-slot" @click="openCollection('Combo Tiết Kiệm', 'combo')"><img :src="actions.makeProductSvgDataUrl('combo')" alt="Combo Tiết Kiệm" style="width:112px;height:96px;object-fit:contain;filter:drop-shadow(0 8px 14px rgba(23,20,13,.18))"/></div>
</div>
<div class="promo-card cream">
<div>
<h3 class="promo-title">Ưu đãi tuần này</h3>
<div class="promo-discount-line">
Giảm đến <span class="promo-discount-big">30%</span>
</div>
<p class="promo-sub">Danh sách sản phẩm hot, ưu đãi có hạn!</p>
<button class="promo-cta" @click="openCollection('Ưu đãi tuần này', 'sale')">Lấy mã →</button>
</div>
<div class="promo-art-wrap" id="promo-tag-slot" @click="openCollection('Ưu đãi tuần này', 'sale')">
          <svg width="96" height="96" viewBox="0 0 110 110" fill="none" xmlns="http://www.w3.org/2000/svg">
            <g transform="rotate(-10 55 55)">
              <path d="M32 16 H68 L94 42 L54 82 L20 48 Z" fill="#FF5B57" stroke="#E84A46" stroke-width="2"/>
              <circle cx="36" cy="32" r="5" fill="#FFFFFF"/>
              <text x="58" y="57" text-anchor="middle" fill="#FFFFFF" font-family="Be Vietnam Pro, Inter, sans-serif" font-weight="800" font-size="24">%</text>
            </g>
          </svg>
        </div>
</div>
</div>
</div>
</section></template>

<style scoped>
.promo-cta {
  margin-top: var(--space-3);
  height: var(--space-7);
  padding: 0 var(--space-3-5);
  border-radius: var(--radius-pill);
  border: none;
  background-color: var(--bg-surface);
  color: var(--primary);
  font-size: var(--text-sm);
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  cursor: pointer;
  transition: background-color var(--motion-fast) var(--ease-out), transform var(--motion-fast) var(--ease-out);
}

.promo-cta:hover {
  background-color: var(--bg-page);
  transform: translateY(-1px);
}
</style>