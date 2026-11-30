<script setup lang="ts">
import { computed, ref, onBeforeUnmount } from 'vue';
import type { Product } from '../types';
import { commerce } from '../stores/commerce';
import { makeProductSvgDataUrl } from '../utils/productArtwork';
const props = defineProps<{product: Product}>();
const emit = defineEmits<{open:[id:string]; wish:[id:string]; add:[id:string,qty:number]}>();
const favorite = computed(() => commerce.wishlist.includes(props.product.id));
const badgePill = computed(() => props.product.badge && /sale|^-/i.test(props.product.badge) ? 'pill-sale' : 'pill-new');
const added = ref(false); let timer: ReturnType<typeof setTimeout> | undefined;
import PriceDisplay from './common/PriceDisplay.vue';
function add(){ emit('add',props.product.id,1); added.value=true; clearTimeout(timer); timer=setTimeout(()=>added.value=false,650); }
onBeforeUnmount(()=>clearTimeout(timer));
</script>
<template>
<article class="product-card" tabindex="0" @click="emit('open',product.id)" @keydown.enter.self="emit('open',product.id)">
<div class="product-top"><span v-if="product.badge || product.isNew" :class="badgePill">{{product.badge || 'Mới'}}</span><button type="button" class="wish-btn" :class="{active:favorite}" :aria-pressed="favorite" aria-label="Yêu thích" @click.stop="emit('wish',product.id)"><svg width="17" height="17" viewBox="0 0 24 24" :fill="favorite?'currentColor':'none'" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg></button></div>
<div class="product-media"><img class="product-img" :alt="product.name" :src="makeProductSvgDataUrl(product.artType)" loading="lazy" /></div>
<div class="product-title" :title="product.name">{{product.name}}</div>
<div class="product-bottom"><PriceDisplay :price="product.price" :old-price="product.oldPrice"/><button type="button" class="cart-add-btn" :class="{added}" aria-label="Thêm vào giỏ" @click.stop="add"><svg viewBox="0 0 24 24"><polyline v-if="added" points="20 6 9 17 4 12"/><template v-else><circle cx="9" cy="21" r="1.1"/><circle cx="20" cy="21" r="1.1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></template></svg></button></div>
</article>
</template>
