<script setup lang="ts">
import { computed, ref, watch, useTemplateRef } from 'vue'
import { catalog } from '../domain/catalog'
import AppIcon from './AppIcon.vue'
import { packStyle } from '../domain/artwork'
import { legacyMilkStudioFrame, productStudioFrame } from '../domain/productStudio'
import { fallbackGround, groundVars, measureProductGround, studioGround, type ProductGround } from '../domain/productGround'

const props = defineProps<{ sku: number; studio?: boolean; ground?: boolean; reflect?: boolean }>()
const emit=defineEmits<{ floor: [ground:ProductGround] }>()
const product = computed(() => catalog[props.sku])
const failed=ref(false)
const studioFrame=computed(()=>failed.value?undefined
 :(props.studio?productStudioFrame:legacyMilkStudioFrame)(product.value.sourceId,product.value.image))
const reflectedPaint=computed(()=>({ ...studioFrame.value?.style, backgroundImage:'url('+JSON.stringify(product.value.image)+')' }))
const photo=useTemplateRef<HTMLImageElement>('ground-photo')
const measured=ref<ProductGround>(fallbackGround)
const floor=computed(()=>studioFrame.value?{...studioGround,y:studioFrame.value.groundY,width:studioFrame.value.groundWidth}:measured.value)
watch([()=>props.sku,()=>product.value.image],()=>{failed.value=false;measured.value=fallbackGround})
watch(floor,value=>{if(props.ground)emit('floor',value)},{immediate:true})
async function loaded(){
 const image=photo.value
 if(!image?.complete||!image.naturalWidth||studioFrame.value)return
 const url=image.currentSrc||image.src
 const result=await measureProductGround(image)
 if(photo.value===image&&(image.currentSrc||image.src)===url&&!failed.value)measured.value=result
}
watch(photo,loaded,{flush:'post'})
function failedPhoto(){failed.value=true;measured.value=fallbackGround}
const pack = computed(() => product.value.sourceId ? null : packStyle(props.sku))
</script>

<template>
  <span v-if="ground && product.image && !failed" class="pack api-pack studio-pack ground-pack"
    :style="groundVars(floor)" :data-reflective="reflect && floor.reflective ? '' : undefined" aria-hidden="true">
    <i class="ground-art-window">
      <img ref="ground-photo" class="studio-photo" :class="{ 'ground-raw': !studioFrame }"
        :src="product.image" :style="studioFrame?.style" alt="" draggable="false" decoding="async"
        @load="loaded" @error="failedPhoto" />
    </i>
    <i v-if="reflect && floor.reflective" class="pack-reflection" aria-hidden="true">
      <i class="ground-art-window">
        <i class="studio-photo reflection-paint" :class="{ 'ground-raw': !studioFrame }"
          :style="reflectedPaint"></i>
      </i>
    </i>
  </span>
  <span v-else-if="studioFrame" class="pack api-pack studio-pack" aria-hidden="true">
    <img class="studio-photo" :src="studioFrame.src" :style="studioFrame.style" alt="" draggable="false" decoding="async"
      @error="failed=true" />
  </span>
  <img v-else-if="product.image&&!failed" class="pack api-pack" :src="product.image" alt="" draggable="false" decoding="async"
    @error="failed=true" />
  <i v-else-if="pack" class="pack" :class="[pack.atlas, { 'reflect-sprite': reflect }]" :style="pack.style" aria-hidden="true"></i>
  <i v-else class="pack api-pack api-pack-empty" aria-hidden="true"><AppIcon name="bag" /></i>
</template>


<style scoped>
.studio-pack{position:relative;overflow:clip}
.studio-photo{position:absolute;display:block;max-width:none;object-fit:fill}
.studio-pack.ground-pack{overflow:visible}
.ground-art-window{display:block;position:absolute;inset:0;overflow:clip}
.studio-photo.ground-raw{inset:0;width:100%;height:100%;object-fit:contain}
.reflection-paint{background-size:100% 100%;background-repeat:no-repeat;background-position:center}
.reflection-paint.ground-raw{background-size:contain}
.pack-reflection>.ground-art-window{
 inset:calc(-1 * var(--floor-y)) 0 auto;height:100%;
 transform:scaleY(-1);transform-origin:50% var(--floor-y)
}
</style>
