<script setup lang="ts">
import { nextTick, ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { ArrowRight, Link, UsersRound } from '@lucide/vue';
import * as customer from '../../services/customer';
import { actions } from '../../runtime/storefront';
import { groupCartEntry, parseGroupInvite } from '../../utils/groupLifecycle';
import DopSelect from './DopSelect.vue';

const router = useRouter();
const duration = ref(30);
const options = [15, 30, 60].map(value => ({ value, label: `${value} phút` }));
const busy = ref(false);
const inviteOpen = ref(false);
const inviteValue = ref('');
const inviteError = ref('');
const inviteInput = ref<HTMLInputElement>();
const inviteToggle = ref<HTMLButtonElement>();

async function toggleInvite() {
  inviteOpen.value = !inviteOpen.value;
  inviteError.value = '';
  await nextTick();
  if (inviteOpen.value) inviteInput.value?.focus();
  else inviteToggle.value?.focus();
}

async function createGroup() {
  if (busy.value) return;
  if (!customer.remote) {
    actions.showToast('Đặt nhóm cần kết nối API và tài khoản khách hàng.', 'error');
    return;
  }
  if (!customer.connected.value) {
    void router.push({ name: 'login', query: { redirect: groupCartEntry } });
    return;
  }
  busy.value = true;
  try {
    const group = await customer.request<{ inviteCode: string }>(
      '/commerce/group-orders', 'POST', { name: 'Đơn nhóm DOP Mart', durationMinutes: duration.value },
    );
    await router.push({ name: 'group-order', params: { code: group.inviteCode } });
  } catch {
    actions.showToast('Chưa tạo được nhóm đặt hàng. Vui lòng thử lại.', 'error');
  } finally {
    busy.value = false;
  }
}

function joinGroup() {
  const code = parseGroupInvite(inviteValue.value);
  if (code) void router.push({ name: 'group-order', params: { code } });
  else {
    inviteError.value = 'Mã hoặc link chưa hợp lệ.';
    inviteInput.value?.focus();
  }
}
</script>

<template>
  <section id="cart-group-order" class="purchase-panel cart25-team" aria-labelledby="cart-group-heading">
    <div class="cart25-team-icon"><UsersRound :size="24" aria-hidden="true" /></div>
    <div class="cart25-team-content">
      <div class="cart25-team-info">
        <h2 id="cart-group-heading">Gom đơn cùng đồng nghiệp</h2>
        <p>Mỗi người chọn món. Trưởng nhóm đặt chung.</p>
      </div>
      <div class="cart25-team-controls">
        <DopSelect :model-value="duration" :options="options" label="Thời gian mở nhóm"
          :show-label="false" size="lg" :disabled="busy" @change="duration = Number($event)" />
        <button type="button" class="purchase-btn purchase-btn-primary cart-group-cta" :disabled="busy" @click="createGroup">
          {{ busy ? 'Đang tạo nhóm…' : 'Tạo nhóm' }}
        </button>
      </div>
      <div class="cart-group-links">
        <button ref="inviteToggle" type="button" class="purchase-text-link" :aria-expanded="inviteOpen"
          aria-controls="cart-group-invite" @click="toggleInvite"><Link :size="15" aria-hidden="true" /> {{ inviteOpen ? 'Đóng nhập mã' : 'Nhập mã mời' }}</button>
        <RouterLink to="/group-orders" class="purchase-text-link">Nhóm của tôi <ArrowRight :size="15" aria-hidden="true" /></RouterLink>
      </div>
      <form id="cart-group-invite" v-show="inviteOpen" class="cart-group-invite" @submit.prevent="joinGroup" @keydown.esc.prevent="toggleInvite">
        <label for="cart-group-code">Mã mời hoặc link nhóm</label>
        <input id="cart-group-code" ref="inviteInput" v-model="inviteValue" type="text" class="checkout-input"
          autocomplete="off" placeholder="Nhập mã hoặc dán link" :aria-invalid="inviteError ? 'true' : undefined"
          :aria-describedby="inviteError ? 'cart-group-invite-error' : undefined" @input="inviteError = ''" />
        <div v-if="inviteError" id="cart-group-invite-error" role="alert">{{ inviteError }}</div>
        <button type="submit" class="purchase-btn purchase-btn-outline">Vào nhóm</button>
      </form>
    </div>
  </section>
</template>

<style scoped>
.cart25-team { scroll-margin-top: calc(var(--commerce-sticky-height, 56px) + 18px); }
.cart-group-entry--empty { margin-block: 12px; }
.cart25-team-content { min-width: 0; }
.cart25-team-controls { max-width: 340px; margin-block-start: 8px; }
.cart-group-links { grid-column: 1/-1; display: flex; align-items: center; flex-wrap: wrap; gap: 4px 14px; }
.cart-group-links .purchase-text-link { min-height: 36px; }
.cart-group-invite { grid-column: 1/-1; display: grid; max-width: 440px; gap: 8px; padding: 10px; border-radius: var(--commerce-control-radius); background: var(--commerce-neutral); }
.cart-group-invite label { font-size: .875rem; font-weight: 700; }
.cart-group-invite input { min-width: 0; width: 100%; }
.cart-group-invite [role="alert"] { color: var(--commerce-action); font-size: .875rem; }
.cart-group-invite .purchase-btn { width: fit-content; margin-left: 0; }
</style>
