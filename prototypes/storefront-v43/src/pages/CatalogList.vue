<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import ProductCard from '../components/ProductCard.vue'
import type { Chrome } from '../App.vue'
import type { ItemId } from '../domain/catalog'
import type { LiveCatalogState } from '../services/liveCatalog'
import { catalogListCategories, liveCatalogList, quickFilters } from '../domain/catalogList'
import { catalogPriceOptions, DEFAULT_FILTERS, PAGE_SIZE, pageWindow, type CatalogFilters } from '../domain/catalogNavigation'
import { money } from '../domain/format'

const props=defineProps<{
 filters:CatalogFilters; state:LiveCatalogState; chrome:Chrome; favorites:readonly string[];
 add:(id:ItemId,count:number)=>void; favorite:(id:ItemId)=>void;
 catalogQuantity:(id:ItemId)=>number; canAdd:(id:ItemId)=>boolean; remove:(id:ItemId)=>void;
 navigate:(patch:Partial<CatalogFilters>,keepPage?:boolean)=>void
}>()
const categories=computed(catalogListCategories)
const result=computed(()=>liveCatalogList(props.filters))
const title=computed(()=>props.filters.query?'Kết quả cho “'+props.filters.query+'”'
 :categories.value.find(c=>c.id===props.filters.category)?.name??'Khám phá sản phẩm')
const queryInput=ref(props.filters.query)
watch(()=>props.filters.query,q=>{queryInput.value=q})
const panelsOpen=ref(false)
const filterButton=ref<HTMLButtonElement>()
const heading=ref<HTMLElement>()
const sortOptions=computed(()=>[
 ['popular',props.filters.query?'Phù hợp nhất':'Nổi bật'],['new','Hàng mới về'],
 ['price-asc','Giá thấp đến cao'],['price-desc','Giá cao đến thấp'],['discount-desc','Ưu đãi cao nhất'],
])
const stock=computed(()=>props.filters.inStock?'in':props.filters.outOfStock?'out':'all')
const filterCount=computed(()=>Number(props.filters.sort!=='popular')+Number(props.filters.quick!=='all')+
 Number(!!props.filters.brand)+Number(!!props.filters.maxPrice)+Number(stock.value!=='all'))
const anyFilter=computed(()=>filterCount.value>0||props.filters.category!=='all'||!!props.filters.query)
const shown=computed(()=>pageWindow(result.value.page,result.value.pages))
const currentPriceOptions=computed(()=>catalogPriceOptions(props.filters.maxPrice))
const stockFilters=(value:string)=>({inStock:value==='in',outOfStock:value==='out'})
const selected=(event:Event)=>(event.target as HTMLSelectElement).value
function setCategory(category:string){props.navigate({category:props.filters.category===category?'all':category})}
function clearAll(){queryInput.value='';props.navigate(DEFAULT_FILTERS)}
async function setPage(page:number){
 if(page===result.value.page||page<1||page>result.value.pages)return
 props.navigate({page},true)
 await nextTick()
 heading.value?.focus({preventScroll:true})
 heading.value?.scrollIntoView({block:'start'})
}
async function closePanels(){
 if(!panelsOpen.value)return
 panelsOpen.value=false
 await nextTick()
 filterButton.value?.focus({preventScroll:true})
}
</script>

<template>
 <div class="v43-catalog">
  <nav class="catalog-crumb" aria-label="Đường dẫn">
   <button type="button" data-act="home">Trang chủ</button><span aria-hidden="true">/</span><span aria-current="page">Sản phẩm</span>
  </nav>
  <div v-if="state==='error'" class="catalog-status v43-catalog-error" role="status">
   <h1>Chưa tải được danh mục</h1><p>Bạn có thể thử tải lại để xem sản phẩm và tồn kho.</p>
   <button type="button" class="catalog-control" data-act="reload-live-catalog">Thử lại</button>
  </div>
  <div v-else class="v43-catalog-layout">
   <aside class="v43-category-pane" aria-label="Danh mục và bộ lọc nhanh">
    <h2>Danh mục sản phẩm</h2>
    <nav aria-label="Danh mục sản phẩm">
     <button v-for="c in [{id:'all',name:'Tất cả sản phẩm',icon:'grid'},...categories]" :key="c.id" type="button"
       class="catalog-category" :aria-pressed="filters.category===c.id" @click="setCategory(c.id)">
      <AppIcon :name="c.icon ?? 'grid'" /><span>{{ c.name }}</span><small>{{ result.counts[c.id] ?? 0 }}</small>
     </button>
    </nav>
    <h2>Bộ lọc nhanh</h2>
    <button v-for="[id,label] in quickFilters" :key="id" type="button" class="catalog-category"
      :aria-pressed="filters.quick===id" @click="navigate({quick:id})">{{ label }}</button>
   </aside>
   <section class="v43-catalog-main" aria-label="Kết quả danh mục">
    <div ref="heading" tabindex="-1" class="catalog-result-head">
     <div><h1>{{ title }}</h1><p role="status">{{ result.total }} sản phẩm</p></div>
     <button type="button" class="catalog-control" data-act="cart">
      <AppIcon name="cart" /> Giỏ hàng<span v-if="chrome.count" aria-label="món trong giỏ"> · {{ chrome.count }}</span>
     </button>
    </div>
    <button type="button" class="active-member v43-member" data-act="group" hidden></button>
    <nav class="v43-category-pills" aria-label="Danh mục sản phẩm">
     <button v-for="c in [{id:'all',name:'Tất cả',icon:'grid'},...categories]" :key="c.id" type="button"
      class="catalog-control" :aria-pressed="filters.category===c.id" @click="setCategory(c.id)">
      <AppIcon :name="c.icon ?? 'grid'" />{{ c.name }}
     </button>
    </nav>
    <form class="v43-catalog-search" role="search" @submit.prevent="navigate({query:queryInput.trim().slice(0,120)})">
     <label class="sr" for="v43-catalog-query">Tìm trong danh mục</label>
     <input id="v43-catalog-query" v-model="queryInput" type="search" placeholder="Tìm sản phẩm, thương hiệu…" maxlength="120" />
     <button class="catalog-control" type="submit"><AppIcon name="search" /> Tìm</button>
     <button v-if="filters.query" class="catalog-control" type="button" aria-label="Xóa từ khóa tìm kiếm"
      @click="queryInput='';navigate({query:''})"><AppIcon name="close" /></button>
    </form>
    <button type="button" ref="filterButton" class="catalog-control v43-filter-toggle" :aria-expanded="panelsOpen"
      aria-controls="v43-catalog-filters" @click="panelsOpen ? closePanels() : panelsOpen = true">
      Bộ lọc và sắp xếp<span v-if="filterCount"> · {{ filterCount }}</span>
    </button>
    <div id="v43-catalog-filters" class="v43-catalog-filters" :class="{ 'is-open':panelsOpen }" @keydown.esc.stop="closePanels">
     <label>Sắp xếp
      <select :value="filters.sort" @change="navigate({sort:selected($event)})">
       <option v-for="[value,label] in sortOptions" :key="value" :value="value">{{ label }}</option>
      </select>
     </label>
     <label>Trạng thái
      <select :value="filters.quick" @change="navigate({quick:selected($event)})">
       <option v-for="[value,label] in quickFilters" :key="value" :value="value">{{ label }}</option>
      </select>
     </label>
     <label>Thương hiệu
      <select :value="filters.brand" @change="navigate({brand:selected($event)})">
       <option value="">Tất cả</option><option v-for="brand in result.brands" :key="brand">{{ brand }}</option>
      </select>
     </label>
     <label>Mức giá
      <select :value="filters.maxPrice" @change="navigate({maxPrice:Number(selected($event))})">
       <option :value="0">Mọi mức giá</option>
       <option v-for="price in currentPriceOptions" :key="price" :value="price">Đến {{ money(price) }}</option>
      </select>
     </label>
     <label>Tồn kho
      <select :value="stock" @change="navigate(stockFilters(selected($event)))">
       <option value="all">Tất cả</option><option value="in">Còn hàng</option><option value="out">Hết hàng</option>
      </select>
     </label>
    </div>
    <div v-if="anyFilter || result.approximate" class="v43-catalog-notes">
     <p v-if="result.approximate">Có kết quả gần đúng theo từ khóa của bạn.</p>
     <button v-if="anyFilter" class="catalog-control" type="button" @click="clearAll">Xóa bộ lọc</button>
    </div>
    <div v-if="result.total" class="shelf-grid v43-catalog-grid" id="shop-grid" aria-label="Danh sách sản phẩm">
     <ProductCard v-for="item in result.pageItems" :key="item" :item="item" :shelf="true" :add="add"
      :favorite-action="favorite" :favorite="favorites.includes(String(item))"
      :catalog-quantity="catalogQuantity(item)" :catalog-add-enabled="canAdd(item)" :catalog-locked="chrome.locked"
      :catalog-remove="remove" />
    </div>
    <div v-else class="catalog-status v43-catalog-empty" role="status">
     <h2>Không tìm thấy sản phẩm</h2>
     <p>{{ anyFilter?'Thử từ khóa khác hoặc bỏ bộ lọc.':'Danh mục hiện chưa có sản phẩm.' }}</p>
    </div>
    <nav v-if="result.pages>1" class="v43-catalog-pages" aria-label="Phân trang sản phẩm">
     <p>{{ (result.page-1)*PAGE_SIZE+1 }}–{{ Math.min(result.page*PAGE_SIZE,result.total) }} / {{ result.total }}</p>
     <div>
      <button type="button" class="catalog-control" aria-label="Trang trước" :disabled="result.page<=1" @click="setPage(result.page-1)">‹</button>
      <template v-for="num in shown" :key="num">
       <button v-if="typeof num==='number'" class="catalog-control" type="button" :aria-label="'Trang '+num"
         :aria-current="num===result.page?'page':undefined" @click="setPage(num)">{{ num }}</button>
       <span v-else aria-hidden="true">…</span>
      </template>
      <button type="button" class="catalog-control" aria-label="Trang sau" :disabled="result.page>=result.pages" @click="setPage(result.page+1)">›</button>
     </div>
    </nav>
   </section>
  </div>
 </div>
</template>
