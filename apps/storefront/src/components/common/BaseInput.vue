<script setup lang="ts">
withDefaults(defineProps<{
  modelValue: string;
  type?: string;
  id?: string;
  name?: string;
  label?: string;
  placeholder?: string;
  autocomplete?: string;
  disabled?: boolean;
  required?: boolean;
  invalid?: boolean;
  describedby?: string;
}>(), { type: 'text', disabled: false, required: false, invalid: false });
const emit = defineEmits<{ 'update:modelValue': [value: string] }>();
function update(event: Event) { emit('update:modelValue', (event.target as HTMLInputElement).value); }
</script>
<template>
  <label v-if="label" class="ui-base-input-field">
    <span>{{ label }}</span>
    <input
      :id="id" :name="name" :type="type" :value="modelValue" :placeholder="placeholder"
      :autocomplete="autocomplete" :disabled="disabled" :required="required"
      :aria-invalid="invalid || undefined" :aria-describedby="describedby"
      class="checkout-input" @input="update"
    />
  </label>
  <input v-else
    :id="id" :name="name" :type="type" :value="modelValue" :placeholder="placeholder"
    :autocomplete="autocomplete" :disabled="disabled" :required="required"
    :aria-invalid="invalid || undefined" :aria-describedby="describedby"
    class="checkout-input" @input="update"
  />
</template>
<style scoped>
.ui-base-input-field { display: grid; gap: 8px; }
input:focus-visible { outline: 2px solid var(--commerce-focus, var(--primary)); outline-offset: 2px; }
</style>
