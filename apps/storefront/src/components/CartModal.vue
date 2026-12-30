<script setup lang="ts">
import { computed } from 'vue';
import { modalState, useModalStore } from '../stores/modal';
import { commerce, checkoutState } from '../stores/commerce';
import CartListContent from './CartListContent.vue';
import { actions } from '../runtime/storefront';

const store = useModalStore();
const isOpen = computed(() => modalState.active === 'cart-modal');
const m = computed(() => modalState.mode);
const { changeCart, switchView } = actions;

function close() { store.close(); }
function backdropClose(e: Event) {
  if ((e.target as HTMLElement).id === 'cart-modal') close();
}
async function onChange(id: string, d: number) { await changeCart(id, d); }
function onPlaceOrder() { close(); switchView('checkout'); }
function onGotoShelf() { close(); switchView('storefront'); }
</script>
<template>
<div v-if="isOpen" class="modal-overlay" id="cart-modal" @click="backdropClose($event)">
  <div class="modal-box">
    <div class="modal-head">
      <h3 class="modal-title">Giỏ hàng DOP Mart</h3>
      <button class="modal-close" @click="close">×</button>
    </div>
    <div id="cart-body">
      <CartListContent v-if="m === 'cart'" :items="commerce.cart" :applied="checkoutState.coupon ?? null" :mutate="onChange" @change="onChange" @order="onPlaceOrder" @close="close" @gotoShelf="onGotoShelf"></CartListContent>
    </div>
  </div>
</div>
</template>
