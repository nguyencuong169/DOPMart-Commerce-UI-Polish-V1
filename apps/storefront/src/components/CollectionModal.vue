<script setup lang="ts">
import { actions } from "../runtime/storefront";
const { backdropClose, closeModal } = actions;
</script>
<template>
<div class="modal-overlay" id="collection-modal" @click="backdropClose($event, 'collection-modal')">
<div class="modal-box" style="max-width: 780px;">
<div class="modal-head">
<h3 id="collection-title" class="modal-title">Danh sách sản phẩm</h3>
<button type="button" class="modal-close" aria-label="Đóng" @click="closeModal('collection-modal')">×</button>
</div>
<div class="product-grid" id="collection-grid"></div>
</div>
</div>
</template>