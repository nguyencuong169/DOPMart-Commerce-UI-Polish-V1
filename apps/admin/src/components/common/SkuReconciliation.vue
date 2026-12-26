<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { adminRequest, staff } from '../../auth';
import { vietnamDayKey, vietnamPeriod, type PeriodKey } from '../../composables/periodFilter';
import type { SkuDetail, SkuReport, SkuRow } from '../../types/financialReport';
import PosAlertBar from './PosAlertBar.vue';
import PosButton from './PosButton.vue';
import PosError from './PosError.vue';
import PosRightPanel from './PosRightPanel.vue';
import PosSelect from './PosSelect.vue';
import PosSkeleton from './PosSkeleton.vue';
const props=defineProps<{period:PeriodKey;search:string}>();
const emit=defineEmits<{(e:'busy',v:boolean):void}>();
const report=ref<SkuReport|null>(null), detail=ref<SkuDetail|null>(null), selected=ref<SkuRow|null>(null);
const loading=ref(false), detailLoading=ref(false), exporting=ref(false), error=ref(''), detailError=ref(''), exportError=ref('');
const sort=ref('net'), filter=ref('all');
const sortOptions=[{label:'Doanh thu ↓',value:'net'},{label:'Lợi nhuận ↓',value:'profit'}];
const filters=[{label:'Tất cả SKU',value:'all'},{label:'Cần đối soát',value:'incomplete'}];
const format=new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND'});
const number=new Intl.NumberFormat('vi-VN');
const localDate=new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'});
const money=(s:string|null)=>s===null?'Chưa đủ dữ liệu':format.format(BigInt(s));
const qty=(s:string|null)=>s===null?'—':number.format(BigInt(s));
const signed=(s:string)=> (BigInt(s)>0n?'+':'')+money(s);
const tone=(s:string|null)=>s===null?'sku-warning':BigInt(s)<0n?'sku-loss':BigInt(s)>0n?'sku-profit':'';
let generation=0, detailGeneration=0, timer:ReturnType<typeof setTimeout>|undefined;
let range=vietnamPeriod(props.period);
function displayRange(){const day=(d:Date)=>vietnamDayKey(d).split('-').reverse().join('/');const first=day(new Date(range.from)),last=day(new Date(+new Date(range.to)-1));return first===last?first:first+' – '+last;}
const totalPages=computed(()=>Math.max(1,Math.ceil((report.value?.total??0)/(report.value?.pageSize??20))));
const detailPages=computed(()=>Math.max(1,Math.ceil((detail.value?.total??0)/(detail.value?.pageSize??20))));
function params(page:number, all=false){return new URLSearchParams({from:range.from,to:range.to,page:String(page),q:props.search.trim(),sort:sort.value,...(filter.value==='incomplete'?{incomplete:'1'}:{}),...(all?{format:'workbook-data'}:{})});}
function closeDetail(){++detailGeneration;selected.value=null;detail.value=null;detailLoading.value=false;detailError.value='';}
async function refresh(page=1){
  clearTimeout(timer); const request=++generation;loading.value=true;error.value='';exportError.value='';
  if(page===1)range=vietnamPeriod(props.period);
  try{const value=await adminRequest<SkuReport>('/reports/sku?'+params(page));if(request===generation)report.value=value;}
  catch{if(request===generation)error.value='Không tải được báo cáo SKU. Vui lòng làm mới.';}
  finally{if(request===generation)loading.value=false;}
}
watch([()=>props.period,()=>props.search,sort,filter,()=>staff.value?.id],()=>{
  ++generation;report.value=null;closeDetail();exporting.value=false;loading.value=true;clearTimeout(timer);timer=setTimeout(()=>void refresh(),150);
},{immediate:true});
watch([loading,exporting],()=>emit('busy',loading.value||exporting.value),{immediate:true});
onBeforeUnmount(()=>{++generation;++detailGeneration;clearTimeout(timer);emit('busy',false);});
defineExpose({refresh});
async function loadDetail(row:SkuRow,page=1){
  if(!row.productId)return;selected.value=row;detailLoading.value=true;detailError.value='';detail.value=null;const request=++detailGeneration;
  try{const p=new URLSearchParams({from:range.from,to:range.to,page:String(page)});const result=await adminRequest<SkuDetail>('/reports/sku/'+encodeURIComponent(row.productId)+'?'+p);if(request===detailGeneration)detail.value=result;}
  catch{if(request===detailGeneration)detailError.value='Không tải được lịch sử dòng bán. Vui lòng thử lại.';}
  finally{if(request===detailGeneration)detailLoading.value=false;}
}
async function download(){
  if(!report.value||loading.value||exporting.value||error.value)return;const request=generation;exporting.value=true;exportError.value='';const currentPage=report.value.page;
  try{const [data,workbook]=await Promise.all([adminRequest<SkuReport>('/reports/sku?'+params(1,true)),import('../../utils/reportWorkbook')]);if(request!==generation)return;
    if(data.rows.length!==data.total)throw Error('Incomplete snapshot');const first=vietnamDayKey(new Date(range.from)),last=vietnamDayKey(new Date(+new Date(range.to)-1));
    const bytes=workbook.skuWorkbook(data,first,last,props.search.trim(),filter.value==='incomplete');const page=Math.max(1,Math.min(currentPage,Math.ceil(data.total/data.pageSize)));
    report.value={...data,page,rows:data.rows.slice((page-1)*data.pageSize,page*data.pageSize)};workbook.saveReportWorkbook('doi-soat-sku-'+first+'_'+last+'.xlsx',bytes);
  }catch{if(request===generation)exportError.value='Không xuất được Excel đối soát SKU.';}finally{if(request===generation)exporting.value=false;}
}
</script>
<template>
  <section class="receipt-ticket pos-data-panel sku-panel" :aria-busy="loading">
    <div class="panel-head"><div><h2>Đối soát giá vốn theo SKU</h2><p>Đơn DOP đã giao · Giá và số lượng lấy từ đơn gốc</p></div><PosButton tone="primary" :disabled="!report || loading || !!error" :loading="exporting" @click="download">Xuất Excel</PosButton></div>
    <PosError :message="error || exportError" tone="coral" />
    <PosSkeleton v-if="loading && !report" :lines="2" :blocks="1" />
    <template v-if="report && !error">
      <p class="sku-period">Kỳ {{ displayRange() }} · {{ report.summary.orderCount }} đơn · {{ report.summary.skuCount }} SKU (toàn kỳ)</p>
      <dl class="sku-kpis">
        <div><dt>Doanh thu thuần tiền hàng</dt><dd :class="report.summary.net===null?'sku-warning':'sku-info'">{{ money(report.summary.net) }}</dd></div>
        <div><dt>Giá vốn sau điều chỉnh</dt><dd :class="report.summary.cost===null?'sku-warning':''">{{ money(report.summary.cost) }}</dd><small>Gốc {{ money(report.summary.originalCost) }} · Chênh {{ signed(report.summary.adjustment) }}</small></div>
        <div><dt>Lãi/lỗ gộp</dt><dd :class="tone(report.summary.profit)">{{ money(report.summary.profit) }}</dd></div>
      </dl>
      <PosAlertBar v-if="!report.summary.revenueReconciled || report.summary.incompleteLines" tone="amber" role="status">{{ report.summary.incompleteLines }} dòng cần đối soát; {{ report.summary.unallocatedOrders }} đơn chưa phân bổ được doanh thu. Không ước tính số thiếu.<span v-if="report.summary.orderNet!==null && !report.summary.revenueReconciled"> Doanh thu báo cáo đơn: {{ money(report.summary.orderNet) }}.</span></PosAlertBar>
      <p v-else class="sku-reconciled" role="status">✓ Tổng tiền hàng theo SKU khớp báo cáo doanh thu toàn kỳ.</p>
      <details class="sku-method"><summary>Cách tính</summary><p>Giảm tiền hàng được phân bổ theo tỷ trọng giá trị dòng bán, làm tròn VND; giá combo đã được phân bổ trong đơn gốc. Giá vốn gốc cộng các bút toán hiệu chỉnh. Không tính phí giao, không suy ngược theo giá hiện tại. Chỉ liên kết phiếu nhập có bút toán đã lưu.</p></details>
    </template>
    <div class="sku-toolbar"><PosSelect v-model="sort" :options="sortOptions" aria-label="Sắp xếp SKU"/><PosSelect v-model="filter" :options="filters" aria-label="Trạng thái đối soát"/><span v-if="report" class="mono">{{ report.total }} kết quả</span></div>
    <template v-if="report && !error">
      <p v-if="!report.rows.length" class="pos-empty-cell">Không có SKU khớp bộ lọc và kỳ báo cáo.</p>
      <div v-else class="pos-table-wrap" role="region" aria-label="Bảng đối soát SKU" tabindex="0">
        <table class="pos-table"><thead><tr><th scope="col">SKU / Sản phẩm</th><th scope="col">Đã bán (cơ sở)</th><th scope="col">Tiền hàng thuần</th><th scope="col">Giá vốn gốc</th><th scope="col">Điều chỉnh</th><th scope="col">Giá vốn hiệu lực</th><th scope="col">Lãi/lỗ gộp</th><th scope="col">Chi tiết</th></tr></thead>
          <tbody><tr v-for="row in report.rows" :key="row.productId??'unmapped'"><th scope="row"><b>{{ row.productName }}</b><small class="sku-sub mono">{{ row.productId??'Chưa xác định' }}</small><small v-if="row.incompleteLines" class="sku-warning sku-sub">{{ row.incompleteLines }} dòng cần đối soát</small></th><td class="mono">{{ qty(row.quantity) }}<small class="sku-sub">{{ row.orderCount }} đơn</small></td><td class="mono">{{ money(row.net) }}</td><td class="mono">{{ money(row.originalCost) }}</td><td class="mono">{{ signed(row.adjustment) }}</td><td class="mono">{{ money(row.cost) }}</td><td class="mono" :class="tone(row.profit)">{{ money(row.profit) }}</td><td><PosButton v-if="row.productId" :aria-label="'Chi tiết SKU '+row.productName" @click="loadDetail(row)">Chi tiết</PosButton><span v-else>—</span></td></tr></tbody>
        </table>
      </div>
      <div v-if="report.rows.length" class="pos-mobile-list" aria-label="Đối soát SKU trên điện thoại">
        <article v-for="row in report.rows" :key="row.productId??'unmapped'" class="pos-mobile-card">
          <div class="pos-mobile-card-head"><div><b>{{ row.productName }}</b><small class="sku-sub mono">{{ row.productId??'Chưa xác định' }}</small></div><small>{{ qty(row.quantity) }} đv · {{ row.orderCount }} đơn</small></div>
          <div class="pos-mobile-card-meta"><div class="pos-mobile-card-kv"><span>Tiền hàng thuần</span><b>{{ money(row.net) }}</b></div><div class="pos-mobile-card-kv"><span>Giá vốn gốc</span><b>{{ money(row.originalCost) }}</b></div><div class="pos-mobile-card-kv"><span>Điều chỉnh</span><b>{{ signed(row.adjustment) }}</b></div><div class="pos-mobile-card-kv"><span>Giá vốn hiệu lực</span><b>{{ money(row.cost) }}</b></div><div class="pos-mobile-card-kv"><span>Lãi/lỗ gộp</span><b :class="tone(row.profit)">{{ money(row.profit) }}</b></div><small v-if="row.incompleteLines" class="sku-warning">{{ row.incompleteLines }} dòng cần đối soát</small></div>
          <PosButton v-if="row.productId" :aria-label="'Chi tiết SKU '+row.productName" @click="loadDetail(row)">Chi tiết đối soát</PosButton>
        </article>
      </div>
      <nav v-if="totalPages>1 || report.page>1" class="sku-pages" aria-label="Phân trang SKU"><PosButton :disabled="loading || exporting || report.page<=1" @click="refresh(report.page-1)">Trang trước</PosButton><span>Trang {{ report.page }} / {{ totalPages }}</span><PosButton :disabled="loading || exporting || report.page>=totalPages" @click="refresh(report.page+1)">Trang sau</PosButton></nav>
    </template>
  </section>
  <PosRightPanel :is-open="!!selected" :title="selected?.productName || 'Chi tiết SKU'" width="620px" max-width="100vw" @update:is-open="v=>{if(!v)closeDetail()}">
    <template #body>
      <p class="mono sku-sub">{{ selected?.productId }}</p><PosError :message="detailError" tone="coral"/><PosSkeleton v-if="detailLoading" :blocks="1" :lines="3"/>
      <PosButton v-if="detailError && selected" @click="loadDetail(selected)">Thử lại</PosButton>
      <template v-if="detail">
        <p>{{ detail.total }} dòng hàng đã giao trong kỳ. Mỗi bút toán liên kết phiếu nhập và giữ nguyên đơn gốc.</p>
        <p v-if="!detail.rows.length" class="pos-empty-cell">Không có dòng bán trong kỳ.</p>
        <article v-for="line in detail.rows" :key="line.lineId" class="sku-line">
          <div class="sku-line-head"><div><b>Đơn {{ line.orderId }}</b><small class="sku-sub">{{ localDate.format(new Date(line.recognizedAt)) }} · {{ qty(line.quantity) }} đơn vị cơ sở <span v-if="line.sourceComboId">· Combo</span></small></div><RouterLink class="pos-btn pos-btn--ghost" :to="{path:'/orders',query:{order:line.orderId}}">Xem đơn</RouterLink></div>
          <dl class="sku-line-facts"><div><dt>Tiền hàng</dt><dd>{{ money(line.gross) }}</dd></div><div><dt>Giảm phân bổ</dt><dd>{{ money(line.discount) }}</dd></div><div><dt>Thuần</dt><dd>{{ money(line.net) }}</dd></div><div><dt>Giá vốn gốc</dt><dd>{{ money(line.originalCost) }}</dd></div><div><dt>Điều chỉnh</dt><dd>{{ signed(line.adjustment) }}</dd></div><div><dt>Giá vốn hiệu lực</dt><dd>{{ money(line.cost) }}</dd></div><div><dt>Lãi/lỗ gộp</dt><dd :class="tone(line.profit)">{{ money(line.profit) }}</dd></div></dl>
          <div v-if="line.adjustments.length" class="sku-ledger"><b>Lịch sử hiệu chỉnh giá vốn</b><div v-for="a in line.adjustments" :key="a.id" class="sku-adjustment"><div class="sku-line-head"><b>{{ signed(a.amount) }}</b><RouterLink class="pos-btn pos-btn--ghost" :to="{path:'/receipts',query:{receipt:a.receiptId}}">{{ a.receiptReference }}</RouterLink></div><small class="sku-sub">{{ money(a.previousCost) }} → {{ money(a.correctedCost) }}</small><small class="sku-sub">{{ localDate.format(new Date(a.createdAt)) }} · {{ a.staffName||'Không rõ người sửa' }}</small><p v-if="a.reason">{{ a.reason }}</p></div></div>
          <small v-else class="sku-sub">Không có bút toán liên kết phiếu nhập; giá vốn theo snapshot đơn.</small>
        </article>
        <nav v-if="detailPages>1 || detail.page>1" class="sku-pages" aria-label="Phân trang dòng bán"><PosButton :disabled="detail.page<=1 || detailLoading" @click="selected && loadDetail(selected,detail.page-1)">Trang trước</PosButton><span>{{ detail.page }} / {{ detailPages }}</span><PosButton :disabled="detail.page>=detailPages || detailLoading" @click="selected && loadDetail(selected,detail.page+1)">Trang sau</PosButton></nav>
      </template>
    </template><template #foot><PosButton @click="closeDetail">Đóng</PosButton></template>
  </PosRightPanel>
</template>
<style scoped>
.sku-panel{min-width:0;display:grid;gap:12px}.sku-panel>p,.sku-panel>.sku-kpis,.sku-panel>.sku-toolbar,.sku-panel>.sku-method{margin-inline:16px}.sku-panel>.sku-period{margin-block:0}.sku-panel .sku-kpis small{display:block;overflow-wrap:anywhere;color:var(--text-sub);font-size:var(--fs-xs)}.sku-period,.sku-sub,.sku-method p{color:var(--text-sub);font-size:var(--fs-xs);overflow-wrap:anywhere}.sku-sub{display:block;margin-top:4px}.sku-kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:0}.sku-kpis>div{border:1px dashed var(--line-crisp);padding:12px;border-radius:8px;min-width:0}.sku-kpis dt,.sku-line-facts dt{color:var(--text-sub);font-size:var(--fs-xs)}.sku-kpis dd{font-size:var(--fs-xl);font-weight:800;overflow-wrap:anywhere;margin:6px 0}.sku-info{color:var(--sky)}.sku-profit,.sku-reconciled{color:var(--neon)}.sku-loss{color:var(--coral)}.sku-warning{color:var(--amber)}.sku-reconciled{font-size:var(--fs-xs)}.sku-toolbar,.sku-pages{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.sku-pages{justify-content:center}.sku-line{border:1px dashed var(--line-crisp);border-radius:8px;padding:12px;margin:12px 0;overflow-wrap:anywhere}.sku-line-head{display:flex;align-items:start;justify-content:space-between;gap:8px;flex-wrap:wrap}.sku-line-head>div{min-width:0;flex:1}.sku-line-facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:12px 0}.sku-line-facts dd{margin:4px 0;font-weight:700}.sku-ledger{padding-top:10px;border-top:1px dashed var(--line-crisp)}.sku-adjustment{padding:8px 0;border-bottom:1px dashed var(--line-crisp)}.sku-adjustment p{margin:4px 0;overflow-wrap:anywhere}.sku-line a{text-decoration:none;max-width:100%;white-space:normal}.sku-method summary{cursor:pointer}.sku-panel .pos-table th:first-child{min-width:145px}.sku-panel .pos-table td{white-space:nowrap}.sku-panel .pos-mobile-card>.pos-btn{margin-top:10px;width:100%}.sku-panel .pos-mobile-card-kv{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,max-content);align-items:baseline;gap:4px 10px}.sku-panel .pos-mobile-card-kv b{text-align:right;overflow-wrap:anywhere}
@media(max-width:860px){.sku-panel>p,.sku-panel>.sku-kpis,.sku-panel>.sku-toolbar,.sku-panel>.sku-method{margin-inline:12px}.sku-kpis{grid-template-columns:1fr;gap:8px}.sku-toolbar>*{flex:1 1 145px}.sku-pages .pos-btn{min-height:44px}.sku-line-head a{min-height:44px}.sku-panel .panel-head{flex-wrap:wrap}.sku-panel .panel-head>.pos-btn{min-height:44px}}
</style>
