<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import { loginFields, registerFields, type FormValues } from '../forms/validation'
import ContentPageTemplate from '../templates/ContentPageTemplate.vue'
import ValidatedForm from '../templates/ValidatedForm.vue'
import BaseButton from '../components/common/BaseButton.vue'
import StatusMessage from '../components/common/StatusMessage.vue'

const props = defineProps<{ mode: 'login' | 'register' }>()
const demoUser = shallowRef<{ name: string; email: string }>()
const registration = computed(() => props.mode === 'register')
const title = computed(() => demoUser.value ? 'Tài khoản mẫu' : registration.value ? 'Đăng ký' : 'Đăng nhập')

function complete(values: FormValues) {
 demoUser.value = { name: values.name ?? '', email: values.email }
}
</script>

<template>
  <ContentPageTemplate class="auth-page" :title="title" narrow>
    <p class="auth-note">{{ demoUser ? 'Bản thử DOP Mart' : 'Bản thử · Không dùng mật khẩu thật' }}</p>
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
        <ValidatedForm :key="mode" :id="mode" :fields="registration ? registerFields : loginFields" @valid="complete">
          <BaseButton type="submit">{{ title }} thử</BaseButton>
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
