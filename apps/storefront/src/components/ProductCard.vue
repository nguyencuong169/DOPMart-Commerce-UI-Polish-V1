<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount } from "vue";
import type { Product } from "../types";
import { commerce } from "../stores/commerce";
import { makeProductSvgDataUrl } from "../utils/productArtwork";
const props = defineProps<{ product: Product; loading?: boolean }>();
const emit = defineEmits<{
  open: [id: string];
  wish: [id: string];
  add: [id: string, qty: number];
}>();
const favorite = computed(() => commerce.wishlist.includes(props.product.id));
const added = ref(false);
const soldOut = computed(()=>props.product.inventory?.quantity === 0);
let timer: ReturnType<typeof setTimeout> | undefined;
import PriceDisplay from "./common/PriceDisplay.vue";
function add() {
  if (soldOut.value) return;
  emit("add", props.product.id, 1);
}
watch(()=>commerce.cart.find(i=>i.id===props.product.id)?.qty||0,(qty,previous)=>{
  if(qty<=previous)return;
  added.value = true;
  clearTimeout(timer);
  timer = setTimeout(() => (added.value = false), 650);
});
onBeforeUnmount(() => clearTimeout(timer));
</script>
<template>
  <article
    class="product-card"
    :class="{ loading: props.loading }"
    
    @click="emit('open', product.id)"
    
  >
    <div class="product-top">
      <span
        v-if="product.isNew"
        class="badge badge-new"
        title="Mới"
      >
        Mới
      </span>
      <span
        v-else-if="product.badge === 'Bán chạy' || product.isFeatured"
        class="badge badge-hot"
        title="Nổi bật"
      >
        Nổi bật
      </span>
      <span
        v-else-if="product.badge"
        class="badge badge-sale"
        :title="product.badge"
      >{{ product.badge }}</span
      >
      <button
        type="button"
        class="wish-btn"
        :class="{ active: favorite }"
        :aria-pressed="favorite"
        :aria-label="`Yêu thích ${product.name}`"
        @click.stop="emit('wish', product.id)"
      >
        <svg
          width="17"
          height="17"
          viewBox="0 0 24 24"
          :fill="favorite ? 'currentColor' : 'none'"
          stroke="currentColor"
          stroke-width="2"
        >
          <path
            d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"
          />
        </svg>
      </button>
    </div>
    <div class="product-media">
      <div v-if="props.loading" class="skeleton-img"></div>
      <img
        v-else
        class="product-img"
        :alt="product.name"
        :src="makeProductSvgDataUrl(product.artType)"
        loading="lazy"
      />
    </div>
    <div class="product-size-tag">{{ product.unit || "" }}</div>
    <button type="button" class="product-title" :title="product.name" @click.stop="emit('open', product.id)">{{ product.name }}</button>
    <span v-if="product.inventory" class="product-stock" :class="{ soldOut }">{{ soldOut ? 'Hết hàng' : 'Còn hàng' }}</span>
    <div class="product-bottom">
      <PriceDisplay :price="product.price" :old-price="product.oldPrice" />
      <button
        type="button"
        class="cart-add-btn"
        :class="{ added }"
        :aria-label="`Thêm ${product.name} vào giỏ`"
        :disabled="soldOut"
        @click.stop="add"
      >
        <svg v-if="added" class="added-icon" viewBox="0 0 24 24">
          <polyline points="20 6 9 17 4 12" />
        </svg>
        <svg v-else viewBox="0 0 24 24">
          <circle cx="9" cy="21" r="1.1" />
          <circle cx="20" cy="21" r="1.1" />
          <path
            d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"
          />
        </svg>
      <span class="add-caption">{{ added ? 'Đã thêm' : soldOut ? 'Hết hàng' : 'Thêm' }}</span>
      </button>
    </div>
  </article>
</template>

<style scoped>
.product-card {
  background-color: var(--surface-overlay);
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-card);
  padding: var(--space-3) var(--space-3) var(--space-4);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: var(--space-2);
  min-width: 0;
  cursor: pointer;
  box-shadow: var(--shadow-card);
  transition:
    transform var(--motion-normal) var(--ease-out),
    border-color var(--motion-normal) var(--ease-out),
    box-shadow var(--motion-normal) var(--ease-out);
}

.product-card:hover {
  transform: translateY(-2px);
  border-color: var(--border-strong);
  box-shadow: var(--shadow-card-hover);
}

.product-card.loading {
  pointer-events: none;
  opacity: 0.6;
}

.product-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: var(--space-6);
}

.badge {
  font-size: var(--pill-font-size);
  font-weight: 700;
  padding: var(--pill-padding);
  border-radius: var(--radius-pill);
  letter-spacing: 0.05em;
  text-transform: uppercase;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  white-space: nowrap;
}
.badge-new {
  background-color: #059669;
  color: #fff;
}
.badge-hot {
  background-color: var(--primary);
  color: #fff;
}
.badge-sale {
  background-color: #FEE2E2;
  color: #DC2626;
  font-weight: 600;
}

.wish-btn {
  width: var(--wish-btn-size);
  height: var(--wish-btn-size);
  border-radius: var(--cart-btn-radius);
  border: none;
  background-color: rgba(255, 255, 255, 0.6);
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition:
    color var(--motion-fast) var(--ease-out),
    transform var(--motion-fast) var(--ease-out),
    background-color var(--motion-fast) var(--ease-out);
}

.wish-btn:hover {
  color: var(--primary);
  transform: scale(1.08);
  background-color: var(--bg-surface);
}

.wish-btn.active {
  color: var(--primary);
  background-color: var(--primary-tint);
}

.product-media {
  position: relative;
  height: var(--product-media-height);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: var(--radius-md);
}

.skeleton-img {
  width: 100%;
  height: 100%;
  background-color: var(--surface-sunken);
  border-radius: var(--radius-md);
  opacity: 0.5;
  animation: pulse 1.5s ease-in-out infinite;
}

.product-img {
  position: relative;
  z-index: 1;
  width: 80%;
  height: 80%;
  object-fit: contain;
  display: block;
  filter: drop-shadow(0 6px 9px rgba(23, 20, 13, 0.08));
  transition: transform var(--motion-normal) var(--ease-out);
}

.product-card:hover .product-img {
  transform: scale(1.05);
}

.product-size-tag {
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--text-tertiary);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.product-title {
  font-size: var(--text-base);
  font-weight: 600;
  color: var(--text-primary);
  line-height: 1.35;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  min-height: calc(var(--text-base) * 1.35 * 2);
}

.product-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  margin-top: var(--space-0-5);
}

.price-col {
  display: flex;
  flex-direction: column;
}

.price-now {
  font-size: var(--text-lg);
  font-weight: 700;
  color: var(--primary);
  font-variant-numeric: tabular-nums;
}

.price-was {
  font-size: var(--text-xs);
  color: var(--text-secondary);
  text-decoration: line-through;
  font-variant-numeric: tabular-nums;
}

.cart-add-btn {
  width: var(--cart-btn-size);
  height: var(--cart-btn-size);
  border-radius: var(--cart-btn-radius);
  border: none;
  background-color: var(--primary);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  transition:
    background-color var(--motion-fast) var(--ease-out),
    transform var(--motion-fast) var(--ease-out);
}

.cart-add-btn:hover {
  background-color: var(--primary-hover);
  transform: scale(1.04);
}

.cart-add-btn:active {
  transform: scale(0.9);
}

.cart-add-btn.added {
  background-color: var(--success);
  transform: scale(1.06);
}

.cart-add-btn.added .added-icon {
  stroke: var(--bg-surface);
  stroke-width: 2;
  fill: none;
  animation: tick var(--motion-slow) var(--ease-out);
}

.cart-add-btn svg {
  width: var(--cart-btn-icon-size);
  height: var(--cart-btn-icon-size);
  stroke: #ffffff;
  stroke-width: 2;
  fill: none;
}

@keyframes pulse {
  0%,
  100% {
    opacity: 0.5;
  }
  50% {
    opacity: 0.8;
  }
}

@keyframes tick {
  0% {
    transform: scale(1) rotate(0);
  }
  50% {
    transform: scale(1.2) rotate(180deg);
  }
  100% {
    transform: scale(1) rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .skeleton-img {
    animation: none;
    opacity: 0.5;
  }
  .cart-add-btn.added .added-icon {
    animation: none;
  }
}

@media (max-width: 767px) {
  .cart-add-btn {
    width: 44px;
    height: 44px;
  }
  .cart-add-btn svg {
    width: 20px;
    height: 20px;
  }
}
</style>
