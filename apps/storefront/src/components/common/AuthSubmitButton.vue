<script setup lang="ts">
import { computed, ref } from 'vue';
import type { AsyncActionPhase } from '../../composables/useAsyncAction';
import DopAsyncButton from './DopAsyncButton.vue';

export type AuthButtonMode = 'login' | 'register' | 'passkey';
export type AuthButtonState = 'idle' | 'submitting' | 'created' | 'waiting' | 'checking' | 'success' | 'redirecting' | 'retry' | 'recovery';
const props = withDefaults(defineProps<{
  mode: AuthButtonMode; state: AuthButtonState; redirectLabel?: string; disabled?: boolean; describedBy?: string;
  labelOverride?: string;
}>(), { redirectLabel: 'Đang chuyển hướng…' });
defineOptions({ inheritAttrs: false });
const emit = defineEmits<{ click: [event: MouseEvent] }>();
const button = ref<InstanceType<typeof DopAsyncButton>>();
defineExpose({ focus: (options?: FocusOptions) => button.value?.focus(options) });
const v1 = typeof __STOREFRONT_DESIGN__ === 'undefined' || __STOREFRONT_DESIGN__ === 'v1';
const phase = computed<AsyncActionPhase>(() => props.state === 'submitting' || props.state === 'created' ? 'pending' : props.state);
const phaseLabels = computed<Partial<Record<AsyncActionPhase, string>>>(() => props.mode === 'passkey'
  ? { idle: 'Đăng nhập bằng Passkey', pending: 'Đang chuẩn bị Passkey…', checking: 'Đang kiểm tra Passkey…',
      waiting: 'Xác thực trên thiết bị…', success: 'Thành công', redirecting: props.redirectLabel, retry: 'Thử lại Passkey' }
  : props.mode === 'register'
    ? { idle: 'Tạo tài khoản', pending: 'Đang tạo tài khoản…', success: 'Hoàn tất', redirecting: props.redirectLabel, retry: 'Thử lại', recovery: 'Thử đăng nhập' }
    : { idle: 'Đăng nhập', pending: 'Đang xác thực…', success: 'Thành công', redirecting: props.redirectLabel, retry: 'Thử lại', recovery: 'Thử đăng nhập' });
// Include the existing screen copy in the same measuring stack for compatibility.
const candidateLabels = computed(() => ({ ...phaseLabels.value,
  ...(props.mode === 'register' ? { next: 'Đã tạo · Đang đăng nhập…' } : props.mode === 'login' ? { waiting: 'Đang đăng nhập…', next: 'Đã đăng nhập' } : { next: 'Đã đăng nhập' }),
}));
const label = computed(() => props.labelOverride ?? (props.state === 'created' ? 'Đã tạo · Đang đăng nhập…' : phaseLabels.value[phase.value] ?? 'Đăng nhập'));
</script>
<template>
  <DopAsyncButton ref="button" v-bind="$attrs" :class="v1 ? (mode === 'passkey' ? 'btn-secondary' : 'btn-primary') : undefined"
    :label="label" :phase="phase" :phase-labels="candidateLabels"
    :lock-width="v1" :live="v1" :icon-motion-only="v1" :variant="mode === 'passkey' ? 'outline' : 'primary'"
    :icon="!v1 ? 'none' : mode === 'passkey' ? 'key' : 'arrow'" :type="mode === 'passkey' ? 'button' : 'submit'"
    :disabled="disabled" :described-by="describedBy" @click="emit('click', $event)" />
</template>
