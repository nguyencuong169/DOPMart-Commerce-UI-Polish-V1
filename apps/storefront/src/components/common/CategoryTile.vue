<script setup lang="ts">
import { computed } from 'vue';
import { Tag, Cookie, Package } from '@lucide/vue';
import { products } from '../../stores/catalog';
import { makeProductThumbnailUrl, getProductThumbnail, NO_PRODUCT_ARTWORK } from '../../utils/productArtwork';
const props=defineProps<{id:string;name:string;caption?:string;selected?:boolean}>();
const emit=defineEmits<{select:[id:string]}>();
const art:Record<string,string>={drinks:'cola',snacks:'classic44',noodles:'haohao',dry:'peanuts',candy:'danisa-200',combo:'combo'};
const image=computed(()=>{if(props.id==='sale')return null;if(art[props.id])return makeProductThumbnailUrl(art[props.id]);const url=getProductThumbnail(products.find(p=>p.category===props.id));return url===NO_PRODUCT_ARTWORK?null:url;});
</script>
<template>
<button type="button" class="cat-card shared-category-tile" :data-category="id" :aria-pressed="selected" @click="emit('select',id)">
<span class="cat-art"><img v-if="image" :src="image" alt="" width="84" height="72" loading="lazy" decoding="async"/><Tag v-else-if="id==='sale'" aria-hidden="true"/><Cookie v-else-if="id==='candy'" aria-hidden="true"/><Package v-else aria-hidden="true"/></span>
<span class="cat-label">{{name}}</span><span v-if="caption" class="category-offer-caption">{{caption}}</span>
</button>
</template>
<style scoped>
.category-offer-caption{font-size:12px;color:var(--commerce-action);line-height:1.3;text-align:center}
.shared-category-tile[aria-pressed="true"]{outline:2px solid var(--commerce-action);outline-offset:-2px}
</style>
