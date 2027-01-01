<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue';
import { CircleAlert, CheckCircle2 } from '@lucide/vue';
import DopAsyncButton from './DopAsyncButton.vue';
import { trapTab } from '../../utils/modalFocus';

const props = withDefaults(defineProps<{
  title: string; message: string; confirmLabel?: string; cancelLabel?: string;
  busy?: boolean; canConfirm?: boolean; error?: string; status?: string;
  tone?: 'danger' | 'primary' | 'success'; success?: boolean;
}>(), { cancelLabel: 'Quay lại', canConfirm: true, tone: 'danger' });
const emit = defineEmits<{ confirm: []; cancel: [] }>();
const dialog = ref<HTMLDialogElement | null>(null);
const cancelButton = ref<HTMLButtonElement | null>(null);
const confirmButton = ref<InstanceType<typeof DopAsyncButton> | null>(null);
const titleId = useId(), messageId = useId();
let trigger: HTMLElement | null = null;
let backdropStart = false;

function dismiss() {
  if (!props.busy && !props.success) emit('cancel');
}
function onCancel(event: Event) { event.preventDefault(); dismiss(); }
function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') event.stopPropagation();
  if (dialog.value) trapTab(event, dialog.value);
}
function onPointer(event: PointerEvent) { backdropStart = event.target === dialog.value; }
function onClick(event: MouseEvent) {
  if (backdropStart && event.target === dialog.value) dismiss();
  backdropStart = false;
}
function confirm() {
  if (!props.busy && props.canConfirm) emit('confirm');
}
onMounted(async () => {
  trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  dialog.value?.showModal();
  await nextTick();
  (props.success ? confirmButton.value : cancelButton.value)?.focus({ preventScroll: true });
});
onBeforeUnmount(() => {
  const el = dialog.value;
  if (el?.open) el.close();
  void nextTick(() => {
    // Do not steal the destination focus a successful mutation already set.
    if (trigger?.isConnected && !trigger.matches(':disabled') &&
        (document.activeElement === document.body || document.activeElement === el || el?.contains(document.activeElement))) {
      trigger.focus({ preventScroll: true });
    }
  });
});
const reserveConfirmLabels = computed(() => ['Đang xử lý…', props.confirmLabel, 'Đã hiểu', 'Xác nhận']);
</script>

<template>
  <dialog ref="dialog" class="v1-confirmation-dialog" :aria-labelledby="titleId" :aria-describedby="messageId" aria-modal="true"
    :data-tone="success ? 'success' : tone" @cancel="onCancel" @keydown="onKey" @pointerdown="onPointer" @click="onClick">
    <div class="v1-confirmation-content" :aria-busy="busy || undefined">
      <span class="v1-confirmation-icon" aria-hidden="true"><CheckCircle2 v-if="success || tone === 'success'" :size="24"/><CircleAlert v-else :size="24"/></span>
      <h2 :id="titleId">{{ title }}</h2>
      <p :id="messageId">{{ message }}</p>
      <slot />
      <p v-if="error" class="v1-confirmation-error" role="alert">{{ error }}</p>
      <p v-if="status" role="status">{{ status }}</p>
      <div class="v1-confirmation-actions">
        <button v-if="!success" ref="cancelButton" type="button" class="purchase-btn purchase-btn-outline" :disabled="busy" @click="dismiss">{{ cancelLabel }}</button>
        <DopAsyncButton ref="confirmButton" type="button" icon="none" class="purchase-btn" :class="!success && tone === 'danger' ? 'purchase-btn-danger' : 'purchase-btn-primary'"
          :variant="!success && tone === 'danger' ? 'danger' : 'primary'" :reserve-labels="reserveConfirmLabels" :phase="busy ? 'pending' : 'idle'"
          :label="busy ? 'Đang xử lý…' : confirmLabel || (success ? 'Đã hiểu' : 'Xác nhận')"
          :disabled="!canConfirm" @click="confirm" />
      </div>
    </div>
  </dialog>
</template>
