<script setup lang="ts">
import { computed } from 'vue'
import IconButton from './common/IconButton.vue'
import BaseButton from './common/BaseButton.vue'
import EmptyState from './common/EmptyState.vue'
import ItemPhoto from './ItemPhoto.vue'
import { itemFor, type ItemId } from '../domain/catalog'
import { DOP_MART } from '../domain/seller'
import { money, reduction } from '../domain/format'
import { cartWord, groupPaused } from '../domain/addTarget'

const props = defineProps<{ basket:Record<string,number>; products: number[]; sets: string[]; store: number | null }>()
const sections = computed(() => [
 { title: 'Món lẻ', items: props.products },
 { title: 'Combo', items: props.sets },
].filter(section => section.items.length)
 .map(section => ({ title: section.title, rows: (section.items as ItemId[]).map(id => ({ id, product: itemFor(id) })) })))
</script>

<template>
  <template v-for="section in sections" :key="section.title">
    <h3 v-if="sections.length > 1" class="result-title">{{ section.title }}</h3>
    <div v-for="{ id, product } in section.rows" :key="id" class="row">
      <button class="search-item" :data-act="product.parts ? 'combo-detail' : 'detail'" :data-id="id">
        <ItemPhoto :item="id" />
        <span class="line-text">
          <b>{{ product.name }}</b>
          <small v-if="product.sourceId" class="search-seller-name">{{ product.partnerStore?.name ?? DOP_MART }}</small>
          <small>{{ product.parts ? product.parts.length + ' món' : product.unit }} · <span class="result-price">{{ money(product.price) }}</span><template v-if="product.originalPrice && reduction(product)"> <del>{{ money(product.originalPrice) }}</del></template></small>
        </span>
      </button>
      <IconButton class="btnadd" action="quick-add" icon="add-cart" :data-id="id" :disabled="groupPaused" :label="'Thêm ' + product.name + ' ' + cartWord()">
       <small v-if="basket[id]" class="result-qty">{{basket[id]}}</small>
      </IconButton>
    </div>
  </template>
  <EmptyState v-if="!sections.length" icon="search" title="Chưa tìm thấy món phù hợp" description="Thử tên khác hoặc bỏ bộ lọc hiện tại.">
    <BaseButton action="clear">Xóa bộ lọc</BaseButton>
    <BaseButton v-if="store !== null" action="find" variant="light">Tìm toàn DOP Mart</BaseButton>
  </EmptyState>
</template>
