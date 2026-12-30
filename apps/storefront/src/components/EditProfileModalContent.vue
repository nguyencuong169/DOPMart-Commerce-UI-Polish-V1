<script setup lang="ts">
import { ref } from 'vue';
import type { UserProfile } from '../types';
import type { AsyncActionPhase } from '../composables/useAsyncAction';
import DopAsyncButton from './common/DopAsyncButton.vue';
const props = defineProps<{ profile: UserProfile; phase?: AsyncActionPhase; disabled?: boolean }>();
const emit = defineEmits<{ save: [name:string, phone:string, email:string, dob:string]; close: [] }>();

const name = ref(props.profile.name);
const phone = ref(props.profile.phone);
const email = ref(props.profile.email);
const dob = ref(props.profile.dob);

function save() {
  if (props.disabled || props.phase === 'pending') return;
  emit('save', name.value.trim() || props.profile.name, phone.value.trim() || props.profile.phone, email.value.trim() || props.profile.email, dob.value.trim() || props.profile.dob);
}
</script>
<template>
<div class="profile-modal">
  <div class="form-group">
    <label class="form-label">Họ và tên</label>
    <input class="form-input" v-model="name" type="text" />
  </div>
  <div class="form-group">
    <label class="form-label">Số điện thoại</label>
    <input class="form-input" v-model="phone" type="text" />
  </div>
  <div class="form-group">
    <label class="form-label">Email</label>
    <input class="form-input" v-model="email" type="email" />
  </div>
  <div class="form-group">
    <label class="form-label">Ngày sinh</label>
    <input class="form-input" v-model="dob" type="text" />
  </div>
  <DopAsyncButton variant="primary" icon="none" lock-width class="btn-pill-primary" style="width: 100%; margin-top: 8px;" label="Lưu thay đổi" :phase="props.phase ?? 'idle'" :phase-labels="{ pending: 'Đang lưu…', retry: 'Thử lại' }" :disabled="props.disabled" @click="save" />
</div>
</template>
