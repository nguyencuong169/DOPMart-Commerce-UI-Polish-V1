<script setup lang="ts">
import { actions } from "../runtime/storefront";
const { backdropClose, closeModal } = actions;
</script>
<template>
<div class="modal-overlay" id="cart-modal" @click="backdropClose($event, 'cart-modal')">
<div class="modal-box">
<div class="modal-head">
<h3 style="font-size: 17px; font-weight: 700;">Giỏ hàng DOP Mart</h3>
<button class="modal-close" @click="closeModal('cart-modal')">×</button>
</div>
<div id="cart-body"></div>
</div>
</div>
</template>