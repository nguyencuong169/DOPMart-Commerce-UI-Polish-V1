<script setup lang="ts">
import { computed,ref } from 'vue'
import { plain,type ItemId } from '../domain/catalog'
import { money } from '../domain/format'
import ItemPhoto from './ItemPhoto.vue'
import AppIcon from './AppIcon.vue'
import EmptyState from './common/EmptyState.vue'
type Wish={id:string;item:ItemId|null;name:string;brand?:string;unit?:string;price:number|null;available:boolean}
const props=defineProps<{items:Wish[];basket:string;add:(ids:string[])=>Promise<string[]>;remove:(id:string)=>Promise<void>}>()
const q=ref(''),order=ref('recent'),stock=ref('all'),selection=ref<string[]>([]),busy=ref(false),feedback=ref('')
const rows=computed(()=>{
 const words=plain(q.value.trim()).split(/\s+/).filter(Boolean)
 const result=props.items.filter(row=>(stock.value==='all'||row.available)&&words.every(word=>plain(row.name+' '+(row.brand??'')).includes(word)))
 if(order.value==='price-low')result.sort((a,b)=>(a.price??Infinity)-(b.price??Infinity))
 if(order.value==='price-high')result.sort((a,b)=>(b.price??-1)-(a.price??-1))
 return result
})
const availableSelected=computed(()=>selection.value.filter(id=>props.items.some(row=>row.id===id&&row.available)))
async function add(ids:string[]){
 if(busy.value||!ids.length)return
 busy.value=true;feedback.value=''
 try{
  const done=await props.add(ids)
  selection.value=selection.value.filter(id=>!done.includes(id))
  feedback.value=done.length===ids.length?`Đã thêm ${done.length} món vào ${props.basket}.`
    :`Đã thêm ${done.length}/${ids.length} món. Kiểm tra tồn kho hoặc giỏ đang chọn.`
 }catch{feedback.value='Chưa thêm được món. Kiểm tra giỏ trước khi thử lại.'}
 finally{busy.value=false}
}
async function remove(id:string){
 if(busy.value)return
 busy.value=true;feedback.value=''
 try{await props.remove(id);selection.value=selection.value.filter(k=>k!==id);feedback.value='Đã bỏ lưu.'}
 catch{feedback.value='Chưa bỏ lưu được. Hãy thử lại.'}
 finally{busy.value=false}
}
</script>

<template>
 <div class="stack" :aria-busy="busy">
  <EmptyState v-if="!items.length" icon="heart" title="Chưa lưu món nào" description="Lưu món bạn thích ở trang chi tiết." />
  <template v-else>
   <div class="v43-wish-filters">
    <label><span class="sr">Tìm trong yêu thích</span><input v-model="q" type="search" placeholder="Tìm món đã lưu" /></label>
    <label><span class="sr">Tồn kho</span><select v-model="stock"><option value="all">Tất cả</option><option value="stock">Còn hàng</option></select></label>
    <label><span class="sr">Sắp xếp yêu thích</span><select v-model="order"><option value="recent">Mới lưu</option><option value="price-low">Giá tăng dần</option><option value="price-high">Giá giảm dần</option></select></label>
   </div>
   <EmptyState v-if="!rows.length" icon="search" title="Không tìm thấy món" description="Thử đổi từ khóa hoặc bộ lọc." />
   <div v-for="row in rows" :key="row.id" class="row v43-wish-row">
    <label class="v43-wish-choice">
     <input v-model="selection" type="checkbox" :value="row.id" :disabled="busy||!row.available" :aria-label="'Chọn '+row.name" />
     <ItemPhoto v-if="row.item!==null" :item="row.item" />
     <span class="line-text"><b>{{ row.name }}</b><small>{{ row.unit }}{{ row.price===null?'':' · '+money(row.price) }}</small>
      <small v-if="!row.available">Chưa có hàng</small></span>
    </label>
    <div class="v43-wish-actions">
     <button v-if="row.item!==null" type="button" class="icon-btn" :data-act="typeof row.item==='number'?'detail':'combo-detail'" :data-id="row.item" :aria-label="'Xem '+row.name" title="Xem món"><AppIcon name="search" /></button>
     <button type="button" class="icon-btn" :disabled="busy" :aria-label="'Bỏ lưu '+row.name" title="Bỏ lưu" @click="remove(row.id)"><AppIcon name="trash" /></button>
    </div>
   </div>
   <button v-if="availableSelected.length" type="button" class="btn main v43-wish-submit" :disabled="busy" @click="add(availableSelected)">
    {{ busy?'Đang thêm…':`Thêm ${availableSelected.length} món vào ${basket}` }}
   </button>
  </template>
  <p v-if="feedback" role="status">{{ feedback }}</p>
 </div>
</template>

<style scoped>
.v43-wish-filters{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.v43-wish-filters label:first-child{grid-column:1/-1}
.v43-wish-filters :is(input,select){inline-size:100%;min-block-size:var(--hit);border:1px solid var(--divider);border-radius:9px;background:var(--base);color:var(--on-brand);padding-inline:10px;font-size:.875rem}
.v43-wish-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px;padding:4px}
.v43-wish-choice{display:flex;min-inline-size:0;align-items:center;gap:6px;min-block-size:var(--hit)}
.v43-wish-choice .line-text{overflow-wrap:anywhere}
.v43-wish-actions{display:flex;align-items:center}
.v43-wish-actions .icon-btn{inline-size:var(--hit);min-block-size:var(--hit)}
.v43-wish-actions .ico{inline-size:18px}
.v43-wish-submit{inline-size:100%}
</style>
