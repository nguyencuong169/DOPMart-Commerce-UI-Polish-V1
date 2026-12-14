<script setup lang="ts">
import { computed } from 'vue'
import { packStyle } from '../domain/artwork'

const props = defineProps<{ sku: number }>()
const pack = computed(() => packStyle(props.sku))
</script>

<template>
  <i class="pack" :class="pack.atlas" :style="pack.style" aria-hidden="true"></i>
</template>
