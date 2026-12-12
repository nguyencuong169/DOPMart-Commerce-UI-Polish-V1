<script setup lang="ts">
import { computed, useId } from 'vue'

/**
 * Flat translucent field with a floating label. When filled (or focused) the
 * label shrinks to the top and a thin underline appears, as in the reference.
 */
const props = withDefaults(
  defineProps<{
    label: string
    type?: string
    autocomplete?: string
    inputmode?: 'text' | 'numeric' | 'email'
    required?: boolean
    error?: string
  }>(),
  { type: 'text', autocomplete: undefined, inputmode: undefined, required: false, error: undefined },
)

const model = defineModel<string>({ default: '' })
const id = `ff-${useId()}`
const floated = computed(() => model.value.length > 0 || props.type === 'date')
</script>

<template>
  <div>
    <div
      class="group relative h-14 bg-white/[0.14] transition-colors duration-300 focus-within:bg-white/[0.2]"
      :class="error ? 'ring-1 ring-theme-accent' : ''"
    >
      <input
        :id="id"
        v-model="model"
        :type="type"
        :autocomplete="autocomplete"
        :inputmode="inputmode"
        :required="required"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="error ? `${id}-err` : undefined"
        placeholder=" "
        class="peer absolute inset-0 h-full w-full bg-transparent px-4 pb-1.5 pt-5 text-sm text-white outline-none [color-scheme:dark]"
      />
      <label
        :for="id"
        class="pointer-events-none absolute left-4 origin-left text-sm text-white/65 transition-all duration-300 ease-out-expo peer-focus:top-2 peer-focus:translate-y-0 peer-focus:text-[10px] peer-focus:text-white/80 peer-[:not(:placeholder-shown)]:top-2 peer-[:not(:placeholder-shown)]:translate-y-0 peer-[:not(:placeholder-shown)]:text-[10px]"
        :class="floated ? 'top-2 translate-y-0 text-[10px]' : 'top-1/2 -translate-y-1/2'"
      >
        {{ label }}
      </label>
      <span
        class="pointer-events-none absolute inset-x-0 bottom-0 h-px origin-left scale-x-0 bg-white transition-transform duration-500 ease-out-expo peer-focus:scale-x-100 peer-[:not(:placeholder-shown)]:scale-x-100"
      />
    </div>
    <p v-if="error" :id="`${id}-err`" class="mt-1.5 text-[11px] font-medium text-white" role="alert">{{ error }}</p>
  </div>
</template>
