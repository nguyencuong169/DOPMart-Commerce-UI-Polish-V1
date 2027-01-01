<script setup lang="ts">
import { ref, useId } from 'vue';
import type { UserProfile } from '../types';
import type { AsyncActionPhase } from '../composables/useAsyncAction';
import DopAsyncButton from './common/DopAsyncButton.vue';
const props = defineProps<{ profile: UserProfile; phase?: AsyncActionPhase; disabled?: boolean }>();
const emit = defineEmits<{ save: [name:string, phone:string, email:string, dob:string]; close: [] }>();

const name = ref(props.profile.name);
const phone = ref(props.profile.phone);
const email = ref(props.profile.email);
const dob = ref(props.profile.dob);

const nameId = useId();
const phoneId = useId();
const emailId = useId();
const dobId = useId();
const savePhaseLabels = { pending: 'Đang lưu…', retry: 'Thử lại' };

function save() {
  if (props.disabled || props.phase === 'pending') return;
  emit('save', name.value.trim() || props.profile.name, phone.value.trim() || props.profile.phone, email.value.trim() || props.profile.email, dob.value.trim() || props.profile.dob);
}
</script>
<template>
<div class="profile-modal">
  <div class="form-group">
    <label class="form-label" :for="nameId">Họ và tên</label>
    <input :id="nameId" class="form-input" v-model="name" type="text" autocomplete="name" />
  </div>
  <div class="form-group">
    <label class="form-label" :for="phoneId">Số điện thoại</label>
    <input :id="phoneId" class="form-input" v-model="phone" type="tel" autocomplete="tel" />
  </div>
  <div class="form-group">
    <label class="form-label" :for="emailId">Email</label>
    <input :id="emailId" class="form-input" v-model="email" type="email" autocomplete="email" />
  </div>
  <div class="form-group">
    <label class="form-label" :for="dobId">Ngày sinh</label>
    <input :id="dobId" class="form-input" v-model="dob" type="text" autocomplete="bday" />
  </div>
  <DopAsyncButton variant="primary" icon="none" lock-width class="btn-pill-primary" style="width: 100%; margin-top: 8px;" label="Lưu thay đổi" :phase="props.phase ?? 'idle'" :phase-labels="savePhaseLabels" :disabled="props.disabled" @click="save" />
</div>
</template>
