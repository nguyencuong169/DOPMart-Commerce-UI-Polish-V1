<script setup lang="ts">
import { actions } from "../runtime/storefront";
const { backdropClose, closeModal } = actions;
</script>
<template>
<div class="modal-overlay" id="detail-modal" @click="backdropClose($event, 'detail-modal')">
<div class="modal-box">
<div class="modal-head">
<h3 id="detail-title" style="font-size: 17px; font-weight: 700;">Chi tiết sản phẩm</h3>
<button class="modal-close" @click="closeModal('detail-modal')">×</button>
</div>
<div id="detail-body"></div>
</div>
</div>
</template>