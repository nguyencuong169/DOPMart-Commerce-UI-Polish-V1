<script setup lang="ts">
import { computed, ref, watch, useTemplateRef } from 'vue'
import { vPackRetail } from '../../../../apps/pack-retail-directive'
import type { PackRetailPrice } from '../../../../apps/combo-retail-comparison'
import { packshotMatte } from '../../../../apps/packshot-white-matte'
import { compactProductPhotoSize, productPhotoSize } from '../../../../apps/product-photo-size'
import { productThumbnailUrl } from '../../../../apps/product-artwork-variants'
import { catalog, liveArtworkRevision } from '../domain/catalog'
import AppIcon from './AppIcon.vue'
import { packStyle } from '../domain/artwork'
import { legacyMilkStudioFrame, measuredStudioFrame, productStudioFrame } from '../domain/productStudio'
import { fallbackGround, groundVars, measureProductGround, studioGround, type ProductGround, type ArtworkBox } from '../domain/productGround'

const props = defineProps<{ sku: number; studio?: boolean; ground?: boolean; reflect?: boolean; ensemble?: boolean; compact?: boolean; thumbnail?: 320|640; retail?: PackRetailPrice }>()
const emit=defineEmits<{ floor: [ground:ProductGround]; artwork: [box:ArtworkBox] }>()
const product = computed(() => catalog[props.sku])
const source = computed(() => { void liveArtworkRevision.value; return product.value.image })
const size=computed(()=>(props.compact?compactProductPhotoSize:productPhotoSize)(source.value))
const failed=ref(false)
const thumbnailFailed=ref(false)
// Foreground and rear copy use the same chosen resource; reflections on detail
// keep original pixels. Matte/ground analysis happens on the actual rendered source.
const renderedSource=computed(()=>!props.reflect&&!thumbnailFailed.value&&(props.thumbnail||props.compact)?productThumbnailUrl(source.value,props.thumbnail??320)??source.value:source.value)
const photo=useTemplateRef<HTMLImageElement>('product-photo')
const matte=ref<string>()
const measured=ref<ProductGround>(fallbackGround)
const pictureRatio=ref(1)
const maskedFrame=computed(()=>{
 if(failed.value)return
 const frame=(props.studio?productStudioFrame:legacyMilkStudioFrame)(product.value.sourceId,source.value)
 // Keep hand-drawn masks for known opaque legacy photos only.
 return frame?.style.clipPath?frame:undefined
})
const studioFrame=computed(()=>{
 if(maskedFrame.value)return maskedFrame.value
 if(!props.ensemble&&props.studio&&source.value&&measured.value.artworkBox)
  return measuredStudioFrame(source.value,measured.value.artworkBox,pictureRatio.value,size.value?.edge)
})
const artworkBox=computed(()=>{
 if(studioFrame.value)return studioFrame.value.artworkBox
 if(measured.value.artworkBox)return measured.value.artworkBox
 const w=Math.min(1,pictureRatio.value),h=Math.min(1,1/pictureRatio.value)
 return {left:(1-w)/2,top:(1-h)/2,width:w,height:h}
})
// Reproject the API photo into its tight, natural-aspect sprite slot. The
// CSS width cap can now use visible packaging rather than transparent pixels.
const photoStyle=computed(()=>{
 const frame=studioFrame.value?.style
 if(!props.ensemble){
  // If a separate API host does not allow pixel sampling, keep the
  // calibrated silhouette size rather than showing the full-size canvas.
  if(!frame&&props.studio&&size.value)return {'--raw-photo-scale':size.value.scale}
  return frame
 }
 const b=artworkBox.value
 const pct=(value:number)=>value+'%'
 const n=(value:string|undefined,alt:number)=>value===undefined?alt:Number.parseFloat(value)
 return {
  width:pct(n(frame?.width,100)/b.width),
  height:pct(n(frame?.height,100)/b.height),
  left:pct((n(frame?.left,0)-b.left*100)/b.width),
  top:pct((n(frame?.top,0)-b.top*100)/b.height),
  clipPath:frame?.clipPath,
 }
})
const reflectedPaint=computed(()=>({ ...photoStyle.value, backgroundImage:'url('+JSON.stringify(renderedSource.value)+')' }))
const ensembleStyle=computed(()=>{
 if(!props.ensemble)return undefined
 const b=artworkBox.value
 return {
  // Normalize against a common square before the front/back row limits.
  '--pack-width':size.value?size.value.edge*Math.min(1,b.width/b.height):undefined,
  '--pack-edge':size.value?.edge,
  '--art-ratio':b.width/b.height,aspectRatio:String(b.width/b.height),
  '--floor-y':'100%',
 }
})
const floor=computed(()=>studioFrame.value?{...studioGround,y:studioFrame.value.groundY,width:studioFrame.value.groundWidth}:measured.value)
watch([()=>props.sku,()=>source.value],()=>{failed.value=false;thumbnailFailed.value=false;measured.value=fallbackGround;pictureRatio.value=1;matte.value=undefined})
watch(renderedSource,()=>{measured.value=fallbackGround;pictureRatio.value=1;matte.value=undefined})
watch(floor,value=>{if(props.ground)emit('floor',value)},{immediate:true})
watch(artworkBox,value=>{if(props.ground)emit('artwork',value)},{immediate:true})
async function loaded(){
 const image=photo.value
 if(!image?.complete||!image.naturalWidth||maskedFrame.value||!(props.ground||props.studio||props.ensemble))return
 pictureRatio.value=image.naturalWidth/image.naturalHeight
 const url=image.currentSrc||image.src
 if(props.ensemble){
  const mask=await packshotMatte(image)
  if(photo.value===image&&(image.currentSrc||image.src)===url&&!failed.value)matte.value=mask
 }
 const result=await measureProductGround(image)
 if(photo.value===image&&(image.currentSrc||image.src)===url&&!failed.value)measured.value=result
}
watch(photo,loaded,{flush:'post'})
function failedPhoto(){if(renderedSource.value!==source.value&&!thumbnailFailed.value){thumbnailFailed.value=true}else failed.value=true;measured.value=fallbackGround;pictureRatio.value=1}
const pack = computed(() => product.value.sourceId ? null : packStyle(props.sku))
</script>

<template>
  <span v-if="ground && source && !failed" v-pack-retail="retail" class="pack api-pack studio-pack ground-pack"
    :class="{ 'ensemble-photo': ensemble }" :style="[groundVars(floor),ensembleStyle]" :data-reflective="reflect && floor.reflective ? '' : undefined" aria-hidden="true">
    <i class="ground-art-window">
      <img ref="product-photo" class="studio-photo" :class="{ 'ground-raw': !studioFrame }"
        :src="renderedSource" :style="[photoStyle, matte ? {maskImage: 'url('+matte+')',maskSize:'contain',maskPosition:'center',maskRepeat:'no-repeat'} : undefined]" :data-combo-matte="!!matte || undefined" alt="" draggable="false" decoding="async"
        @load="loaded" @error="failedPhoto" />
    </i>
    <i v-if="reflect && floor.reflective" class="pack-reflection" aria-hidden="true">
      <i class="ground-art-window">
        <i class="studio-photo reflection-paint" :class="{ 'ground-raw': !studioFrame }"
          :style="reflectedPaint"></i>
      </i>
    </i>
  </span>
  <span v-else-if="source&&!failed&&(studio||maskedFrame)" class="pack api-pack studio-pack" aria-hidden="true">
    <img ref="product-photo" class="studio-photo" :class="{ 'ground-raw': !studioFrame }" :src="renderedSource" :style="photoStyle"
      alt="" draggable="false" decoding="async" @load="loaded" @error="failedPhoto" />
  </span>
  <img v-else-if="source&&!failed" class="pack api-pack" :src="renderedSource" alt="" draggable="false" decoding="async"
    @error="failedPhoto" />
  <i v-else-if="pack" v-pack-retail="retail" class="pack" :class="[pack.atlas, { 'reflect-sprite': reflect }]" :style="pack.style" aria-hidden="true"></i>
  <i v-else v-pack-retail="retail" class="pack api-pack api-pack-empty" aria-hidden="true"><AppIcon name="bag" /></i>
</template>


<style scoped>
.studio-pack{position:relative;overflow:clip}
.studio-photo{position:absolute;display:block;max-width:none;object-fit:fill}
.studio-pack.ground-pack{overflow:visible}
.ground-art-window{display:block;position:absolute;inset:0;overflow:clip}
.studio-photo.ground-raw{inset:0;width:100%;height:100%;object-fit:contain;scale:var(--raw-photo-scale,1);transform-origin:50% 94%}
.reflection-paint{background-size:100% 100%;background-repeat:no-repeat;background-position:center}
.reflection-paint.ground-raw{background-size:contain}
.pack-reflection>.ground-art-window{
 inset:calc(-1 * var(--floor-y)) 0 auto;height:100%;
 transform:scaleY(-1);transform-origin:50% var(--floor-y)
}
</style>
