<script setup lang="ts">
import { computed, onMounted } from 'vue';
import type { CartItem } from '../types';
import { products, loadProducts } from '../stores/catalog';
import CatalogProductArtwork from './common/CatalogProductArtwork.vue';
const props = defineProps<{ items: CartItem[]; applied: { code:string;amount:number}|null }>();
onMounted(() => { void loadProducts(); });
const emit = defineEmits<{ change: [id:string, delta:number]; order: []; close: []; gotoShelf: [] }>();

function formatMoney(n: number) { return Number(n || 0).toLocaleString('vi-VN') + 'đ'; }

function itemPrice(id: string) {
  const product = itemProduct(id);
  return product ? product.price : 0;
}

function itemProduct(id: string) {
  return products.find(product => product.id === id) ?? props.items.find(item => item.id === id)?.product;
}

const total = computed(() => props.items.reduce((sum, it) => sum + itemPrice(it.id) * it.qty, 0));
const freeshipLeft = computed(() => Math.max(0, 199000 - total.value));
const freeshipMessage = computed(() => freeshipLeft.value === 0
  ? '🎉 Bạn đã được Freeship cho đơn hàng này!'
  : `Mua thêm ${formatMoney(freeshipLeft.value)} để được Freeship!`);

function change(id: string, d: number) { emit('change', id, d); }
function placeOrder() { emit('order'); }
</script>
<template>
<div>
  <div v-if="props.items.length" class="cart-list-content">
    <div class="cart-freeship" :class="{reached: freeshipLeft === 0}">{{ freeshipMessage }}</div>
    <div class="cart-rows">
      <div v-for="item in props.items" :key="item.id" class="cart-row">
        <div v-if="itemProduct(item.id)" class="cart-thumb"><CatalogProductArtwork :product="itemProduct(item.id)" eager /></div>
        <div class="cart-row-info">
          <div class="cart-row-name">{{ item.id }}</div>
          <div class="cart-row-price">{{ formatMoney(itemPrice(item.id)) }}</div>
        </div>
        <div class="qty-box-sm">
          <button type="button" @click="change(item.id, -1)">−</button>
          <span>{{ item.qty }}</span>
          <button type="button" @click="change(item.id, 1)">+</button>
        </div>
      </div>
    </div>
    <div class="cart-total">
      <span>Tổng cộng</span>
      <span>{{ formatMoney(total) }}</span>
    </div>
    <button class="btn-pill-primary" style="width: 100%; margin-top: 14px;" type="button" @click="placeOrder">Đặt hàng ngay →</button>
  </div>
  <div v-else class="cart-empty">
    <p style="text-align: center; padding: 24px 8px; color: var(--text-muted); margin-bottom: 14px;">Giỏ hàng của bạn đang trống.</p>
    <button class="btn-pill-primary" type="button" @click="emit('close'); emit('gotoShelf')">Mua ngay →</button>
  </div>
</div>
</template>

<style scoped>
.cart-list-content { display: flex; flex-direction: column; gap: 10px; }
.cart-freeship { background: var(--accent-soft); border-radius: 12px; padding: 8px 12px; font-size: 12px; margin-bottom: 10px; }
.cart-freeship.reached { color: var(--primary); font-weight: 700; }
.cart-rows { display: flex; flex-direction: column; gap: 8px; }
.cart-row { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--border-hairline); }
.cart-thumb { width: 48px; height: 48px; display: grid; place-items: center; overflow: hidden; background: var(--bg-page); border-radius: 10px; flex-shrink: 0; }\n.cart-thumb :deep(img), .cart-thumb :deep(.commerce223-combo-art) { width: 100%; height: 100%; object-fit: contain; }
.cart-row-info { flex: 1; min-width: 0; }
.cart-row-name { font-size: 13.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cart-row-price { font-size: 12.5px; color: var(--primary); font-weight: 700; }
.qty-box-sm { display: flex; align-items: center; gap: 6px; }
.qty-box-sm button { width: 28px; height: 28px; border-radius: 6px; border: 1px solid var(--border-hairline); background: var(--bg-page); cursor: pointer; font-size: 16px; font-weight: 700; color: var(--text-main); display: flex; align-items: center; justify-content: center; }
.qty-box-sm span { min-width: 18px; text-align: center; font-weight: 700; }
.cart-total { display: flex; align-items: center; justify-content: space-between; margin-top: 4px; font-size: 14px; font-weight: 600; }
.cart-total span:last-child { color: var(--primary); font-weight: 800; font-size: 18px; }
.cart-empty { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 24px 8px; color: var(--text-muted); }
</style>
