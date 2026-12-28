<script setup lang="ts">
import { ref, watch } from 'vue';
const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ keep: []; discard: [] }>();
const dialog = ref<HTMLDialogElement>();

watch(() => props.open, (open) => {
  const el = dialog.value;
  if (!el || open === el.open) return;
  if (open) el.showModal();
  else el.close();
}, { flush: 'post' });
</script>

<template>
  <dialog ref="dialog" class="seller-discard-dialog" aria-labelledby="seller-discard-title" aria-describedby="seller-discard-help"
    @cancel.prevent="emit('keep')" @keydown.esc.stop>
    <h2 id="seller-discard-title">Bỏ thay đổi chưa lưu?</h2>
    <p id="seller-discard-help">Thay đổi sẽ mất nếu bạn tiếp tục mà chưa lưu.</p>
    <div class="seller-discard-actions">
      <button type="button" class="seller-use-button seller-danger" @click="emit('discard')">Bỏ thay đổi</button>
      <button type="button" class="seller-use-button seller-primary" autofocus @click="emit('keep')">Tiếp tục chỉnh sửa</button>
    </div>
  </dialog>
</template>
