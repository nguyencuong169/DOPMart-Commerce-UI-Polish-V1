<script setup lang="ts">
import { computed,ref,watch } from 'vue'
import AppIcon from './AppIcon.vue'
import BaseButton from './common/BaseButton.vue'
import { matchesOrderStatus, normalizeOrderStatus, orderStatuses } from '../../../../apps/storefront/src/utils/customerOrders'
import { plain } from '../domain/catalog'
import { money } from '../domain/format'
import EmptyState from './common/EmptyState.vue'

type Order={id:string;status:string;createdAt:string;total:number;groupOrder?:{name:string}|null;
 items?:{productNameAtSale?:string;quantity?:number;unitName?:string;sourceComboId?:string}[];combos?:{name:string;quantity?:number}[]}
type Filters={filter:string;search:string;sort:string;page:number}
const props=defineProps<{orders:Order[];initialFilter?:string;previous?:Filters}>()
const emit=defineEmits<{open:[Order];rebuy:[Order];copy:[string];filter:[Filters]}>()
const filter=ref(props.previous?.filter??props.initialFilter??'all'), search=ref(props.previous?.search??''), sort=ref(props.previous?.sort??'new'), page=ref(props.previous?.page??1)
const options=[['all','Tất cả'],['active','Đang xử lý'], ...orderStatuses]
const filtered=computed(()=>{
 const q=plain(search.value.trim())
 return props.orders.filter(order=>matchesOrderStatus(order.status,filter.value)&&plain(
  [order.id,order.groupOrder?.name,...(order.items??[]).map(x=>x.productNameAtSale),...(order.combos??[]).map(x=>x.name)].join(' '),
 ).includes(q)).sort((a,b)=>sort.value==='new'?b.createdAt.localeCompare(a.createdAt):a.createdAt.localeCompare(b.createdAt))
})
const pages=computed(()=>Math.max(1,Math.ceil(filtered.value.length/5)))
const rows=computed(()=>filtered.value.slice((page.value-1)*5,page.value*5))
const date=new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'short'})
watch([filter,search,sort],()=>{page.value=1})
watch(pages,n=>{page.value=Math.min(n,page.value)})
watch([filter,search,sort,page],()=>emit('filter',{filter:filter.value,search:search.value,sort:sort.value,page:page.value}))
const preview=(order:Order)=>[
 ...(order.combos??[]).map(row=>({name:row.name,quantity:row.quantity,unit:''})),
 ...(order.items??[]).filter(row=>!row.sourceComboId||!order.combos?.length)
   .map(row=>({name:row.productNameAtSale||'Sản phẩm đã đặt',quantity:row.quantity,unit:row.unitName})),
]
const activeCount=computed(()=>props.orders.filter(o=>matchesOrderStatus(o.status,'active')).length)
function clear(){filter.value='all';search.value='';sort.value='new'}
</script>

<template>
 <section class="stack v43-order-history" aria-label="Lịch sử đơn cá nhân">
  <div v-if="orders.length" class="v43-order-filters">
   <label><span class="sr">Tìm đơn hàng</span><input v-model="search" type="search" placeholder="Tìm mã đơn hoặc tên món" /></label>
   <label><span class="sr">Trạng thái</span><select v-model="filter"><option v-for="[key,text] in options" :key="key" :value="key">{{ text }}{{ key==='active'?' ('+activeCount+')':'' }}</option></select></label>
   <label><span class="sr">Sắp xếp</span><select v-model="sort"><option value="new">Mới nhất</option><option value="old">Cũ nhất</option></select></label>
  </div>
  <EmptyState v-if="!orders.length" icon="orders" title="Chưa có đơn nào" description="Đơn của bạn sẽ xuất hiện ở đây sau khi xác nhận." />
  <EmptyState v-else-if="!rows.length" icon="search" title="Không tìm thấy đơn" description="Thử đổi từ khóa hoặc bộ lọc.">
   <button type="button" class="btn light" @click="clear">Xóa bộ lọc</button>
  </EmptyState>
  <article v-for="order in rows" :key="order.id" :data-order-id="order.id" class="content-card customer-order-card">
   <div class="customer-order-meta">
    <div>
     <span class="customer-order-state">{{ normalizeOrderStatus(order.status).label }}</span>
     <small>{{ date.format(new Date(order.createdAt)) }} · {{ order.groupOrder?.name ?? 'Cá nhân' }}</small>
    </div>
    <b>{{ money(order.total) }}</b>
   </div>
   <ul v-if="preview(order).length" class="v43-order-preview">
    <li v-for="(item,index) in preview(order).slice(0,3)" :key="index">
     {{ item.quantity ? item.quantity+' × ' : '' }}{{ item.name }}{{ item.unit?' · '+item.unit:'' }}
    </li>
    <li v-if="preview(order).length>3">+{{ preview(order).length-3 }} món khác</li>
   </ul>
   <div class="customer-order-actions">
    <div class="customer-order-code">
     <button type="button" :aria-label="'Sao chép mã đơn '+order.id" :title="'Sao chép mã '+order.id" @click="$emit('copy',order.id)">
      <AppIcon name="copy" /><span aria-hidden="true">#{{ order.id.slice(-6).toUpperCase() }}</span>
     </button>
    </div>
    <BaseButton v-if="preview(order).length" variant="light" @click="$emit('rebuy',order)">Mua lại</BaseButton>
    <BaseButton variant="main" @click="$emit('open',order)">Chi tiết</BaseButton>
   </div>
  </article>
  <nav v-if="pages>1" class="v43-order-pages" aria-label="Phân trang đơn hàng">
   <button type="button" class="btn light" :disabled="page===1" @click="page--">Trước</button>
   <span role="status">{{ page }} / {{ pages }}</span>
   <button type="button" class="btn light" :disabled="page===pages" @click="page++">Sau</button>
  </nav>
 </section>
</template>

<style scoped>
.v43-order-filters{display:grid;grid-template-columns:minmax(0,1fr) 1fr;gap:8px}
.v43-order-filters label:first-child{grid-column:1/-1}
.v43-order-filters :is(input,select){min-block-size:var(--hit);inline-size:100%;border:1px solid var(--divider);border-radius:9px;padding-inline:10px;background:var(--base);color:var(--on-brand);font-size:.875rem}
.customer-order-meta{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:start}
.customer-order-meta small{display:block;color:var(--muted);margin-block-start:5px;font-size:.825rem}
.customer-order-meta>b{font-variant-numeric:tabular-nums;white-space:nowrap}
.customer-order-state{font-weight:700}
.customer-order-actions{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-block-start:2px}
.customer-order-code{margin-inline-end:auto}
.customer-order-code button{display:flex;align-items:center;gap:6px;min-height:var(--hit);color:var(--muted);font-size:.79rem;padding-inline:5px;border-radius:8px}
.customer-order-code button:hover{background:var(--wash);color:white}
.customer-order-code .ico{width:16px;height:16px}
.customer-order-actions .btn{min-block-size:var(--hit);font-size:.85rem;padding:7px clamp(10px,2vw,18px)}
.v43-order-preview{list-style:none;padding:0;margin:0;font-size:.895rem;color:var(--muted);display:grid;gap:4px}
@media(min-width:900px){.v43-order-filters{grid-template-columns:2fr 1fr 1fr}.v43-order-filters label:first-child{grid-column:auto}}
.v43-order-pages{display:flex;align-items:center;justify-content:space-between;gap:8px}
</style>
