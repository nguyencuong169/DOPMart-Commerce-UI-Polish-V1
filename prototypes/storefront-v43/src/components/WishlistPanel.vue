<script setup lang="ts">
import { computed,ref } from 'vue'
import { plain,wishlistDetailTarget,type ItemId } from '../domain/catalog'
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
     <span class="line-text"><b>{{ row.name }}</b>
      <small class="v43-wish-meta"><span v-if="row.unit" class="v43-wish-unit">{{ row.unit }}</span><span v-if="row.price!==null" class="v43-wish-price">{{ money(row.price) }}</span></small>
      <small v-if="!row.available" class="v43-wish-stock">Chưa có hàng</small></span>
    </label>
    <div class="v43-wish-actions">
     <button v-if="row.item!==null" type="button" class="icon-btn" :data-act="typeof row.item==='number'?'detail':'combo-detail'" :data-id="wishlistDetailTarget(row.item).item" :data-unit="wishlistDetailTarget(row.item).unit" :aria-label="'Xem '+row.name" title="Xem món"><AppIcon name="search" /></button>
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
.v43-wish-filters{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:6px;border-radius:16px;border:1px solid rgba(203,230,255,.2);background:rgba(7,26,66,.42)}
.v43-wish-filters label:first-child{grid-column:1/-1}
.v43-wish-filters :is(input,select){inline-size:100%;min-block-size:var(--hit);border:1px solid transparent;border-radius:11px;background:rgba(255,255,255,.07);color:var(--on-brand);padding-inline:12px;font-size:.875rem}
.v43-wish-filters :is(input,select):focus{border-color:rgba(255,255,255,.7);background:rgba(255,255,255,.11)}
.v43-wish-filters select option{color:#0f2a5e;background:#fff}
@media(min-width:900px){.v43-wish-filters{grid-template-columns:2fr 1fr 1fr}.v43-wish-filters label:first-child{grid-column:auto}}
.v43-wish-row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:8px;padding:10px 10px 10px 12px;border:1px solid rgba(203,230,255,.22);border-radius:16px;background:linear-gradient(165deg,rgba(255,255,255,.1),rgba(255,255,255,.04));box-shadow:0 6px 18px rgba(3,19,50,.14);transition:border-color .18s ease,background-color .18s ease}
.v43-wish-row:has(input:checked){border-color:rgba(203,230,255,.42);background:rgba(255,255,255,.12)}
.v43-wish-row:has(input:disabled:not(:checked)) .item-photo{opacity:.55}
.v43-wish-choice{display:flex;min-inline-size:0;align-items:center;gap:12px;min-block-size:var(--hit);cursor:pointer}
.v43-wish-choice input{inline-size:18px;block-size:18px;flex:none;margin:0;accent-color:#fff}
.v43-wish-choice :deep(.photo){flex:none;inline-size:clamp(48px,8vw,60px);block-size:clamp(48px,8vw,60px);padding:5px;border-radius:13px;border:1px solid rgba(255,255,255,.13);background:radial-gradient(circle at 50% 38%,rgba(255,255,255,.19),rgba(255,255,255,.055))}
.v43-wish-choice .line-text{display:grid;gap:4px;min-inline-size:0;overflow-wrap:anywhere}
.v43-wish-choice .line-text b{font-size:.95rem;font-weight:600;line-height:1.3}
.v43-wish-meta{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;margin:0}
.v43-wish-unit{padding:1px 8px;border-radius:99px;background:rgba(255,255,255,.1);font-size:.75rem;font-weight:500}
.v43-wish-price{font-size:.9rem;font-weight:700;color:#fff;font-variant-numeric:tabular-nums}
.v43-wish-stock{justify-self:start;margin:0;padding:1px 8px;border-radius:99px;background:rgba(255,211,106,.18);color:#ffe29a;font-size:.74rem;font-weight:600}
.v43-wish-actions{display:flex;align-items:center;gap:2px}
.v43-wish-actions .icon-btn{inline-size:var(--hit);min-block-size:var(--hit);border-radius:12px;opacity:.8}
.v43-wish-actions .icon-btn:hover{opacity:1;background:rgba(255,255,255,.12)}
.v43-wish-actions .ico{inline-size:18px}
.v43-wish-submit{position:sticky;bottom:max(12px,env(safe-area-inset-bottom));z-index:1;inline-size:100%;min-block-size:48px;border-radius:99px;box-shadow:0 10px 26px rgba(3,19,50,.32)}
@media(max-width:380px){.v43-wish-choice{gap:9px}.v43-wish-row{padding-inline:9px 6px}}
</style>
