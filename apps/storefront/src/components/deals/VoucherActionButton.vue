<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue';
import type { AsyncActionPhase } from '../../composables/useAsyncAction';
import { useTransientConfirmation } from '../../composables/useTransientConfirmation';
import DopAsyncButton from '../common/DopAsyncButton.vue';

const props = withDefaults(defineProps<{
  target: { code: string; id?: string };
  issuer?: string; isSaved: boolean; forGroup?: boolean; context?: 'deals' | 'wallet'; busy?: boolean; saving?: boolean;
  checking?: boolean; problem?: { message: string; uncertain: boolean }; disabled?: boolean; className?: string;
}>(), { context: 'deals', forGroup: false });
const emit = defineEmits<{ save: []; use: []; check: []; stateChange: [phase: AsyncActionPhase] }>();
const buttonRef = ref<InstanceType<typeof DopAsyncButton>>();
defineExpose({ focus: (options?: FocusOptions) => buttonRef.value?.focus(options) });
const { confirmed, confirm, clear } = useTransientConfirmation(800);
const ownSave = ref(false);
const messageId = useId();
watch([() => props.saving, () => props.isSaved], ([saving, saved], [wasSaving, wasSaved]) => {
  if (saving && !wasSaving && !saved) ownSave.value = true;
  if (!saving && wasSaving) {
    if (saved && ownSave.value) confirm();
    ownSave.value = false;
  }
  if (!saved && wasSaved) { clear(); ownSave.value = false; }
});
watch(() => props.target.id ?? props.target.code, () => { clear(); ownSave.value = false; });
const phase = computed<AsyncActionPhase>(() => props.saving ? 'pending' : props.checking ? 'checking' : props.problem?.uncertain ? 'recovery' :
  confirmed.value && props.isSaved ? 'success' : (props.isSaved || props.context === 'wallet') ? 'next' : props.problem ? 'retry' : 'idle');
const phaseLabels = computed<Partial<Record<AsyncActionPhase, string>>>(() => ({
  idle: 'Lưu mã', pending: 'Đang lưu…', success: 'Đã lưu',
  next: props.context === 'wallet' ? 'Chọn mã' : props.forGroup ? 'Mở giỏ nhóm' : 'Sử dụng',
  checking: 'Đang kiểm tra…', recovery: 'Kiểm tra lại', retry: 'Thử lại',
}));
const label = computed(() => phaseLabels.value[phase.value] ?? 'Lưu mã');
const name = computed(() => label.value + ' ' + props.target.code + (props.issuer && props.issuer !== 'DOP Mart' ? ' · ' + props.issuer : ''));
watch(phase, p => emit('stateChange', p));
function press() {
  if(props.disabled||props.busy||props.saving||props.checking||confirmed.value)return;
  if (props.problem?.uncertain) emit('check');
  else if (props.isSaved || props.context === 'wallet') emit('use');
  else emit('save');
}
</script>

<template>
  <DopAsyncButton ref="buttonRef" :class="[className || 'btn-save-code', phase === 'next' ? 'btn-primary' : 'btn-secondary']"
    :variant="phase === 'next' ? 'primary' : 'outline'" :label="label" :phase="phase"
    :phase-labels="phaseLabels" lock-width live :icon="phase==='idle'?'none':phase==='recovery'?'search':'arrow'"
    :disabled="busy || disabled" :aria-label="name" :described-by="problem?messageId:undefined" @click="press" />
  <p v-if="problem&&!saving&&!checking" :id="messageId" class="voucher-action-error dop-action-status" role="alert" data-tone="error">{{problem.message}}</p>
</template>
