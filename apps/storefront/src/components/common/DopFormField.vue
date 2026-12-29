<script setup lang="ts">
import { computed } from 'vue';

const props = withDefaults(defineProps<{
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  hintId?: string;
  errorId?: string;
  describedBy?: string;
  hintTone?: 'neutral' | 'success';
  preserveHintOnError?: boolean;
  state?: 'idle' | 'pending' | 'disabled' | 'readonly';
  labelClass?: string;
  controlClass?: string;
  feedbackClass?: string;
}>(), { error: '', hint: '', hintTone: 'neutral', state: 'idle' });
const hintId = computed(() => props.hintId || props.id + '-hint');
const errorId = computed(() => props.errorId || props.id + '-error');
const controlAttrs = computed(() => ({
  id: props.id,
  'aria-invalid': props.error ? true : undefined,
  'aria-describedby': [
    props.hint && (!props.error || props.preserveHintOnError) ? hintId.value : '',
    props.error ? errorId.value : '',
    props.describedBy,
  ].filter(Boolean).join(' ') || undefined,
}));
</script>

<template>
  <div class="dop-field" :data-state="error ? 'invalid' : state" :aria-busy="state === 'pending' || undefined">
    <label :for="id" class="dop-field-label" :class="labelClass"><span><span>{{ label }}</span><span v-if="required" aria-hidden="true" class="dop-field-required"> *</span></span></label>
    <div class="dop-field-control" :class="[controlClass, { 'is-error': !!error }]">
      <slot name="prefix" />
      <slot :attrs="controlAttrs" />
      <slot name="suffix" />
    </div>
    <div v-if="hint || error || $slots['before-message']" class="dop-field-feedback" :class="feedbackClass">
      <slot name="before-message" />
      <span v-if="hint && error && preserveHintOnError" :id="hintId" class="dop-field-sr-only">{{ hint }}</span>
      <p v-if="error" :id="errorId" class="dop-field-error" role="alert">{{ error }}</p>
      <small v-else-if="hint" :id="hintId" class="dop-field-hint" :data-complete="hintTone === 'success' || undefined">{{ hint }}</small>
    </div>
  </div>
</template>
