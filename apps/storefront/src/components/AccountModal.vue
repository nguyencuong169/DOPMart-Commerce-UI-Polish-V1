<script setup lang="ts">
import { computed } from 'vue';
import { modalState, useModalStore } from '../stores/modal';
import { auth } from '../stores/auth';
import { checkoutState } from '../stores/commerce';
import CouponModalContent from './CouponModalContent.vue';
import EditProfileModalContent from './EditProfileModalContent.vue';
import AddressModalContent from './AddressModalContent.vue';
import MemberModalContent from './MemberModalContent.vue';
import { actions } from '../runtime/storefront';

const store = useModalStore();
const isOpen = computed(() => modalState.active === 'account-modal');
const m = computed(() => modalState.mode);
const modalTitle = computed(() => {
  if (m.value === 'coupon') return 'Mã giảm giá DOP Mart';
  if (m.value === 'profile') return 'Chỉnh sửa thông tin cá nhân';
  if (m.value === 'address') return 'Thêm địa chỉ nhận hàng';
  if (m.value === 'member') return 'Ưu đãi Thành viên DOP Mart';
  return 'Cập nhật thông tin';
});
const { applyCouponCode, saveProfileModal, saveNewAddress, switchView } = actions;

function close() { store.close(); }
function backdropClose(e: Event) { if ((e.target as HTMLElement).id === 'account-modal') close(); }
function onApplyCoupon(code: string) { applyCouponCode(code); close(); }
function onSaveProfile(name: string, phone: string, email: string, dob: string) { saveProfileModal(name, phone, email, dob); close(); }
function onSaveAddress(label: string, detail: string) { saveNewAddress(label, detail); close(); }
function onGotoDeals() { close(); switchView('deals'); }
</script>
<template>
<div v-if="isOpen" class="modal-overlay" id="account-modal" @click="backdropClose($event)">
  <div class="modal-box">
    <div class="modal-head">
      <h3 class="modal-title">{{ modalTitle }}</h3>
      <button type="button" class="modal-close" aria-label="Đóng" @click="close">×</button>
    </div>
    <div id="account-modal-body">
      <CouponModalContent v-if="m === 'coupon'" :applied="checkoutState.coupon ?? null" @apply="onApplyCoupon" @close="close"></CouponModalContent>
      <EditProfileModalContent v-else-if="m === 'profile'" :profile="auth.profile" @save="onSaveProfile" @close="close"></EditProfileModalContent>
      <AddressModalContent v-else-if="m === 'address'" @save="onSaveAddress" @close="close"></AddressModalContent>
      <MemberModalContent v-else-if="m === 'member'" :profile="auth.profile" @close="close" @gotoDeals="onGotoDeals"></MemberModalContent>
    </div>
  </div>
</div>
</template>
