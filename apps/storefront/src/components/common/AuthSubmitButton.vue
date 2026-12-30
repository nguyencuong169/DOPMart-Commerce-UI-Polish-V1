<script setup lang="ts">
import { computed, ref } from 'vue';
import type { AsyncActionPhase } from '../../composables/useAsyncAction';
import DopAsyncButton from './DopAsyncButton.vue';

export type AuthButtonMode = 'login' | 'register' | 'passkey';
export type AuthButtonState =
  | 'idle'
  | 'submitting'
  | 'created'
  | 'waiting'
  | 'checking'
  | 'success'
  | 'redirecting'
  | 'retry'
  | 'recovery';

const props = withDefaults(defineProps<{
  mode: AuthButtonMode;
  state: AuthButtonState;
  /** Real destination copy, e.g. "Đang chuyển đến thanh toán…" (derived from redirectPath). */
  redirectLabel?: string;
  disabled?: boolean;
  describedBy?: string;
}>(), {
  redirectLabel: 'Đang chuyển hướng…',
});

const emit = defineEmits<{ click: [event: MouseEvent] }>();

const buttonRef = ref<{ focus: (options?: FocusOptions) => void }>();
defineExpose({ focus: (options?: FocusOptions) => buttonRef.value?.focus(options) });

const phase = computed<AsyncActionPhase>(() => {
  if (props.state === 'submitting' || props.state === 'created') return 'pending';
  return props.state;
});

const phaseLabels = computed<Partial<Record<AsyncActionPhase, string>>>(() => {
  if (props.mode === 'passkey') {
    return {
      idle: 'Đăng nhập bằng Passkey',
      pending: 'Đang kiểm tra Passkey…',
      waiting: 'Xác thực trên thiết bị…',
      checking: 'Đang kiểm tra Passkey…',
      success: 'Thành công',
      redirecting: props.redirectLabel,
      retry: 'Thử lại Passkey',
      recovery: 'Thử lại Passkey',
    };
  }
  if (props.mode === 'register') {
    return {
      idle: 'Tạo tài khoản',
      pending: props.state === 'created' ? 'Đã tạo · Đang đăng nhập…' : 'Đang tạo tài khoản…',
      checking: 'Đang kiểm tra…',
      success: 'Hoàn tất',
      redirecting: props.redirectLabel,
      retry: 'Thử lại',
      recovery: 'Thử đăng nhập',
    };
  }
  return {
    idle: 'Đăng nhập',
    pending: 'Đang xác thực…',
    checking: 'Đang kiểm tra…',
    success: 'Thành công',
    redirecting: props.redirectLabel,
    retry: 'Thử lại',
    recovery: 'Thử đăng nhập',
  };
});

const label = computed(() => {
  if (props.mode === 'register' && props.state === 'created') {
    return 'Đã tạo · Đang đăng nhập…';
  }
  return phaseLabels.value[phase.value] ?? phaseLabels.value.idle ?? 'Đăng nhập';
});

const variant = computed<'primary' | 'outline'>(() =>
  props.mode === 'passkey' ? 'outline' : 'primary',
);

const icon = computed<'key' | 'arrow'>(() =>
  props.mode === 'passkey' ? 'key' : 'arrow',
);

const buttonType = computed<'submit' | 'button'>(() =>
  props.mode === 'passkey' ? 'button' : 'submit',
);

const buttonClass = computed(() =>
  props.mode === 'passkey'
    ? 'purchase-btn purchase-btn-outline v1-passkey-submit'
    : 'btn-pill-primary commerce-auth-submit',
);
</script>

<template>
  <DopAsyncButton
    ref="buttonRef"
    :class="buttonClass"
    :type="buttonType"
    :variant="variant"
    :icon="icon"
    lock-width
    live
    :phase="phase"
    :label="label"
    :phase-labels="phaseLabels"
    :disabled="disabled"
    :described-by="describedBy"
    @click="emit('click', $event)"
  />
</template>
