<script setup lang="ts">
/** Thin white line arrow used for the quick-switch controls. */
withDefaults(defineProps<{ dir?: 'up' | 'down' | 'left' | 'right'; long?: boolean }>(), {
  dir: 'right',
  long: false,
})
</script>

<template>
  <svg
    v-if="dir === 'left' || dir === 'right'"
    :viewBox="long ? '0 0 72 12' : '0 0 40 12'"
    :class="long ? 'h-3 w-[72px]' : 'h-3 w-10'"
    fill="none"
    stroke="currentColor"
    stroke-width="1.2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <template v-if="dir === 'right'">
      <path :d="long ? 'M1 6 H70' : 'M1 6 H38'" />
      <path :d="long ? 'M64 1 L70 6 L64 11' : 'M32 1 L38 6 L32 11'" />
    </template>
    <template v-else>
      <path :d="long ? 'M2 6 H71' : 'M2 6 H39'" />
      <path d="M8 1 L2 6 L8 11" />
    </template>
  </svg>
  <svg
    v-else
    viewBox="0 0 12 44"
    class="h-11 w-3"
    fill="none"
    stroke="currentColor"
    stroke-width="1.2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <template v-if="dir === 'up'">
      <path d="M6 43 V2" />
      <path d="M1 8 L6 2 L11 8" />
    </template>
    <template v-else>
      <path d="M6 1 V42" />
      <path d="M1 36 L6 42 L11 36" />
    </template>
  </svg>
</template>
