<script setup lang="ts">
import { actions } from "../runtime/storefront";
const { backdropClose, closeModal } = actions;
</script>
<template>
<div class="modal-overlay" id="wishlist-modal" @click="backdropClose($event, 'wishlist-modal')">
<div class="modal-box">
<div class="modal-head">
<h3 style="font-size: 17px; font-weight: 700;">Sản phẩm yêu thích</h3>
<button class="modal-close" @click="closeModal('wishlist-modal')">×</button>
</div>
<div id="wishlist-body"></div>
</div>
</div>
</template>