<script setup lang="ts">
import { computed, shallowRef, ref } from 'vue'
import { loginFields, registerFields, type FormValues } from '../forms/validation'
import ContentPageTemplate from '../templates/ContentPageTemplate.vue'
import ValidatedForm from '../templates/ValidatedForm.vue'
import BaseButton from '../components/common/BaseButton.vue'
import StatusMessage from '../components/common/StatusMessage.vue'

const props = defineProps<{ mode: 'login' | 'register'; authenticate?: (mode: string, values:FormValues)=>Promise<void>; groupNotice?: string }>()
const demoUser = shallowRef<{ name: string; email: string }>()
const registration = computed(() => props.mode === 'register')
const title = computed(() => demoUser.value ? 'Tài khoản mẫu' : registration.value ? 'Đăng ký' : 'Đăng nhập')
const subtitle = computed(() => demoUser.value
  ? undefined
  : registration.value
    ? 'Tạo tài khoản nhanh để lưu điểm nhận văn phòng, gom đơn nhóm và nhận ưu đãi.'
    : 'Lưu địa chỉ văn phòng, theo dõi đơn và dùng Ví voucher DOP Mart.')

const busy=ref(false), failure=ref('')
const fields=computed(()=>!registration.value?loginFields:!props.authenticate?registerFields:registerFields.map(field=>field.name==='password'?{...field,help:'Từ 12 đến 128 ký tự.',rules:[(value:string)=>value.length<12?'Nhập ít nhất 12 ký tự.':undefined]}:field))
async function complete(values: FormValues) {
 if(props.authenticate){
  if(busy.value)return
  busy.value=true;failure.value=''
  try{await props.authenticate(props.mode,values)}catch(e){failure.value=e instanceof Error?e.message:'Chưa kết nối được API.'}
  finally{busy.value=false}
  return
 }
 demoUser.value = { name: values.name ?? '', email: values.email }
}
</script>

<template>
  <ContentPageTemplate class="auth-page" :title="title" :description="subtitle" narrow>
    <p v-if="!authenticate" class="auth-note">{{ demoUser ? 'Bản thử DOP Mart' : 'Bản thử · Không dùng mật khẩu thật' }}</p>
    <p v-if="groupNotice" class="auth-note">{{ groupNotice }}</p>
    <section class="auth-card" :aria-label="title">
      <template v-if="demoUser">
        <StatusMessage tone="success">{{ registration ? 'Đã tạo phiên đăng ký mẫu.' : 'Đã đăng nhập mẫu.' }}</StatusMessage>
        <p>{{ demoUser.name ? demoUser.name + ' · ' : '' }}{{ demoUser.email }}</p>
        <p class="field-help">Phiên mẫu chỉ hiển thị tại đây. Mật khẩu không được lưu hoặc gửi đi.</p>
        <div class="content-actions">
          <BaseButton action="browse">Xem sản phẩm</BaseButton>
          <BaseButton variant="light" @click="demoUser = undefined">Kết thúc phiên mẫu</BaseButton>
        </div>
      </template>
      <template v-else>
        <ValidatedForm :key="mode" :id="mode" :fields="fields" @valid="complete">
          <StatusMessage v-if="failure" tone="error">{{ failure }}</StatusMessage>
          <BaseButton type="submit" :disabled="busy">{{ title }}{{ authenticate ? '' : ' thử' }}</BaseButton>
        </ValidatedForm>
        <p class="auth-switch">{{ registration ? 'Đã có tài khoản?' : 'Chưa có tài khoản?' }}
          <a :href="registration ? '#dang-nhap' : '#dang-ky'" :data-act="registration ? 'login' : 'register'">
            {{ registration ? 'Đăng nhập' : 'Đăng ký' }}
          </a>
        </p>
      </template>
    </section>
  </ContentPageTemplate>
</template>
