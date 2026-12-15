<script setup lang="ts">
import { computed } from 'vue'
import { Label } from 'reka-ui'
import ChoiceGroup from './common/ChoiceGroup.vue'
import AppIcon from './AppIcon.vue'
import SearchResults from './SearchResults.vue'
import { categories, categoryOptions, catalog, findCatalog, browseProductIds, catalogState, liveCategories } from '../domain/catalog'

const props = defineProps<{ store: number | null; search: { category: number; query: string }; team: string; recent:string[]; basket: Record<string,number> }>()
const emit = defineEmits<{ change: []; clearRecent:[] }>()
const types = computed(() => new Set(browseProductIds(props.store).filter(id => props.store === null || catalog[id].shop === props.store).map(id => catalog[id].cat)))
const filters = computed(() => [...(catalogState==='demo'||props.store!==null?categoryOptions:[categoryOptions[0],...liveCategories]), { label: 'Combo', value: categories.length, icon: 'bundle' }]
  .filter(({ value }) => value === 0 || types.value.has(value) || value === categories.length && props.store === null))
const matches = computed(() => findCatalog(props.search.query, props.search.category, props.store))
const count = computed(() => [matches.value.products.length && matches.value.products.length+' món',
  matches.value.sets.length && matches.value.sets.length+' combo'].filter(Boolean).join(' · ') || '0 kết quả')
function category(value: number) {
 props.search.category = value
 emit('change')
}
</script>

<template>
  <Label class="search-box" for="query"><AppIcon name="search" />
    <input id="query" v-model="search.query" type="search" maxlength="80" autocomplete="off" aria-label="Tìm món"
      :placeholder="store === null ? 'Tên món hoặc combo' : 'Tìm trong gian hàng'" @input="$emit('change')" />
  </Label>
  <ChoiceGroup v-if="types.size > 1" class="tabs search-filters" label="Lọc món" :value="search.category"
    show-labels :options="filters" controls="results" @change="category" />
  <div v-if="!search.query && recent.length && store===null" class="recent-queries">
    <AppIcon name="clock"/><button v-for="q in recent" :key="q" type="button" @click="search.query=q; $emit('change')">{{q}}</button>
    <button aria-label="Xóa tìm kiếm gần đây" type="button" @click="$emit('clearRecent')"><AppIcon name="close"/></button>
  </div>
  <p v-if="team" class="help">Đang chọn cho {{ team }}</p>
  <p id="count" role="status">{{ count }}</p>
  <div id="results"><SearchResults :basket="basket" :products="matches.products" :sets="matches.sets" :store="store" /></div>
</template>
