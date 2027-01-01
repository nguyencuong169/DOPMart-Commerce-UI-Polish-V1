<script setup lang="ts">
import { actions } from "../runtime/storefront";
const { backdropClose, closeModal } = actions;
</script>
<template>
<div class="modal-overlay" id="detail-modal" @click="backdropClose($event, 'detail-modal')">
<div class="modal-box">
<div class="modal-head">
<h3 id="detail-title" class="modal-title">Chi tiết sản phẩm</h3>
<button type="button" class="modal-close" aria-label="Đóng" @click="closeModal('detail-modal')">×</button>
</div>
<div id="detail-body"></div>
</div>
</div>
</template>