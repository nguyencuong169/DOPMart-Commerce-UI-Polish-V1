<script setup lang="ts">
import { computed } from 'vue';
import { Tag, Cookie, Package, ArrowRight } from '@lucide/vue';
import { products } from '../../stores/catalog';
import { makeProductThumbnailUrl, getProductThumbnail, NO_PRODUCT_ARTWORK } from '../../utils/productArtwork';
const props=defineProps<{id:string;name:string;caption?:string;selected?:boolean}>();
const emit=defineEmits<{select:[id:string]}>();
const art:Record<string,string>={drinks:'cola',snacks:'classic44',noodles:'haohao',dry:'peanuts',candy:'danisa-200',combo:'combo'};
const image=computed(()=>{if(props.id==='all')return makeProductThumbnailUrl('combo_office');if(props.id==='sale')return null;if(art[props.id])return makeProductThumbnailUrl(art[props.id]);const url=getProductThumbnail(products.find(p=>p.category===props.id));return url===NO_PRODUCT_ARTWORK?null:url;});
</script>
<template>
<button type="button" class="cat-card shared-category-tile" :data-category="id" :aria-pressed="selected" @click="emit('select',id)">
<span class="cat-art"><img v-if="image" :src="image" alt="" width="84" height="72" loading="lazy" decoding="async"/><Tag v-else-if="id==='sale'" aria-hidden="true"/><Cookie v-else-if="id==='candy'" aria-hidden="true"/><Package v-else aria-hidden="true"/></span>
<span class="category-tile-copy"><span class="cat-label">{{name}}</span><span v-if="caption" class="category-offer-caption">{{caption}}<ArrowRight class="category-tile-arrow" :size="15" aria-hidden="true"/></span></span>
</button>
</template>
<style scoped>
.shared-category-tile{position:relative;min-width:0}
.shared-category-tile .category-tile-copy{display:flex;flex-direction:column;gap:4px;min-width:0;max-width:100%;position:relative;flex-shrink:0}
.shared-category-tile .cat-label{white-space:normal;overflow-wrap:anywhere;line-height:1.35}
.shared-category-tile .category-tile-arrow{color:var(--commerce-action);flex-shrink:0;align-self:center}

.shared-category-tile:is(:hover,:active,:focus-visible,[aria-pressed="true"]) .category-tile-arrow { transform: rotate(60deg); }
@media (prefers-reduced-motion:no-preference) { .category-tile-arrow { transition: transform 180ms var(--ease-out); } }
.category-offer-caption{display:inline-flex;align-items:center;justify-content:center;gap:5px;font-size:12px;color:var(--commerce-action);line-height:1.3;text-align:center}
.shared-category-tile[aria-pressed="true"]{outline:2px solid var(--commerce-action);outline-offset:-2px}
</style>
