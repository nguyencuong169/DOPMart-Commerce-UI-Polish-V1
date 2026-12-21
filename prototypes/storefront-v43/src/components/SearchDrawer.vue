<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { Label } from 'reka-ui'
import ChoiceGroup from './common/ChoiceGroup.vue'
import AppIcon from './AppIcon.vue'
import IconButton from './common/IconButton.vue'
import SellerSourceFilter from './SellerSourceFilter.vue'
import type { SellerSource } from '../domain/seller'
import SearchResults from './SearchResults.vue'
import { categories, categoryOptions, catalog, findCatalog, browseProductIds, catalogState, liveCategories } from '../domain/catalog'

const props = defineProps<{ store: number | null; search: { category: number; query: string; source:SellerSource }; team: string; recent:string[]; basket: Record<string,number> }>()
const emit = defineEmits<{ change: []; clearRecent:[] }>()
const types = computed(() => new Set(browseProductIds(props.store).filter(id => props.store === null || catalog[id].shop === props.store).map(id => catalog[id].cat)))
const filters = computed(() => [...(catalogState==='demo'||props.store!==null?categoryOptions:[categoryOptions[0],...liveCategories]), { label: 'Combo', value: categories.length, icon: 'bundle' }]
  .filter(({ value }) => value === 0 || types.value.has(value) || value === categories.length && props.store === null))
const matches = computed(() => findCatalog(props.search.query, props.search.category, props.store, props.search.source))
const count = computed(() => [matches.value.products.length && matches.value.products.length+' món',
  matches.value.sets.length && matches.value.sets.length+' combo'].filter(Boolean).join(' · ') || '0 kết quả')
function clearQuery() {
 props.search.query = ''
 emit('change')
 queryInput.value?.focus()
}
const queryInput = useTemplateRef<HTMLInputElement>('query-input')
function category(value: number) {
 props.search.category = value
 emit('change')
}
</script>

<template>
  <div class="search-tools">
    <div class="search-box">
      <Label class="search-glyph" for="query"><AppIcon name="search" /><span class="sr">Tìm món</span></Label>
      <input id="query" ref="query-input" v-model="search.query" type="search" maxlength="80" autocomplete="off"
        :placeholder="store === null ? 'Tên món hoặc combo' : 'Tìm trong gian hàng'" @input="$emit('change')" />
      <IconButton v-if="search.query" class="search-clear" icon="close" label="Xóa từ khóa" @click="clearQuery" />
    </div>
    <ChoiceGroup v-if="types.size > 1" class="tabs search-filters" label="Lọc món" :value="search.category"
      show-labels :options="filters" controls="results" @change="category" />
    <SellerSourceFilter v-if="store===null && catalogState==='ready'" :value="search.source" controls="results" @change="search.source=$event; $emit('change')" />
  </div>
  <div v-if="!search.query && recent.length && store===null" class="recent-queries">
    <AppIcon name="clock"/><button v-for="q in recent" :key="q" type="button" @click="search.query=q; $emit('change')">{{q}}</button>
    <button aria-label="Xóa tìm kiếm gần đây" type="button" @click="$emit('clearRecent')"><AppIcon name="close"/></button>
  </div>
  <p v-if="team" class="help">Đang chọn cho {{ team }}</p>
  <p id="count" role="status">{{ count }}</p>
  <div id="results"><SearchResults :basket="basket" :products="matches.products" :sets="matches.sets" :store="store" /></div>
</template>
