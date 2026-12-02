<script setup lang="ts">
import { actions } from "../../runtime/storefront";
const { openCollection } = actions;
const props = defineProps<{ loading?: boolean }>();
</script>
<template>
  <section class="section-block" id="promo-banners">
    <div class="container">
      <div v-if="props.loading" class="promo-skeleton">
        <div class="skeleton-row skeleton-promo"></div>
        <div class="skeleton-row skeleton-promo"></div>
      </div>
      <div v-else class="promo-grid">
        <div class="promo-card red">
          <div>
            <h3 class="promo-title">Combo<br />Tiết Kiệm</h3>
            <p class="promo-sub">Mua theo combo, tiết kiệm hơn mỗi ngày.</p>
            <button
              class="promo-cta"
              @click="openCollection('Combo Tiết Kiệm', 'combo')"
            >
              Xem combo →
            </button>
          </div>
          <div
            class="promo-art-wrap"
            id="promo-combo-slot"
            @click="openCollection('Combo Tiết Kiệm', 'combo')"
          >
            <img
              :src="actions.makeProductSvgDataUrl('combo')"
              alt="Combo Tiết Kiệm"
              class="promo-art-img"
            />
          </div>
        </div>
        <div class="promo-card cream">
          <div>
            <h3 class="promo-title">Ưu đãi tuần này</h3>
            <div class="promo-discount-line">
              Giảm đến <span class="promo-discount-big">30%</span>
            </div>
            <p class="promo-sub">Danh sách sản phẩm hot, ưu đãi có hạn!</p>
            <button
              class="promo-cta"
              @click="openCollection('Ưu đãi tuần này', 'sale')"
            >
              Lấy mã →
            </button>
          </div>
          <div
            class="promo-art-wrap"
            id="promo-tag-slot"
            @click="openCollection('Ưu đãi tuần này', 'sale')"
          >
            <svg
              width="96"
              height="96"
              viewBox="0 0 110 110"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <g transform="rotate(-10 55 55)">
                <path
                  class="promo-tag-path"
                  d="M32 16 H68 L94 42 L54 82 L20 48 Z"
                  stroke-width="2"
                />
                <circle class="promo-tag-dot" cx="36" cy="32" r="5" />
                <text
                  class="promo-tag-pct"
                  x="58"
                  y="57"
                  text-anchor="middle"
                >
                  %
                </text>
              </g>
            </svg>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.promo-cta {
  margin-top: var(--space-3);
  height: var(--space-7);
  padding: 0 var(--space-3-5);
  border-radius: var(--radius-pill);
  border: none;
  background-color: var(--surface-overlay);
  color: var(--primary);
  font-size: var(--text-sm);
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  cursor: pointer;
  box-shadow: 0 2px 4px rgba(23, 20, 13, 0.1);
  transition:
    background-color var(--motion-fast) var(--ease-out),
    color var(--motion-fast) var(--ease-out),
    transform var(--motion-fast) var(--ease-out);
}

/* Nút trên nền đỏ (Combo Tiết Kiệm): nổi bật rõ, hover nền sữa + text đỏ */
.promo-card.red .promo-cta {
  background-color: #ffffff;
  color: var(--primary);
}

.promo-card.red .promo-cta:hover,
.promo-card.red .promo-cta:focus-visible {
  background-color: var(--color-accent-tint);
  color: var(--primary);
  transform: translateY(-1px);
  box-shadow: 0 4px 8px rgba(23, 20, 13, 0.14);
}
.promo-card.red .promo-cta:focus-visible {
  outline: 2px solid var(--primary);
  outline-offset: 2px;
}

/* Nút trên nền cream (Ưu đãi tuần này) giữ nguyên tone nhẹ */
.promo-card.cream .promo-cta {
  background-color: var(--surface-overlay);
  color: var(--primary);
}

.promo-card.cream .promo-cta:hover {
  background-color: var(--bg-page);
  color: var(--primary);
  transform: translateY(-1px);
}

.promo-art-img {
  height: 100%;
  object-fit: contain;
  margin-right: var(--space-2);
  filter: var(--filter-shadow-soft);
  display: block;
}

.promo-card.red .promo-tag-path {
  fill: var(--primary);
  stroke: var(--primary-hover);
  stroke-width: 2;
}

.promo-card.red .promo-tag-dot {
  fill: var(--surface-overlay);
}

.promo-card.red .promo-tag-pct {
  fill: var(--surface-overlay);
  font-family: var(--font-heading);
  font-weight: 800;
  font-size: 24px;
}
</style>
