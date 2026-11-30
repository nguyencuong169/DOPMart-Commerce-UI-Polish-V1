<script setup lang="ts">
import { actions } from "../runtime/storefront";
const { backdropClose, closeModal } = actions;
</script>
<template>
<div class="modal-overlay" id="account-modal" @click="backdropClose($event, 'account-modal')">
<div class="modal-box">
<div class="modal-head">
<h3 id="account-modal-title" style="font-size: 17px; font-weight: 700;">Cập nhật thông tin</h3>
<button class="modal-close" @click="closeModal('account-modal')">×</button>
</div>
<div id="account-modal-body"></div>
</div>
</div>
</template>