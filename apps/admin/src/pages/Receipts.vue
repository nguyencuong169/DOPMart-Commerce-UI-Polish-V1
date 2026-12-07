<script setup lang="ts">
import PosModalSheet from '../components/common/PosModalSheet.vue';
import {useConfirmDialog} from '../composables/useConfirmDialog';
const {confirmOpen,confirmTitle,confirmMessage,confirmTone,askConfirm,finishConfirm}=useConfirmDialog();

import { watchEffect } from "vue";
import { provideHeaderActions } from "../composables/useHeaderActions";
import { inPeriod, type PeriodKey } from '../composables/periodFilter';


import {ref,onMounted,computed} from 'vue';
import {adminRequest} from '../auth';
import {useAdmin} from '../store';
import PosError from '../components/common/PosError.vue';
import PosButton from '../components/common/PosButton.vue';
const catalog=useAdmin();
const quickPeriod = ref<PeriodKey>('month');

type Line={productId:string;quantity:number;unitCost:number};
type Receipt={id:string;reference:string;supplierName:string;notes:string;status:string;createdAt:string;confirmedAt?:string|null;items:Array<Line & {product?:{name:string;unit:string}}>};
const rows=ref<Receipt[]>([]),busy=ref(false),saving=ref(false),error=ref(''),message=ref('');
const filteredRows=computed(()=>rows.value.filter(r=>inPeriod(r.createdAt,quickPeriod.value)));
const reference=ref(''),supplierName=ref(''),notes=ref('');
const lines=ref<Line[]>([{productId:'',quantity:1,unitCost:0}]);
const total= computed(()=>lines.value.reduce((sum,l)=>sum+l.quantity*l.unitCost,0));
async function load(){busy.value=true;error.value='';try{rows.value=await adminRequest<Receipt[]>('/inventory/receipts');await catalog.load();}catch{error.value='Không tải được phiếu nhập kho';}finally{busy.value=false;}}
function addLine(){if(!saving.value)lines.value.push({productId:'',quantity:1,unitCost:0});}
function removeLine(i:number){if(!saving.value&&lines.value.length>1)lines.value.splice(i,1);}
async function saveDraft(){
 if(saving.value||confirmOpen.value)return;
 message.value='';error.value='';
 const normalizedReference=reference.value.trim(),normalizedSupplier=supplierName.value.trim(),normalizedNotes=notes.value.trim();
 if(!normalizedReference||!normalizedSupplier){error.value='Vui lòng nhập mã phiếu và tên nhà cung cấp.';return;}
 if(normalizedReference.length>80||normalizedSupplier.length>160||normalizedNotes.length>1000){error.value='Kiểm tra độ dài mã phiếu, nhà cung cấp và ghi chú.';return;}
 if(!lines.value.length||lines.value.some(l=>!catalog.products.some(p=>p.id===l.productId)||!Number.isSafeInteger(l.quantity)||l.quantity<1||!Number.isSafeInteger(l.unitCost)||l.unitCost<0||!Number.isSafeInteger(l.quantity*l.unitCost))){error.value='Mỗi dòng cần chọn sản phẩm hợp lệ, số lượng nguyên dương và giá nhập là số nguyên không âm.';return;}
 const receiptTotal=lines.value.reduce((sum,l)=>sum+l.quantity*l.unitCost,0);
 if(!Number.isSafeInteger(receiptTotal)){error.value='Tổng giá trị phiếu vượt giới hạn tính toán an toàn.';return;}
 saving.value=true;
 try{
  await adminRequest('/inventory/receipts','POST',{reference:normalizedReference,supplierName:normalizedSupplier,notes:normalizedNotes,items:lines.value.map(l=>({...l}))});
  reference.value='';supplierName.value='';notes.value='';lines.value=[{productId:'',quantity:1,unitCost:0}];
  message.value='Đã lưu phiếu nháp. Tồn kho chưa thay đổi.';await load();
 }catch(e){error.value=e instanceof Error?e.message:'Không lưu được phiếu';}
 finally{saving.value=false;}
}
async function confirmReceipt(row:Receipt){if(saving.value||!await askConfirm('Xác nhận nhập kho','Xác nhận phiếu '+row.reference+'? Tồn kho sẽ được cộng ngay.','neon')||saving.value)return;saving.value=true;error.value='';try{await adminRequest('/inventory/receipts/'+encodeURIComponent(row.id)+'/confirm','POST',{});message.value='Đã xác nhận phiếu '+row.reference;await load();}catch(e){error.value=e instanceof Error?e.message:'Xác nhận phiếu thất bại';}finally{saving.value=false;}}
onMounted(load);
const shellActions=provideHeaderActions();
watchEffect(()=>shellActions.setActions([{type:'period-group',periods:[{label:'Hôm nay',value:'today'},{label:'7 ngày',value:'week'},{label:'Tháng này',value:'month'}],activeValue:quickPeriod.value,onChange:(v)=>{quickPeriod.value=v as typeof quickPeriod.value;}},{type:'button',label:busy.value?'Đang tải…':'↻ Làm mới',variant:'filter',disabled:busy.value,onClick:()=>{void load();}}]));
</script>
<template>
<div class="pos-workspace pos-simple-page">
 <PosError :message="error" tone="coral"/>
 <p v-if="message" role="status" class="receipt-message">{{message}}</p>
 <section class="receipt-ticket pos-data-panel">
  <div class="panel-head"><div><h2>[TAO_PHIEU_NHAP_KHO]</h2><p>Lưu nháp không thay đổi tồn kho; chỉ xác nhận mới ghi nhận nhập kho</p></div><strong>{{total.toLocaleString('vi-VN')}} đ</strong></div>
  <form class="pos-admin-form" @submit.prevent="saveDraft" :aria-busy="saving">
   <label class="pos-admin-field"><span>Mã phiếu</span><input v-model="reference" required maxlength="80" :disabled="saving" placeholder="PN-2026-001"/></label>
   <label class="pos-admin-field"><span>Nhà cung cấp</span><input v-model="supplierName" required maxlength="160" :disabled="saving" placeholder="Tên nhà cung cấp"/></label>
   <div class="receipt-lines">
    <div v-for="(line,i) in lines" :key="i" class="receipt-line">
     <label><span>Sản phẩm</span><select v-model="line.productId" required :disabled="saving"><option value="">Chọn SKU</option><option v-for="p in catalog.products" :key="p.id" :value="p.id">{{p.id}} — {{p.name}}</option></select></label>
     <label><span>Số lượng</span><input v-model.number="line.quantity" type="number" min="1" step="1" required :disabled="saving"/></label>
     <label><span>Giá nhập/đơn vị</span><input v-model.number="line.unitCost" type="number" min="0" step="1" required :disabled="saving"/></label>
     <PosButton type="button" size="sm" :disabled="saving || lines.length===1" @click="removeLine(i)">Xóa</PosButton>
    </div>
   </div>
   <PosButton type="button" :disabled="saving" @click="addLine">+ Thêm sản phẩm</PosButton>
   <label class="pos-admin-field pos-admin-field--wide"><span>Ghi chú</span><input v-model="notes" maxlength="1000" :disabled="saving" placeholder="Số hóa đơn, ghi chú giao nhận..."/></label>
   <div class="pos-admin-form-actions"><PosButton type="submit" tone="neon" :loading="saving">Lưu phiếu nháp</PosButton></div>
  </form>
 </section>
 <section class="receipt-ticket pos-data-panel">
  <div class="panel-head"><div><h2>[DANH_SACH_PHIEU_NHAP]</h2><p>100 phiếu gần nhất · lọc theo ngày tạo</p></div></div>
  <div class="pos-table-wrap"><table class="pos-table"><thead><tr><th>Mã phiếu</th><th>Nhà cung cấp</th><th>Số dòng</th><th>Trạng thái</th><th>Ngày tạo</th><th>Thao tác</th></tr></thead><tbody>
   <tr v-for="r in filteredRows" :key="r.id"><td class="mono">{{r.reference}}</td><td>{{r.supplierName}}</td><td>{{r.items.length}}</td><td><span class="tag-pos" :class="r.status==='CONFIRMED'?'tag-pos--neon':'tag-pos--amber'">{{r.status==='CONFIRMED'?'Đã xác nhận':'Nháp'}}</span></td><td>{{new Date(r.createdAt).toLocaleString('vi-VN')}}</td><td><button v-if="r.status==='DRAFT'" class="pos-btn pos-btn--neon" :disabled="saving" @click="confirmReceipt(r)">Xác nhận nhập</button><span v-else>Đã ghi kho</span></td></tr>
   <tr v-if="!filteredRows.length"><td colspan="6" class="pos-empty-cell">Chưa có phiếu nhập kho</td></tr>
  </tbody></table></div>
 </section>
</div>
<Teleport to="body"><PosModalSheet :is-open="confirmOpen" :title="confirmTitle" :tone="confirmTone" @update:is-open="finishConfirm(false)" @confirm="finishConfirm(true)"><template #body><p class="pos-confirm-desc">{{confirmMessage}}</p></template></PosModalSheet></Teleport>
</template>
<style scoped>
.receipt-message{padding:10px 12px;border-left:3px solid var(--neon);background:var(--surface-elev);color:var(--text-ink);border-radius:8px}
.receipt-lines{display:flex;flex-direction:column;gap:10px;width:100%}
.receipt-line{display:grid;grid-template-columns:minmax(180px,2fr) minmax(90px,.7fr) minmax(120px,1fr) auto;gap:10px;align-items:end}
.receipt-line label{display:flex;flex-direction:column;gap:5px;min-width:0}
.receipt-line label span{font-size:var(--fs-xs);color:var(--text-dim)}
.receipt-line input,.receipt-line select{width:100%;min-width:0;box-sizing:border-box}
@media(max-width:700px){.receipt-line{grid-template-columns:1fr 1fr}.receipt-line label:first-child{grid-column:1/-1}}
</style>