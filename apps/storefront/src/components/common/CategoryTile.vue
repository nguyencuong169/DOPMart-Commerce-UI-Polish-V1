<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Tag, Cookie, Package, ArrowRight } from '@lucide/vue';
import { resolveCategoryImageUrl } from '../../utils/productArtwork';
const props=defineProps<{id:string;name:string;icon?:string;caption?:string;selected?:boolean}>();
const emit=defineEmits<{select:[id:string]}>();
const categoryImage=computed(()=>resolveCategoryImageUrl(props.icon));
const categoryImageFailed=ref(false);
watch(categoryImage,()=>{categoryImageFailed.value=false;});
</script>
<template>
<button type="button" class="cat-card shared-category-tile" :data-category="id" :aria-pressed="selected" @click="emit('select',id)">
<span class="cat-art" :class="{ 'cat-art--image': !!(categoryImage && !categoryImageFailed) }"><img v-if="categoryImage && !categoryImageFailed" :src="categoryImage" alt="" width="960" height="720" loading="eager" decoding="sync" @error="categoryImageFailed=true"/><Tag v-else-if="id==='sale'" aria-hidden="true"/><Cookie v-else-if="id==='candy'" aria-hidden="true"/><Package v-else aria-hidden="true"/></span>
<span class="category-tile-copy"><span class="cat-label">{{name}}</span><span v-if="caption" class="category-offer-caption">{{caption}}</span></span><ArrowRight v-if="caption" class="category-tile-arrow" :size="18" aria-hidden="true"/>
</button>
</template>
<style scoped>
.shared-category-tile{position:relative;min-width:0;overflow:hidden}
.shared-category-tile .cat-art.cat-art--image{padding:0;background:transparent;overflow:hidden;border-radius:0;width:100%}
.shared-category-tile .cat-art :deep(img){display:block;width:100%;height:100%;object-fit:cover;object-position:center;mix-blend-mode:normal;transition:transform 280ms cubic-bezier(.22,1,.36,1)}
@media (hover: hover){.shared-category-tile:hover .cat-art :deep(img){transform:scale(1.045)}}
@media (prefers-reduced-motion: reduce){.shared-category-tile .cat-art :deep(img),.shared-category-tile:hover .cat-art :deep(img){transition:none;transform:none}}
.shared-category-tile .category-tile-copy{display:flex;flex-direction:column;gap:4px;min-width:0;max-width:100%;width:100%;box-sizing:border-box;position:relative;flex-shrink:0}
.shared-category-tile .cat-label{white-space:normal;overflow-wrap:anywhere;line-height:1.35}
.shared-category-tile .category-tile-arrow{color:var(--commerce-action);flex-shrink:0;align-self:flex-end}

.category-offer-caption{font-size:var(--text-xs);color:var(--commerce-action);line-height:1.3;text-align:center}
.shared-category-tile[aria-pressed="true"]{outline:2px solid var(--commerce-action);outline-offset:-2px}
</style>
