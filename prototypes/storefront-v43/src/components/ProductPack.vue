<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { catalog } from '../domain/catalog'
import AppIcon from './AppIcon.vue'
import { packStyle } from '../domain/artwork'

const props = defineProps<{ sku: number }>()
const product = computed(() => catalog[props.sku])
const failed=ref(false)
watch(()=>product.value.image,()=>{failed.value=false})
const pack = computed(() => product.value.sourceId ? null : packStyle(props.sku))
</script>

<template>
  <img v-if="product.image&&!failed" class="pack api-pack" :src="product.image" alt="" draggable="false" decoding="async"
    @error="failed=true" />
  <i v-else-if="pack" class="pack" :class="pack.atlas" :style="pack.style" aria-hidden="true"></i>
  <i v-else class="pack api-pack api-pack-empty" aria-hidden="true"><AppIcon name="bag" /></i>
</template>
