<script setup lang="ts">
import DopAsyncButton from "./DopAsyncButton.vue";
import DopFormField from "./DopFormField.vue";
import { nextTick, ref, watch } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { ArrowRight, Link, UsersRound } from '@lucide/vue';
import * as customer from '../../services/customer';
import { actions } from '../../runtime/storefront';
import { groupCartEntry, groupCreateNotice, parseGroupInvite, type CreatedGroup } from '../../utils/groupLifecycle';
import DopSelect from './DopSelect.vue';
import { createGroupWithRecovery, pendingGroupCreate } from '../../utils/groupCreation';
import { GROUP_NAME_MAX_LENGTH, groupNameIssue } from '../../utils/groupCreationIntent';

const props = defineProps<{ groupHub?: boolean }>();
const router = useRouter();
const isV1 = __STOREFRONT_DESIGN__ === "v1";
const groupName = ref("");
const nameError = ref("");
const nameInput = ref<HTMLInputElement>();
const duration = ref(30);
const options = [15, 30, 60].map(value => ({ value, label: `${value} phút` }));
const busy = ref(false);
const pendingCreate=ref(false);
watch(customer.checkoutOwner,owner=>{
  const pending=pendingGroupCreate(owner);
  pendingCreate.value=!!pending;
  nameError.value='';
  duration.value=pending?.durationMinutes??30;
  groupName.value=pending?.name??"";
},{immediate:true});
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
    void router.push({ name: 'login', query: { redirect: props.groupHub ? '/group-orders#cart-group-order' : groupCartEntry } });
    return;
  }
  nameError.value = pendingCreate.value ? '' : groupNameIssue(groupName.value);
  if (nameError.value) { await nextTick(); nameInput.value?.focus(); return; }
  busy.value = true;
  try {
    const group = await createGroupWithRecovery<CreatedGroup>({name:groupName.value.trim(), durationMinutes:duration.value});
    await router.push({ name: 'group-order', params: { code: group.inviteCode } });
    pendingCreate.value=false;
    const notice = groupCreateNotice(group);
    if (notice) actions.showToast(notice);
  } catch (error) {
    const pending=pendingGroupCreate(customer.checkoutOwner.value);
    pendingCreate.value=!!pending;
    if(pending){groupName.value=pending.name;duration.value=pending.durationMinutes;}
    if ((error as {reason?:string})?.reason === 'INVALID_GROUP_NAME' && !pending) {
      nameError.value = groupNameIssue(groupName.value) || 'Vui lòng kiểm tra lại tên nhóm / dự án.';
    } else actions.showToast(isV1 && pendingCreate.value ? 'Chưa xác nhận được nhóm. Bấm Kiểm tra nhóm để kiểm tra lại.' : 'Chưa xác nhận được nhóm. Bấm Tạo nhóm để kiểm tra lại.', 'error');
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
  <section id="cart-group-order" class="purchase-panel cart-group-entry" aria-labelledby="cart-group-heading">
    <div class="cart-group-intro">
      <div class="cart-group-emblem"><UsersRound :size="21" aria-hidden="true" /></div>
      <div class="cart-group-info">
        <h2 id="cart-group-heading">Gom đơn cùng đồng nghiệp</h2>
        <p>Món khả dụng trong giỏ được đưa vào nhóm. Trưởng nhóm đặt chung.</p>
      </div>
    </div>
      <div class="cart-group-controls" :class="{'cart-group-controls--named':isV1}">
        <DopFormField v-if="isV1" class="cart-group-name" id="cart-group-name" label="Tên nhóm / dự án"
          :error="nameError" error-id="cart-group-name-error" :state="busy?'pending':pendingCreate?'disabled':'idle'" v-slot="{attrs}">
          <input v-bind="attrs" ref="nameInput" v-model="groupName" type="text" class="checkout-input" required :maxlength="GROUP_NAME_MAX_LENGTH" placeholder="Ví dụ: Team Marketing" :disabled="busy||pendingCreate"
            @input="nameError && (nameError = groupNameIssue(groupName))" @keydown.enter.prevent="createGroup" />
        </DopFormField>
        <div v-else class="cart-group-name">
          <label for="cart-group-name">Tên nhóm / dự án</label>
          <input id="cart-group-name" ref="nameInput" v-model="groupName" type="text" class="checkout-input" required :maxlength="GROUP_NAME_MAX_LENGTH" placeholder="Ví dụ: Team Marketing" :disabled="busy||pendingCreate"
            :aria-invalid="nameError ? 'true' : undefined" :aria-describedby="nameError ? 'cart-group-name-error' : undefined" @input="nameError && (nameError = groupNameIssue(groupName))" @keydown.enter.prevent="createGroup" />
        </div>
        <DopSelect :model-value="duration" :options="options" label="Thời gian mở nhóm"
          :show-label="false" size="lg" :disabled="busy||pendingCreate" @change="duration = Number($event)" />
        <DopAsyncButton v-if="isV1" class="purchase-btn cart-group-cta" :class="[groupHub?'purchase-btn-primary':'purchase-btn-outline',{'cart-group-cta--hub':groupHub}]"
          :label="busy?(pendingCreate?'Đang kiểm tra…':'Đang tạo nhóm…'):pendingCreate?'Kiểm tra nhóm':'Tạo nhóm'" :phase="busy?(pendingCreate?'checking':'pending'):pendingCreate?'recovery':'idle'"
          :variant="groupHub?'primary':'outline'" :disabled="busy" @click="createGroup"/>
        <button v-else type="button" class="purchase-btn purchase-btn-outline cart-group-cta" :class="{ 'cart-group-cta--hub': groupHub }" :disabled="busy" @click="createGroup">
          {{ busy ? 'Đang tạo nhóm…' : 'Tạo nhóm' }}
        </button>
        <p v-if="!isV1 && nameError" id="cart-group-name-error" class="cart-group-name-error" role="alert">{{ nameError }}</p>
      </div>
      <div class="cart-group-links">
        <button ref="inviteToggle" type="button" class="purchase-text-link" :aria-expanded="inviteOpen"
          aria-controls="cart-group-invite" @click="toggleInvite"><Link :size="15" aria-hidden="true" /> {{ inviteOpen ? 'Đóng nhập mã' : 'Nhập mã mời' }}</button>
        <RouterLink v-if="!groupHub" to="/group-orders" class="purchase-text-link">Nhóm của tôi <ArrowRight :size="15" aria-hidden="true" /></RouterLink>
      </div>
      <p v-if="pendingCreate" role="status" class="cart-group-pending">Chưa xác nhận nhóm trước. Bấm {{isV1 ? 'Kiểm tra nhóm' : 'Tạo nhóm'}} để kiểm tra lại.</p>
      <form id="cart-group-invite" v-show="inviteOpen" class="cart-group-invite" @submit.prevent="joinGroup" @keydown.esc.prevent="toggleInvite">
        <DopFormField v-if="isV1" id="cart-group-code" label="Mã mời hoặc link nhóm" :error="inviteError" error-id="cart-group-invite-error" v-slot="{attrs}">
          <input v-bind="attrs" ref="inviteInput" v-model="inviteValue" type="text" class="checkout-input"
            autocomplete="off" placeholder="Nhập mã hoặc dán link" @input="inviteError = ''" />
        </DopFormField>
        <template v-else>
        <label for="cart-group-code">Mã mời hoặc link nhóm</label>
        <input id="cart-group-code" ref="inviteInput" v-model="inviteValue" type="text" class="checkout-input"
          autocomplete="off" placeholder="Nhập mã hoặc dán link" :aria-invalid="inviteError ? 'true' : undefined"
          :aria-describedby="inviteError ? 'cart-group-invite-error' : undefined" @input="inviteError = ''" />
        <div v-if="inviteError" id="cart-group-invite-error" role="alert">{{ inviteError }}</div>
        </template>
        <button type="submit" class="purchase-btn purchase-btn-outline">Vào nhóm</button>
      </form>
  </section>
</template>

<style scoped>
.cart-group-entry { display:grid; gap:6px 24px; align-items:center; scroll-margin-top:calc(var(--commerce-sticky-height,56px) + 18px); }
.cart-group-intro { display:flex; align-items:center; gap:12px; min-width:0; }
.cart-group-emblem { width:42px; height:42px; flex:none; display:grid; place-items:center; border-radius:var(--commerce-control-radius); background:var(--commerce-action-soft); color:var(--commerce-action); }
.cart-group-info h2 { margin:0; font:750 var(--commerce-panel-heading-size)/1.3 var(--font-heading); }
.cart-group-info p { margin:3px 0 0; color:var(--commerce-muted); font-size:.875rem; line-height:1.4; }
.cart-group-controls { display:grid; grid-template-columns:minmax(100px,1fr) minmax(104px,1fr); align-items:center; gap:8px; }
.cart-group-controls--named { grid-template-columns:minmax(0,1fr) auto auto; }
.cart-group-name { display:grid; gap:4px; min-width:0; font-size:var(--commerce-caption-size); font-weight:700; }
.cart-group-name input { width:100%; min-width:0; min-height:44px; }
.cart-group-name-error { grid-column:1/-1; color:var(--commerce-action); font-size:var(--commerce-caption-size); margin:0; }
.cart-group-controls--named > :not(.cart-group-name,.cart-group-name-error) { align-self:start; margin-block-start:calc(var(--commerce-caption-size) * 1.5 + 5px); }
.cart-group-controls :deep(.dop-select-trigger) { min-height:44px; height:44px; }
.cart-group-entry .cart-group-controls .cart-group-cta { margin-inline:0; min-height:44px; white-space:nowrap; padding-inline:12px; background:var(--commerce-paper); color:var(--commerce-action); border-color:var(--commerce-action); }
.cart-group-entry .cart-group-controls .cart-group-cta:hover:not(:disabled) { background:var(--commerce-action-soft); }
.cart-group-entry .cart-group-controls .cart-group-cta--hub:not(:disabled) {
  background:var(--commerce-action); color:var(--commerce-paper);
}
.cart-group-entry .cart-group-controls .cart-group-cta--hub:hover:not(:disabled) { background:var(--commerce-action-hover); }
.cart-group-entry .cart-group-controls .cart-group-cta:disabled { background:var(--commerce-disabled-bg); color:var(--commerce-disabled-ink); border-color:var(--commerce-line); }
.cart-group-links { display:flex; align-items:center; flex-wrap:wrap; gap:2px 14px; }
.cart-group-links .purchase-text-link { min-height:44px; }
.cart-group-pending { grid-column:1/-1; color:var(--commerce-muted); font-size:.84rem; margin:0; }
.cart-group-invite { grid-column:1/-1; display:grid; max-width:420px; gap:8px; padding-top:12px; border-top:1px solid var(--commerce-line); }
.cart-group-invite label { font-size:.875rem; font-weight:700; }
.cart-group-invite input { min-width:0; width:100%; }
.cart-group-invite [role="alert"] { color:var(--commerce-action); font-size:.875rem; }
.cart-group-invite .purchase-btn { width:fit-content; margin-left:0; }
@media (min-width:768px) {
  .cart-group-entry { grid-template-columns:minmax(0,1fr) auto; }
  .cart-group-intro { grid-row:span 2; }
  .cart-group-links { justify-content:flex-end; }
}
@media (min-width:1000px) {
  .cart-group-entry { grid-template-columns:minmax(0,1fr) auto auto; gap:12px 20px; }
  .cart-group-intro { grid-row:auto; }
  .cart-group-controls { grid-column:2; grid-row:1; }
  .cart-group-entry:has(.cart-group-controls--named) { grid-template-columns:minmax(0,1fr) minmax(0,1.4fr); }
  .cart-group-entry:has(.cart-group-controls--named) .cart-group-links { grid-column:2; grid-row:2; }
  .cart-group-links { grid-column:3; grid-row:1; }
}
@media (max-width:767px) {
  .cart-group-entry { gap:8px; }
}
@media (max-width:999px) {
  .cart-group-controls--named { grid-template-columns:minmax(0,1fr) auto; }
  .cart-group-name { grid-column:1/-1; }
  .cart-group-controls--named > :not(.cart-group-name,.cart-group-name-error) { margin-block-start:0; }
}
</style>
