<script setup lang="ts">
import { nextTick } from 'vue';
import { FieldRoot, FieldControl } from 'reka-ui';
import DopFormField from './DopFormField.vue';

/** Single text/telephone/email/textarea pattern. Reka supplies the control;
 * the owning form retains its shared JS validation and server reconciliation. */
const props = withDefaults(defineProps<{
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  errorId?: string;
  hint?: string;
  hintId?: string;
  preserveHintOnError?: boolean;
  disabled?: boolean;
  state?: 'idle' | 'pending' | 'disabled' | 'readonly';
  type?: 'text' | 'email' | 'tel';
  multiline?: boolean;
  rows?: number;
  maxlength?: number;
  minlength?: number;
  autocapitalize?: string;
  spellcheck?: boolean;
  inputmode?: 'none'|'text'|'decimal'|'numeric'|'tel'|'search'|'email'|'url';
  inputClass?: string;
  autocomplete?: string;
  placeholder?: string;
}>(), { type: 'text', state: 'idle', rows: 3 });
const model = defineModel<string>({ required: true });
const emit = defineEmits<{ blur: []; change: [] }>();
function update(value: string | number) {
  model.value = String(value);
  void nextTick(() => emit('change'));
}
</script>

<template>
  <FieldRoot as-child :name="props.id" :required="required" :disabled="disabled || state === 'disabled'" :invalid="!!error">
    <DopFormField :id="id" :label="label" :required="required" :error="error" :error-id="errorId" :hint="hint" :hint-id="hintId" :preserve-hint-on-error="preserveHintOnError" :state="disabled ? 'disabled' : state">
      <template #default="{attrs}">
        <FieldControl v-bind="attrs" :as="multiline ? 'textarea' : 'input'" :type="multiline ? undefined : type"
          :rows="multiline ? rows : undefined" :maxlength="maxlength" :minlength="minlength" :autocomplete="autocomplete" :placeholder="placeholder" :autocapitalize="autocapitalize" :spellcheck="spellcheck" :inputmode="inputmode"
          :readonly="state === 'readonly'" :class="inputClass || 'checkout-input'" :model-value="model"
          @update:model-value="update" @blur="emit('blur')" />
      </template>
    </DopFormField>
  </FieldRoot>
</template>
