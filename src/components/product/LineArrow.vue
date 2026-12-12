<script setup lang="ts">
/** Delicate white line arrow matching the subtle micro-arrows in the reference UI. */
withDefaults(defineProps<{ dir?: 'up' | 'down' | 'left' | 'right'; long?: boolean }>(), {
  dir: 'right',
  long: false,
})
</script>

<template>
  <svg
    v-if="dir === 'left' || dir === 'right'"
    :viewBox="long ? '0 0 28 8' : '0 0 18 8'"
    :class="long ? 'h-2 w-7' : 'h-2 w-[18px]'"
    fill="none"
    stroke="currentColor"
    stroke-width="1.1"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <template v-if="dir === 'right'">
      <path :d="long ? 'M1 4 H26.5' : 'M1 4 H16.5'" />
      <path :d="long ? 'M23.5 1.5 L26.5 4 L23.5 6.5' : 'M13.5 1.5 L16.5 4 L13.5 6.5'" />
    </template>
    <template v-else>
      <path :d="long ? 'M1.5 4 H27' : 'M1.5 4 H17'" />
      <path d="M4.5 1.5 L1.5 4 L4.5 6.5" />
    </template>
  </svg>
  <svg
    v-else
    viewBox="0 0 8 20"
    class="h-5 w-2"
    fill="none"
    stroke="currentColor"
    stroke-width="1.1"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <template v-if="dir === 'up'">
      <path d="M4 19 V1.5" />
      <path d="M1.5 4.5 L4 1.5 L6.5 4.5" />
    </template>
    <template v-else>
      <path d="M4 1 V18.5" />
      <path d="M1.5 15.5 L4 18.5 L6.5 15.5" />
    </template>
  </svg>
</template>
