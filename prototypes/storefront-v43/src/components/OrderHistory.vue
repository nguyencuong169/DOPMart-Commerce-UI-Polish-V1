<script setup lang="ts">
import { computed,ref,watch } from 'vue'
import AppIcon from './AppIcon.vue'
import BaseButton from './common/BaseButton.vue'
import { matchesOrderStatus, normalizeOrderStatus, orderStatuses } from '../../../../apps/storefront/src/utils/customerOrders'
import { ORDER_HISTORY_SIZE, type OrderHistoryFilters as Filters } from '../domain/orderHistory'
import { money } from '../domain/format'
import EmptyState from './common/EmptyState.vue'

type Order={id:string;status:string;createdAt:string;total:number;groupOrder?:{name:string}|null;
 items?:{productNameAtSale?:string;quantity?:number;unitName?:string;sourceComboId?:string}[];combos?:{name:string;quantity?:number}[]}
const props=defineProps<{orders:Order[];initialFilter?:string;previous?:Filters;total:number;allCount:number;activeCount:number;loading:boolean;failed:boolean;resolvedPage:number}>()
const emit=defineEmits<{open:[Order];rebuy:[Order];copy:[string];filter:[Filters];retry:[]}>()
const filter=ref(props.previous?.filter??props.initialFilter??'all'), search=ref(props.previous?.search??''), sort=ref(props.previous?.sort??'new'), page=ref(props.previous?.page??1)
const options=[['all','Tất cả'],['active','Đang xử lý'], ...orderStatuses]
const pages=computed(()=>Math.max(1,Math.ceil(props.total/ORDER_HISTORY_SIZE)))
const rows=computed(()=>props.loading||props.failed?[]:props.orders)
const date=new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'short'})
watch([filter,search,sort],()=>{page.value=1})
watch(()=>[props.resolvedPage,props.loading,props.failed] as const,([n,loading,failed])=>{if(!loading&&!failed)page.value=n})
watch([filter,search,sort,page],()=>emit('filter',{filter:filter.value,search:search.value,sort:sort.value,page:page.value}))
const preview=(order:Order)=>[
 ...(order.combos??[]).map(row=>({name:row.name,quantity:row.quantity,unit:''})),
 ...(order.items??[]).filter(row=>!row.sourceComboId||!order.combos?.length)
   .map(row=>({name:row.productNameAtSale||'Sản phẩm đã đặt',quantity:row.quantity,unit:row.unitName})),
]
function clear(){filter.value='all';search.value='';sort.value='new'}
</script>

<template>
 <section class="stack v43-order-history" aria-label="Lịch sử đơn cá nhân">
  <div v-if="allCount || filter!=='all' || search || loading || failed" class="v43-order-filters">
   <label><span class="sr">Tìm đơn hàng</span><input v-model="search" type="search" maxlength="256" placeholder="Tìm mã đơn hoặc món" /></label>
   <label><span class="sr">Trạng thái</span><select v-model="filter"><option v-for="[key,text] in options" :key="key" :value="key">{{ text }}{{ key==='active'?' ('+activeCount+')':'' }}</option></select></label>
   <label><span class="sr">Sắp xếp</span><select v-model="sort"><option value="new">Mới nhất</option><option value="old">Cũ nhất</option></select></label>
  </div>
  <EmptyState v-if="!loading && !failed && !allCount" icon="orders" title="Chưa có đơn nào" description="Đơn của bạn sẽ xuất hiện ở đây sau khi xác nhận." />
  <p v-else-if="loading" role="status">Đang tải đơn hàng…</p>
  <EmptyState v-else-if="failed" icon="orders" title="Chưa tải được đơn hàng" description="Vui lòng thử lại."><button type="button" class="btn light" @click="$emit('retry')">Thử lại</button></EmptyState>
  <EmptyState v-else-if="!rows.length" icon="search" title="Không tìm thấy đơn" description="Thử đổi từ khóa hoặc bộ lọc.">
   <button type="button" class="btn light" @click="clear">Xóa bộ lọc</button>
  </EmptyState>
  <article v-for="order in rows" :key="order.id" :data-order-id="order.id" class="content-card customer-order-card">
   <div class="customer-order-meta">
    <div>
     <span class="customer-order-state" :data-status-key="normalizeOrderStatus(order.status).key">{{ normalizeOrderStatus(order.status).label }}</span>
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
    <BaseButton v-if="preview(order).length"
      :variant="normalizeOrderStatus(order.status).key==='delivered'?'main':'light'"
      @click="$emit('rebuy',order)">Mua lại</BaseButton>
    <BaseButton :variant="preview(order).length && normalizeOrderStatus(order.status).key==='delivered'?'light':'main'"
      @click="$emit('open',order)">{{ matchesOrderStatus(order.status,'active') ? 'Theo dõi đơn' : 'Chi tiết' }}</BaseButton>
   </div>
  </article>
  <nav v-if="!loading && !failed && pages>1" class="v43-order-pages" aria-label="Phân trang đơn hàng">
   <button type="button" class="btn light" :disabled="page===1" @click="page--">Trước</button>
   <span role="status">{{ page }} / {{ pages }}</span>
   <button type="button" class="btn light" :disabled="page===pages" @click="page++">Sau</button>
  </nav>
 </section>
</template>

<style scoped>
.v43-order-history{gap:12px}
.v43-order-filters{display:grid;grid-template-columns:minmax(0,1fr) 1fr;gap:8px;padding:6px;border-radius:16px;border:1px solid rgba(203,230,255,.2);background:rgba(7,26,66,.42)}
.v43-order-filters label:first-child{grid-column:1/-1}
.v43-order-filters :is(input,select){min-block-size:var(--hit);inline-size:100%;border:1px solid transparent;border-radius:11px;padding-inline:12px;background:rgba(255,255,255,.07);color:var(--on-brand);font-size:.875rem;transition:border-color .18s ease,background-color .18s ease}
.v43-order-filters :is(input,select):focus{border-color:rgba(255,255,255,.7);background:rgba(255,255,255,.11)}
.v43-order-filters select option{color:#0f2a5e;background:#fff}
.customer-order-card{transition:border-color .18s ease,background-color .18s ease}
@media(hover:hover) and (pointer:fine){.customer-order-card:hover{border-color:rgba(203,230,255,.36)}}
.customer-order-meta{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:start}
.customer-order-meta small{display:block;color:var(--secondary,var(--muted));margin-block-start:7px;font-size:.82rem;font-variant-numeric:tabular-nums}
.customer-order-meta>b{font-size:1.08rem;font-weight:800;letter-spacing:-.02em;font-variant-numeric:tabular-nums;white-space:nowrap}
.customer-order-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-block-start:2px;padding-block-start:10px;border-block-start:1px solid rgba(203,230,255,.14)}
.customer-order-code{margin-inline-end:auto}
.customer-order-code button{display:flex;align-items:center;gap:6px;min-height:var(--hit);padding-inline:11px;border:1px solid rgba(203,230,255,.22);border-radius:99px;background:rgba(7,26,66,.4);color:var(--secondary,var(--muted));font:600 .78rem/1 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:.04em}
.customer-order-code button:hover{background:rgba(255,255,255,.1);color:white}
.customer-order-code .ico{width:15px;height:15px}
.customer-order-actions .btn{min-block-size:var(--hit);font-size:.85rem;padding:7px clamp(12px,2vw,18px);border-radius:99px}
.v43-order-preview{list-style:none;padding:0;margin:0;font-size:.89rem;color:#e3efff;display:flex;flex-wrap:wrap;gap:6px}
.v43-order-preview li{padding:3px 10px;border-radius:99px;background:rgba(255,255,255,.07);border:1px solid rgba(203,230,255,.14)}
@media(min-width:900px){.v43-order-filters{grid-template-columns:2fr 1fr 1fr}.v43-order-filters label:first-child{grid-column:auto}}
.v43-order-pages{display:flex;align-items:center;justify-content:space-between;gap:8px}
.v43-order-pages .btn{border-radius:99px;min-block-size:var(--hit)}
.v43-order-pages span{font-variant-numeric:tabular-nums;color:var(--secondary,var(--muted))}
</style>
