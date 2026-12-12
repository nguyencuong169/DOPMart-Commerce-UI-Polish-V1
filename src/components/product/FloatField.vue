<script setup lang="ts">
import { computed, useId } from 'vue'

/**
 * Clean translucent field with a floating label matching Reference Image 3:
 * light-regular typography (`font-normal`, never clunky bold), subtle `50px`
 * height, and a crisp `1px` white bottom underline when filled or focused.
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
      class="group relative h-[50px] rounded-[2px] bg-white/[0.15] transition-colors duration-200 focus-within:bg-white/[0.2]"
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
        class="peer absolute inset-0 h-full w-full bg-transparent px-4 pb-1.5 pt-5 font-sans text-[13px] font-normal text-white outline-none [color-scheme:dark]"
      />
      <label
        :for="id"
        class="pointer-events-none absolute left-4 origin-left font-sans font-normal text-white/60 transition-all duration-200 ease-out peer-focus:top-2 peer-focus:translate-y-0 peer-focus:text-[9.5px] peer-focus:text-white/70 peer-[:not(:placeholder-shown)]:top-2 peer-[:not(:placeholder-shown)]:translate-y-0 peer-[:not(:placeholder-shown)]:text-[9.5px]"
        :class="floated ? 'top-2 translate-y-0 text-[9.5px]' : 'top-1/2 -translate-y-1/2 text-[12.5px]'"
      >
        {{ label }}
      </label>
      <span
        class="pointer-events-none absolute inset-x-0 bottom-0 h-px origin-left scale-x-0 bg-white/85 transition-transform duration-300 ease-out peer-focus:scale-x-100 peer-[:not(:placeholder-shown)]:scale-x-100"
      />
    </div>
    <p v-if="error" :id="`${id}-err`" class="mt-1 text-[10.5px] font-normal text-white/90" role="alert">{{ error }}</p>
  </div>
</template>
