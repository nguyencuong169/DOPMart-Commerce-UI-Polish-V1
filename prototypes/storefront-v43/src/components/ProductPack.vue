<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { catalog } from '../domain/catalog'
import AppIcon from './AppIcon.vue'
import { packStyle } from '../domain/artwork'
import { productStudioFrame } from '../domain/productStudio'

const props = defineProps<{ sku: number; studio?: boolean }>()
const product = computed(() => catalog[props.sku])
const failed=ref(false),studioFailed=ref(false)
const studioFrame=computed(()=>props.studio&&!studioFailed.value
 ?productStudioFrame(product.value.sourceId,product.value.image):undefined)
watch([()=>props.sku,()=>product.value.image],()=>{failed.value=false;studioFailed.value=false})
const pack = computed(() => product.value.sourceId ? null : packStyle(props.sku))
</script>

<template>
  <span v-if="studioFrame" class="pack api-pack studio-pack" :class="{ 'studio-pack--contrast': studioFrame.contrastEdge }" aria-hidden="true">
    <img class="studio-photo" :src="studioFrame.src" :style="studioFrame.style" alt="" draggable="false" decoding="async"
      @error="studioFailed=true" />
  </span>
  <img v-else-if="product.image&&!failed" class="pack api-pack" :src="product.image" alt="" draggable="false" decoding="async"
    @error="failed=true" />
  <i v-else-if="pack" class="pack" :class="pack.atlas" :style="pack.style" aria-hidden="true"></i>
  <i v-else class="pack api-pack api-pack-empty" aria-hidden="true"><AppIcon name="bag" /></i>
</template>


<style scoped>
.studio-pack{position:relative;overflow:clip}
.studio-photo{position:absolute;display:block;max-width:none;object-fit:fill}
</style>
