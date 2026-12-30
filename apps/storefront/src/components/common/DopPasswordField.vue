<script setup lang="ts">
import { computed } from 'vue';
import { Eye, EyeOff } from '@lucide/vue';
import DopFormField from './DopFormField.vue';

const props = withDefaults(defineProps<{
  id: string;
  label?: string;
  error?: string;
  describedBy?: string;
  mode?: 'current' | 'new';
  minimum?: number;
  disabled?: boolean;
  placeholder?: string;
  labelClass?: string;
  controlClass?: string;
  inputClass?: string;
  eyeClass?: string;
  feedbackClass?: string;
  hintId?: string;
}>(), { label: 'Mật khẩu', mode: 'current', minimum: 12, error: '' });
const model = defineModel<string>({ required: true });
const visible = defineModel<boolean>('visible', { default: false });
const emit = defineEmits<{ blur: [event: FocusEvent]; input: [event: Event] }>();
const length = computed(() => model.value.trim().length);
const enough = computed(() => length.value >= props.minimum);
const hint = computed(() => {
  if (props.mode !== 'new') return '';
  if (props.error) return 'Tối thiểu ' + props.minimum + ' ký tự.';
  if (enough.value) return 'Đủ độ dài yêu cầu (' + props.minimum + '+ ký tự).';
  return model.value.length
    ? 'Còn thiếu ' + (props.minimum - length.value) + ' ký tự · tối thiểu ' + props.minimum + ' ký tự.' + (model.value !== model.value.trim() ? ' Không tính khoảng trắng đầu/cuối.' : '')
    : 'Tối thiểu ' + props.minimum + ' ký tự (chỉ kiểm tra độ dài).';
});
</script>

<template>
  <DopFormField class="dop-password-field" :id="id" :label="label" :error="error" :hint="hint"
    :hint-id="hintId" :hint-tone="enough ? 'success' : 'neutral'" :preserve-hint-on-error="mode === 'new'"
    :state="disabled ? 'disabled' : 'idle'" :described-by="describedBy"
    :label-class="labelClass" :control-class="controlClass" :feedback-class="feedbackClass">
    <template #default="{ attrs }">
      <input v-bind="attrs" v-model="model" :class="inputClass" :placeholder="placeholder"
        :disabled="disabled" :type="visible ? 'text' : 'password'"
        :autocomplete="mode === 'new' ? 'new-password' : 'current-password'"
        required :minlength="minimum" maxlength="128" enterkeyhint="go"
        @blur="emit('blur', $event)" @input="emit('input', $event)" />
    </template>
    <template #suffix>
      <button type="button" class="dop-password-eye" :class="eyeClass" :disabled="disabled"
        :aria-label="visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'" :aria-pressed="visible"
        @click="visible = !visible">
        <EyeOff v-if="visible" :size="18" aria-hidden="true" />
        <Eye v-else :size="18" aria-hidden="true" />
      </button>
    </template>
    <template v-if="mode === 'new' && model.length" #before-message>
      <div class="dop-password-length" :data-complete="enough"
        role="progressbar" aria-label="Độ dài mật khẩu" aria-valuemin="0"
        :aria-valuemax="minimum" :aria-valuenow="Math.min(length, minimum)"
        :aria-valuetext="enough ? 'Đủ độ dài yêu cầu' : 'Còn thiếu ' + (minimum - length) + ' ký tự'">
        <span v-for="step in 4" :key="step" :data-ready="length >= minimum * step / 4" />
      </div>
    </template>
  </DopFormField>
</template>
