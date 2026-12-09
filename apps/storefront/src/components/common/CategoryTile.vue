<script setup lang="ts">
import { computed } from 'vue';
import { Tag, Cookie, Package, ArrowRight } from '@lucide/vue';
import { products } from '../../stores/catalog';
import CatalogProductArtwork from './CatalogProductArtwork.vue';
const props=defineProps<{id:string;name:string;icon?:string|null;caption?:string;selected?:boolean}>();
const emit=defineEmits<{select:[id:string]}>();
const featuredProduct=computed(()=>products.find(p=>p.category===props.id)??null);
const categoryImage=computed(()=>{
  if(!props.icon)return '';
  const base=import.meta.env.VITE_API_BASE_URL||'http://localhost:3000/api';
  const origin=new URL(base,window.location.origin).origin;
  return new URL(props.icon.startsWith('/')?props.icon:'/'+props.icon,origin).toString();
});
</script>
<template>
<button type="button" class="cat-card shared-category-tile" :data-category="id" :aria-pressed="selected" @click="emit('select',id)">
<span class="cat-art">
<img v-if="categoryImage" :src="categoryImage" :alt="name" loading="lazy" decoding="async" @error="($event.target as HTMLImageElement).hidden=true"/>
<CatalogProductArtwork v-else-if="featuredProduct" :product="featuredProduct"/>
<Tag v-else-if="id==='sale'" aria-hidden="true"/><Cookie v-else-if="id==='candy'" aria-hidden="true"/><Package v-else aria-hidden="true"/>
</span>
<span class="category-tile-copy"><span class="cat-label">{{name}}</span><span v-if="caption" class="category-offer-caption">{{caption}}</span></span><ArrowRight v-if="caption" class="category-tile-arrow" :size="18" aria-hidden="true"/>
</button>
</template>
<style scoped>
.shared-category-tile{position:relative;min-width:0}
.shared-category-tile .cat-art :deep(img), .shared-category-tile .cat-art :deep(.commerce223-combo-art){width:100%;height:100%;object-fit:contain;}
.shared-category-tile .category-tile-copy{display:flex;flex-direction:column;gap:4px;min-width:0;max-width:100%;position:relative;flex-shrink:0}
.shared-category-tile .cat-label{white-space:normal;overflow-wrap:anywhere;line-height:1.35}
.shared-category-tile .category-tile-arrow{color:var(--commerce-action);flex-shrink:0;align-self:flex-end}
.category-offer-caption{font-size:var(--text-xs);color:var(--commerce-action);line-height:1.3;text-align:center}
.shared-category-tile[aria-pressed="true"]{outline:2px solid var(--commerce-action);outline-offset:-2px}
</style>
