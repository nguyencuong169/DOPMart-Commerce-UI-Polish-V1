<script setup lang="ts">
import { computed, ref } from 'vue'
import { Label, Toggle } from 'reka-ui'
import FormSelect from './FormSelect.vue'
import type { FormFieldSpec } from '../../forms/validation'

const props = defineProps<{ id: string; field: FormFieldSpec; error?: string }>()
const value = defineModel<string>({ required: true })
const revealed = ref(false)
const describedBy = computed(() => [props.field.help && props.id+'-help', props.error && props.id+'-error'].filter(Boolean).join(' ') || undefined)
</script>

<template>
  <div class="field common-field" :class="{ 'field-invalid': error }">
    <Label :id="id+'-label'" :for="id" :class="{ sr: field.hideLabel }">{{ field.label }}</Label>
    <FormSelect v-if="field.type === 'select'" :id="id" v-model="value" :name="field.name" :options="field.options ?? []" :option-labels="field.optionLabels"
      :required="field.required" :error="error" :described-by="describedBy" />
    <textarea v-else-if="field.type === 'textarea'" :id="id" v-model="value" :name="field.name" :autocomplete="field.autocomplete" :maxlength="field.maxLength"
      :placeholder="field.placeholder" :required="field.required" :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="describedBy" rows="3"></textarea>
    <div v-else class="field-input" :class="{ 'field-password': field.type === 'password' }">
      <input :id="id" v-model="value" :name="field.name" :type="revealed ? 'text' : field.type ?? 'text'"
        :autocomplete="field.autocomplete" :placeholder="field.placeholder" :maxlength="field.maxLength"
        :required="field.required" :aria-invalid="error ? 'true' : undefined" :aria-describedby="describedBy">
      <Toggle v-if="field.type === 'password'" v-model="revealed" class="password-toggle" :aria-controls="id"
        :aria-label="(revealed ? 'Ẩn ' : 'Hiện ') + field.label.toLocaleLowerCase('vi')">{{ revealed ? 'Ẩn' : 'Hiện' }}</Toggle>
    </div>
    <small v-if="field.help" :id="id+'-help'" class="field-help">{{ field.help }}</small>
    <small v-if="error" :id="id+'-error'" class="field-error">{{ error }}</small>
  </div>
</template>
