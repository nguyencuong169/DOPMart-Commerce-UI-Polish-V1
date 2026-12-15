<script setup lang="ts">
import { computed, nextTick, reactive, ref } from 'vue'
import FormField from '../components/common/FormField.vue'
import StatusMessage from '../components/common/StatusMessage.vue'
import { validateForm, type FormFieldSpec, type FormValues } from '../forms/validation'

const props = defineProps<{ id: string; fields: readonly FormFieldSpec[]; initialValues?: FormValues; owner?: string; compact?: boolean; fieldIds?: Record<string, string>; disclosure?: { field:string; label:string } }>()
const emit = defineEmits<{ valid: [values: FormValues] }>()
const values = reactive<FormValues>(Object.fromEntries(props.fields.map(field => [field.name, props.initialValues?.[field.name] ?? ''])))
const submitted = ref(false)
const form = ref<HTMLFormElement>()
const result = computed(() => validateForm(props.fields, values))
const invalid = computed(() => submitted.value && Object.keys(result.value.errors).length > 0)

async function submit() {
 submitted.value = true
 if (!invalid.value) {
  emit('valid', result.value.values)
  return
 }
 await nextTick()
 form.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
}
</script>

<template>
  <form :id="id" ref="form" class="stack validated-form" :data-owner="owner" :autocomplete="owner || compact ? 'off' : undefined" novalidate @submit.stop.prevent="submit">
    <StatusMessage v-if="invalid && !compact" tone="error">Kiểm tra các mục được đánh dấu trước khi tiếp tục.</StatusMessage>
    <slot name="before-fields" :values="values" />
    <template v-for="field in fields" :key="field.name">
      <details v-if="disclosure?.field === field.name" class="form-disclosure" :open="Boolean(initialValues?.[field.name] || (submitted && result.errors[field.name]))">
        <summary>{{ disclosure.label }}</summary>
        <FormField v-model="values[field.name]" :id="fieldIds?.[field.name] ?? id+'-'+field.name"
          :field="field" :error="submitted ? result.errors[field.name] : undefined" />
      </details>
      <FormField v-else v-model="values[field.name]" :id="fieldIds?.[field.name] ?? id+'-'+field.name"
        :field="field" :error="submitted ? result.errors[field.name] : undefined" />
    </template>
    <slot :values="values" />
  </form>
</template>
