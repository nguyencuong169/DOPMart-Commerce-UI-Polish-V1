<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue';
import type { AsyncActionPhase } from '../../composables/useAsyncAction';
import { useTransientConfirmation } from '../../composables/useTransientConfirmation';
import DopAsyncButton from '../common/DopAsyncButton.vue';

const props = withDefaults(defineProps<{
  target: { code: string; id?: string };
  issuer?: string;
  isSaved: boolean;
  forGroup?: boolean;
  context?: 'deals' | 'wallet';
  busy?: boolean;
  saving?: boolean;
  checking?: boolean;
  problem?: { message: string; uncertain: boolean };
  disabled?: boolean;
  className?: string;
}>(), {
  context: 'deals',
  forGroup: false,
});

const emit = defineEmits<{
  save: [];
  use: [];
  check: [];
  stateChange: [phase: AsyncActionPhase];
}>();

const buttonRef = ref<{ focus: (options?: FocusOptions) => void }>();
defineExpose({ focus: (options?: FocusOptions) => buttonRef.value?.focus(options) });

const messageId = `voucher-action-err-${useId()}`;
const { confirmed, confirm, clear } = useTransientConfirmation(800);
const ownSave = ref(false);

watch(
  () => [props.target.code, props.target.id] as const,
  () => {
    ownSave.value = false;
    clear();
  },
);

watch(
  () => props.saving,
  (isSaving, wasSaving) => {
    if (isSaving) {
      ownSave.value = true;
      clear();
      return;
    }
    if (wasSaving && ownSave.value) {
      ownSave.value = false;
      if (props.isSaved && !props.problem) {
        confirm();
      }
    }
  },
);

watch(
  () => props.isSaved,
  (saved) => {
    if (!saved) {
      clear();
    }
  },
);

const nextLabel = computed(() =>
  props.context === 'wallet'
    ? 'Chọn mã'
    : props.forGroup
      ? 'Mở giỏ nhóm'
      : 'Sử dụng',
);

const phaseLabels = computed<Partial<Record<AsyncActionPhase, string>>>(() => {
  if (props.context === 'wallet') {
    return {
      next: 'Chọn mã',
      checking: 'Đang kiểm tra…',
      recovery: 'Kiểm tra lại',
    };
  }
  return {
    idle: 'Lưu mã',
    pending: 'Đang lưu…',
    success: 'Đã lưu',
    next: nextLabel.value,
    checking: 'Đang kiểm tra…',
    recovery: 'Kiểm tra lại',
    retry: 'Thử lại',
  };
});

const phase = computed<AsyncActionPhase>(() => {
  if (props.saving) return 'pending';
  if (props.checking) return 'checking';
  if (confirmed.value) return 'success';
  if (props.problem) return props.problem.uncertain ? 'recovery' : 'retry';
  if (props.context === 'wallet' || props.isSaved) return 'next';
  return 'idle';
});

const label = computed(() => phaseLabels.value[phase.value] ?? nextLabel.value);

const variant = computed<'primary' | 'outline'>(() => {
  if (phase.value === 'idle' || phase.value === 'pending' || phase.value === 'success') {
    return 'primary';
  }
  return 'outline';
});

const icon = computed<'none' | 'arrow'>(() =>
  phase.value === 'next' ? 'arrow' : 'none',
);

const isLocked = computed(() =>
  Boolean(props.disabled || props.busy || props.saving || props.checking || confirmed.value),
);

watch(
  phase,
  (nextPhase) => {
    emit('stateChange', nextPhase);
  },
  { immediate: true },
);

function press(): void {
  if (isLocked.value) return;
  if (props.problem) {
    if (props.problem.uncertain) {
      emit('check');
      return;
    }
    if (!props.isSaved && props.context === 'deals') {
      emit('save');
      return;
    }
    emit('use');
    return;
  }
  if (props.context === 'wallet' || props.isSaved) {
    emit('use');
    return;
  }
  emit('save');
}
</script>

<template>
  <div class="voucher-action-wrap">
    <DopAsyncButton
      ref="buttonRef"
      class="btn-save-code"
      :class="className"
      :variant="variant"
      :icon="icon"
      lock-width
      live
      :phase="phase"
      :label="label"
      :phase-labels="phaseLabels"
      :disabled="isLocked"
      :described-by="problem && !saving && !checking ? messageId : undefined"
      :aria-label="`${label} ${target.code}${issuer ? ` (${issuer})` : ''}`"
      @click="press"
    />
    <p
      v-if="problem && !saving && !checking"
      :id="messageId"
      class="voucher-action-error dop-action-status"
      role="alert"
      data-tone="error"
    >
      {{ problem.message }}
    </p>
  </div>
</template>
