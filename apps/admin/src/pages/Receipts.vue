<script setup lang="ts">
import PosModalSheet from '../components/common/PosModalSheet.vue';
import {useConfirmDialog} from '../composables/useConfirmDialog';
const {confirmOpen,confirmTitle,confirmMessage,confirmTone,askConfirm,finishConfirm}=useConfirmDialog();

import { watchEffect } from "vue";
import { provideHeaderActions } from "../composables/useHeaderActions";
import { useAdminHeaderSearch } from "../composables/useAdminHeaderSearch";
import { matchesAdminSearch } from "../utils/adminSearch";
import { inPeriod, type PeriodKey } from '../composables/periodFilter';


import {ref,onMounted,computed} from 'vue';
import {adminRequest} from '../auth';
import {useAdmin} from '../store';
import {money, retailPriceFromCost, weightedAverageCost} from '../domain';
import PosError from '../components/common/PosError.vue';
const catalog=useAdmin();
const searchQuery=useAdminHeaderSearch();
const quickPeriod = ref<PeriodKey>('month');

type Line={productId:string;quantity:number;unitCost:number;multiplier?:number;unitName?:string};
type Receipt={id:string;reference:string;supplierName:string;notes:string;status:string;createdAt:string;confirmedAt?:string|null;items:Array<Line & {product?:{name:string;unit:string};multiplier?:number;unitName?:string}>};
const rows=ref<Receipt[]>([]),busy=ref(false),saving=ref(false),error=ref(''),message=ref('');
const filteredRows=computed(()=>rows.value.filter(r=>
  inPeriod(r.createdAt,quickPeriod.value) &&
  matchesAdminSearch(searchQuery.value,r.id,r.reference,r.supplierName,r.notes,r.status,r.items.map(item=>`${item.productId} ${item.product?.name ?? ''}`),new Date(r.createdAt).toLocaleString('vi-VN')),
));
const reference=ref(''),supplierName=ref(''),notes=ref('');
const lines=ref<Line[]>([{productId:'',quantity:1,unitCost:0,multiplier:1,unitName:''}]);
const total= computed(()=>lines.value.reduce((sum,l)=>sum+(l.quantity||0)*(l.unitCost||0),0));

function getProductUnits(productId: string) {
  const p = catalog.products.find((x) => x.id === productId);
  if (!p) return [];
  if (p.units && p.units.length > 0) return p.units;
  return [{ name: p.unit || 'Đơn vị', multiplier: 1, price: p.price }];
}

function onSelectProduct(line: Line){
  const p=catalog.products.find(x=>x.id===line.productId);
  if (!p) return;
  const units = getProductUnits(line.productId);
  const def = units.find(u => u.name === p.unit) || units[0];
  line.unitName = def?.name || p.unit || 'Đơn vị';
  line.multiplier = def?.multiplier || 1;
  if(p?.costKnown&&(p.costPrice??0)>0&&line.unitCost===0) {
    line.unitCost=(p.costPrice??0) * line.multiplier;
  }
}

function onSelectUnit(line: Line, event: Event){
  const val = (event.target as HTMLSelectElement).value;
  const units = getProductUnits(line.productId);
  const u = units.find(item => item.name === val);
  if (u) {
    line.unitName = u.name;
    line.multiplier = u.multiplier;
  } else {
    line.unitName = val;
    line.multiplier = 1;
  }
  const p = catalog.products.find(x => x.id === line.productId);
  if (p?.costKnown && (p.costPrice ?? 0) > 0) {
    line.unitCost = (p.costPrice ?? 0) * (line.multiplier || 1);
  }
}

function linePricePreview(line: Line){
  const p=catalog.products.find(x=>x.id===line.productId);
  if(!p||!Number.isSafeInteger(line.quantity)||line.quantity<1||!Number.isSafeInteger(line.unitCost)||line.unitCost<0)return null;
  const mult = line.multiplier && line.multiplier > 0 ? line.multiplier : 1;
  const baseAddedQty = line.quantity * mult;
  const baseAddedCost = Math.round(line.unitCost / mult);
  const nextCost=weightedAverageCost(p.stock,p.costPrice??0,baseAddedQty,baseAddedCost);
  return {mult, baseAddedQty, baseAddedCost, nextCost,nextPrice:retailPriceFromCost(nextCost)};
}

async function load(){busy.value=true;error.value='';try{rows.value=await adminRequest<Receipt[]>('/inventory/receipts');await catalog.load();}catch{error.value='Không tải được phiếu nhập kho';}finally{busy.value=false;}}
function addLine(){lines.value.push({productId:'',quantity:1,unitCost:0,multiplier:1,unitName:''});}
function removeLine(i:number){if(lines.value.length>1)lines.value.splice(i,1);}
async function saveDraft(){if(saving.value||confirmOpen.value)return;message.value='';if(!reference.value.trim()||!supplierName.value.trim()||lines.value.some(l=>!l.productId||!Number.isSafeInteger(l.quantity)||l.quantity<1||!Number.isSafeInteger(l.unitCost)||l.unitCost<0)){error.value='Kiểm tra mã phiếu, nhà cung cấp và các dòng sản phẩm';return;}saving.value=true;error.value='';try{await adminRequest('/inventory/receipts','POST',{reference:reference.value,supplierName:supplierName.value,notes:notes.value,items:lines.value});reference.value='';supplierName.value='';notes.value='';lines.value=[{productId:'',quantity:1,unitCost:0,multiplier:1,unitName:''}];message.value='Đã lưu phiếu nháp. Tồn kho và giá bán chưa thay đổi.';await load();}catch(e){error.value=e instanceof Error?e.message:'Không lưu được phiếu';}finally{saving.value=false;}}
async function confirmReceipt(row:Receipt){if(saving.value||!await askConfirm('Xác nhận nhập kho','Xác nhận phiếu '+row.reference+'? Tồn kho, giá vốn bình quân và giá bán niêm yết (115%) sẽ được cập nhật ngay.','neon')||saving.value)return;saving.value=true;error.value='';try{await adminRequest('/inventory/receipts/'+encodeURIComponent(row.id)+'/confirm','POST',{});message.value='Đã xác nhận phiếu '+row.reference+' · tồn kho và giá bán 115% đã được cập nhật.';await load();}catch(e){error.value=e instanceof Error?e.message:'Xác nhận phiếu thất bại';}finally{saving.value=false;}}
onMounted(load);
const shellActions=provideHeaderActions();
watchEffect(()=>shellActions.setActions([{type:'period-group',periods:[{label:'Hôm nay',value:'today'},{label:'7 ngày',value:'week'},{label:'Tháng này',value:'month'}],activeValue:quickPeriod.value,onChange:(v)=>{quickPeriod.value=v as typeof quickPeriod.value;}},{type:'button',label:busy.value?'Đang tải…':'↻ Làm mới',variant:'filter',disabled:busy.value,onClick:()=>{void load();}}]));
</script>
<template>
<div class="pos-workspace pos-simple-page">
 <PosError :message="error" tone="coral"/>
 <p v-if="message" role="status" class="receipt-message">{{message}}</p>
 <section class="receipt-ticket pos-data-panel">
  <div class="panel-head"><div><h2>Tạo phiếu nhập kho</h2><p>Lưu nháp không thay đổi tồn kho; chỉ xác nhận mới ghi nhận nhập kho</p></div><strong class="receipt-total mono">{{total.toLocaleString('vi-VN')}} đ</strong></div>
  <form class="pos-admin-form" @submit.prevent="saveDraft">
   <label class="pos-admin-field"><span>Mã phiếu</span><input v-model="reference" required maxlength="80" placeholder="PN-2026-001"/></label>
   <label class="pos-admin-field"><span>Nhà cung cấp</span><input v-model="supplierName" required maxlength="160" placeholder="Tên nhà cung cấp"/></label>
   <div class="receipt-lines">
    <div v-for="(line,i) in lines" :key="i" class="receipt-line" :class="{ 'has-unit': getProductUnits(line.productId).length > 1 }">
     <label><span>Sản phẩm</span><select v-model="line.productId" required @change="onSelectProduct(line)"><option value="">Chọn SKU</option><option v-for="p in catalog.products" :key="p.id" :value="p.id">{{p.id}} — {{p.name}}</option></select></label>
     <label v-if="getProductUnits(line.productId).length > 1">
      <span>Đơn vị nhập</span>
      <select :value="line.unitName" @change="onSelectUnit(line, $event)">
        <option v-for="u in getProductUnits(line.productId)" :key="u.name" :value="u.name">
          {{ u.name }} (x{{ u.multiplier }})
        </option>
      </select>
     </label>
     <label><span>Số lượng {{ line.unitName ? '(' + line.unitName + ')' : '' }}</span><input v-model.number="line.quantity" type="number" min="1" step="1"/></label>
     <label><span>Giá nhập/{{ line.unitName || 'đơn vị' }}</span><input v-model.number="line.unitCost" type="number" min="0" step="1"/></label>
     <button type="button" class="pos-btn receipt-line-del" @click="removeLine(i)" :disabled="lines.length===1">Xóa</button>
     <div v-if="linePricePreview(line)" class="receipt-line-preview mono">
      <span v-if="linePricePreview(line)!.mult > 1">
        Quy đổi: <b>{{ line.quantity }} {{ line.unitName }} = {{ linePricePreview(line)!.baseAddedQty }} đơn vị cơ sở</b> (~{{ money(linePricePreview(line)!.baseAddedCost) }}/đơn vị cơ sở) · 
      </span>
      Giá vốn BQ mới: <b>{{money(linePricePreview(line)!.nextCost)}}</b> · Giá bán niêm yết mới (115%): <b>{{money(linePricePreview(line)!.nextPrice)}}</b>
     </div>
    </div>
   </div>
   <button type="button" class="pos-btn receipt-add-btn" @click="addLine">+ Thêm sản phẩm</button>
   <label class="pos-admin-field pos-admin-field--wide"><span>Ghi chú</span><input v-model="notes" maxlength="1000" placeholder="Số hóa đơn, ghi chú giao nhận..."/></label>
   <div class="pos-admin-form-actions"><button class="pos-btn pos-btn--neon" type="submit" :disabled="saving">{{saving?'Đang lưu…':'Lưu phiếu nháp'}}</button></div>
  </form>
 </section>
 <section class="receipt-ticket pos-data-panel">
  <div class="panel-head"><div><h2>Danh sách phiếu nhập</h2><p>100 phiếu gần nhất · lọc theo ngày tạo</p></div></div>
  <div class="pos-table-wrap"><table class="pos-table"><thead><tr><th>Mã phiếu</th><th>Nhà cung cấp</th><th>Số dòng</th><th>Trạng thái</th><th>Ngày tạo</th><th>Thao tác</th></tr></thead><tbody>
   <tr v-for="r in filteredRows" :key="r.id"><td class="mono">{{r.reference}}</td><td>{{r.supplierName}}</td><td class="mono">{{r.items.length}}</td><td><span class="tag-pos" :class="r.status==='CONFIRMED'?'tag-pos--neon':'tag-pos--amber'">{{r.status==='CONFIRMED'?'Đã xác nhận':'Nháp'}}</span></td><td class="mono">{{new Date(r.createdAt).toLocaleString('vi-VN')}}</td><td><button v-if="r.status==='DRAFT'" class="pos-btn pos-btn--neon" :disabled="saving" @click="confirmReceipt(r)">Xác nhận nhập</button><span v-else>Đã ghi kho</span></td></tr>
   <tr v-if="!filteredRows.length"><td colspan="6" class="pos-empty-cell">{{searchQuery.trim()?'Không có phiếu nhập phù hợp với tìm kiếm và kỳ đã chọn.':'Chưa có phiếu nhập kho'}}</td></tr>
  </tbody></table></div>
  <div class="pos-mobile-list" aria-label="Danh sách phiếu nhập kho">
   <div v-if="!filteredRows.length" class="pos-mobile-empty">{{searchQuery.trim()?'Không có phiếu nhập phù hợp với tìm kiếm và kỳ đã chọn.':'Chưa có phiếu nhập kho'}}</div>
   <div v-for="r in filteredRows" :key="`m-${r.id}`" class="pos-mobile-card" :class="r.status==='CONFIRMED' ? '' : 'pos-mobile-card--amber'">
    <div class="pos-mobile-card-head">
     <div>
      <div class="pos-mobile-card-title mono">{{r.reference}}</div>
      <div class="pos-mobile-card-sub">{{r.supplierName}}</div>
     </div>
     <span class="tag-pos" :class="r.status==='CONFIRMED'?'tag-pos--neon':'tag-pos--amber'">{{r.status==='CONFIRMED'?'Đã xác nhận':'Nháp'}}</span>
    </div>
    <div class="pos-mobile-card-meta">
     <div class="pos-mobile-card-kv"><span>Số dòng SKU</span><b class="mono">{{r.items.length}} dòng</b></div>
     <div class="pos-mobile-card-kv"><span>Ngày tạo</span><b class="mono">{{new Date(r.createdAt).toLocaleString('vi-VN')}}</b></div>
    </div>
    <div v-if="r.status==='DRAFT'" class="pos-mobile-card-actions">
     <button type="button" class="pos-btn pos-btn--neon" :disabled="saving" @click="confirmReceipt(r)">Xác nhận nhập</button>
    </div>
   </div>
  </div>
 </section>
</div>
<Teleport to="body"><PosModalSheet :is-open="confirmOpen" :title="confirmTitle" :tone="confirmTone" @update:is-open="finishConfirm(false)" @confirm="finishConfirm(true)"><template #body><p class="pos-confirm-desc">{{confirmMessage}}</p></template></PosModalSheet></Teleport>
</template>
<style scoped>
.receipt-message{padding:10px 12px;border-left:3px solid var(--neon);background:var(--surface-elev);color:var(--text-ink);border-radius:8px;font-size:var(--fs-xs);font-weight:700}
.receipt-total{color:var(--neon);font-size:var(--fs-md);font-weight:800;white-space:nowrap;flex-shrink:0}
.receipt-lines{grid-column:1/-1;display:flex;flex-direction:column;gap:10px;width:100%;min-width:0}
.receipt-line{display:grid;grid-template-columns:minmax(180px,2fr) minmax(90px,.7fr) minmax(120px,1fr) auto;gap:10px;align-items:end;padding:10px;border-radius:8px;background:var(--surface-elev);border:1px dashed var(--line-crisp)}
.receipt-line.has-unit{grid-template-columns:minmax(180px,2fr) minmax(130px,1fr) minmax(90px,.7fr) minmax(120px,1fr) auto}
.receipt-line label{display:flex;flex-direction:column;gap:6px;min-width:0;color:var(--text-sub);font-size:var(--fs-xs);font-weight:700}
.receipt-line label span{font-size:var(--fs-xs);color:var(--text-dim)}
.receipt-line input,.receipt-line select{width:100%;min-width:0;min-height:40px;box-sizing:border-box;border:1px solid var(--line-bright);border-radius:8px;padding:9px 11px;background:var(--surface-pos);color:var(--text-ink);font:inherit;outline:none}
.receipt-line input:focus,.receipt-line select:focus{border-color:var(--neon);box-shadow:0 0 0 2px var(--neon-soft)}
.receipt-line-del{min-height:40px}
.receipt-line-preview{grid-column:1/-1;font-size:var(--fs-2xs);color:var(--text-sub);padding-top:2px}
.receipt-line-preview b{color:var(--neon)}
.receipt-add-btn{grid-column:1/-1;justify-self:start}
@media(max-width:700px){
  .receipt-line{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
  .receipt-line label:first-child{grid-column:1/-1}
}
@media(max-width:860px){
  .receipt-line input,.receipt-line select{min-height:44px;font-size:16px}
  .receipt-line-del,.receipt-add-btn{min-height:44px}
}
@media(max-width:560px){
  .receipt-line-del{grid-column:1/-1;width:100%;justify-content:center}
  .receipt-add-btn{width:100%;justify-content:center}
}
</style>