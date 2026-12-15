<script setup lang="ts">
import PosModalSheet from '../components/common/PosModalSheet.vue';
import {useConfirmDialog} from '../composables/useConfirmDialog';
const {confirmOpen,confirmTitle,confirmMessage,confirmTone,askConfirm,finishConfirm}=useConfirmDialog();

import { inPeriod, type PeriodKey } from '../composables/periodFilter';
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import { provideHeaderActions } from '../composables/useHeaderActions';
import { useAdminHeaderSearch } from '../composables/useAdminHeaderSearch';
import { useRoute } from 'vue-router';
import { useAdmin } from '../store';
import { money } from '../domain';
import { useToast } from '../composables/useToast';
import PosError from '../components/common/PosError.vue';
import PosSkeleton from '../components/common/PosSkeleton.vue';
import PosAlertBar from '../components/common/PosAlertBar.vue';
import PosRightPanel from '../components/common/PosRightPanel.vue';
import PosPanelHead from '../components/common/PosPanelHead.vue';
import PosActGroup from '../components/common/PosActGroup.vue';
import PosStatusTag from '../components/common/PosStatusTag.vue';

import ReceiptTicket from '../components/common/ReceiptTicket.vue';
import type { Combo } from '../store';
import { resolveAdminProductImageUrl } from '../utils/productImage';
import { matchesAdminSearch } from '../utils/adminSearch';

const s = useAdmin();
const route=useRoute();
const { showToast } = useToast();

const combos = computed(() => s.combos);
const comboError = computed(() => s.comboError);
const comboCount = computed(() => combos.value.length);
function comboStatusLabel(c: {isActive:boolean;status:string;availableSets:number;availabilityReason?:string}) { return !c.isActive||c.status==='paused'?'Tạm ngừng':c.availabilityReason==='scheduled'?'Theo khung giờ':c.availabilityReason==='invalid'?'Cấu hình không khả dụng':c.availabilityReason==='limit'?'Hết suất giới hạn':c.availableSets>0?'Còn hàng':'Thiếu tồn kho thành phần'; }
const comboSets = computed(() => combos.value.reduce((n, c) => n + Math.max(0, c.availableSets ?? 0), 0));
const comboSavings = computed(() => combos.value.reduce((n, c) => n + Math.max(0, c.totalDiscount ?? 0), 0));
function comboItemImage(item: { imagePath?: string | null }): string { return resolveAdminProductImageUrl(item.imagePath); }

const loaded = ref(false);
type ComboFilter = 'all' | 'active' | 'scheduled' | 'paused' | 'unavailable';
const filterStatus = ref<ComboFilter>('all');
function comboFilterKey(c: Combo): Exclude<ComboFilter,'all'> {
 if(!c.isActive || c.status==='paused') return 'paused';
 if(c.availabilityReason==='scheduled') return 'scheduled';
 if(c.status==='active' && c.availableSets>0) return 'active';
 return 'unavailable';
}
const headerSearch = useAdminHeaderSearch();
const { setActions: setHeaderActions, clearActions: clearHeaderActions } = provideHeaderActions();
const quickPeriod = ref<PeriodKey>('month');

const panelOpen = ref(false);
const editing = ref(false);
const selectedCombo = ref<Combo | null>(null);
const saving=ref(false), formError=ref('');
const form=ref({code:'',name:'',desc:'',quantityLimit:0,startDate:'',endDate:'',dailyHours:'',items:[] as {productId:string;qty:number;discountPct:number}[]});
const eligible=computed(()=>s.products.filter(p=>p.active&&p.category!=='combo').map(p=>{
 const unit=p.units?.find(u=>u.isDefault)??p.units?.find(u=>u.multiplier===1);
 const multiplier=unit?.multiplier??1;
 return {...p,unit:unit?.name??p.unit,price:unit?.price??p.price,multiplier,
  costPrice:p.costPrice===undefined?undefined:p.costPrice*multiplier,
  availableStock:p.availableStock??Math.max(0,p.stock-(p.reservedQuantity??0))};
}));
const retail=computed(()=>form.value.items.reduce((n,i)=>n+(eligible.value.find(p=>p.id===i.productId)?.price??0)*i.qty,0));
const comboTotal=computed(()=>form.value.items.reduce((n,i)=>{const p=eligible.value.find(p=>p.id===i.productId);return n+Math.round((p?.price??0)*i.qty*(100-i.discountPct)/100);},0));
const comboCostKnown=computed(()=>form.value.items.length>=2&&form.value.items.every(i=>{const p=eligible.value.find(x=>x.id===i.productId);return Boolean(p&&p.costKnown);}));
const comboTotalCost=computed(()=>comboCostKnown.value?form.value.items.reduce((n,i)=>{const p=eligible.value.find(x=>x.id===i.productId);return n+(p?.costPrice??0)*i.qty;},0):null);
const comboEstimatedProfit=computed(()=>comboTotalCost.value===null?null:comboTotal.value-comboTotalCost.value);
const valid=computed(()=>!!form.value.name.trim()&&Number.isSafeInteger(comboTotal.value)&&comboTotal.value>0&&Number.isSafeInteger(form.value.quantityLimit)&&form.value.quantityLimit>=0&&(!form.value.startDate||!form.value.endDate||form.value.startDate<=form.value.endDate)&&(!form.value.dailyHours||/^([01]\d|2[0-3]):[0-5]\d\s*[-–]\s*([01]\d|2[0-3]):[0-5]\d$/.test(form.value.dailyHours))&&form.value.items.length>=2&&new Set(form.value.items.map(i=>i.productId)).size===form.value.items.length&&form.value.items.every(i=>eligible.value.some(p=>p.id===i.productId)&&Number.isSafeInteger(i.qty)&&i.qty>=1&&i.qty<=99&&Number.isInteger(i.discountPct)&&i.discountPct>=0&&i.discountPct<=100));
const stockRows=computed(()=>form.value.items.map(i=>{const p=eligible.value.find(p=>p.id===i.productId);return {name:p?.name??'Sản phẩm chưa chọn',stock:p?.availableStock??0,qty:i.qty*(p?.multiplier??1),sets:p&&Number.isSafeInteger(i.qty)&&i.qty>0?Math.max(0,Math.floor(p.availableStock/(i.qty*p.multiplier))):0};}));
const stockSets=computed(()=>stockRows.value.length>=2?Math.min(...stockRows.value.map(i=>i.sets)):0);
const availablePreview=computed(()=>Math.min(stockSets.value,form.value.quantityLimit>0?Math.max(0,form.value.quantityLimit-(editing.value?selectedCombo.value?.quantitySold??0:0)):Infinity));
const validationMessage=computed(()=>{
 if(s.error)return 'Không tải được tồn kho thực tế. Hãy làm mới trước khi lưu.';
 if(!form.value.name.trim())return 'Nhập tên Combo.';
 if(!valid.value)return 'Kiểm tra ít nhất 2 sản phẩm khác nhau, số lượng 1–99, giảm giá 0–100%, giá bán dương và lịch áp dụng hợp lệ.';
 if(form.value.endDate&&new Date(form.value.endDate+'T23:59:59+07:00')<new Date())return 'Ngày kết thúc đã qua. Hãy chọn lại thời gian bán.';
 return '';
});
const stockWarning=computed(()=>stockRows.value.filter(i=>i.sets===0).map(i=>i.name+': tồn '+i.stock+', cần '+i.qty+' mỗi gói').join('; '));
const scheduleWarning=computed(()=>{const f=form.value,now=new Date();if(f.startDate&&new Date(f.startDate+'T00:00:00+07:00')>now)return 'Combo chưa đến ngày mở bán.';if(f.dailyHours&&/^([01]\d|2[0-3]):[0-5]\d\s*[-–]\s*([01]\d|2[0-3]):[0-5]\d$/.test(f.dailyHours)){const [a,b]=f.dailyHours.split(/\s*[-–]\s*/).map(t=>{const [h,m]=t.split(':').map(Number);return h*60+m;});const d=new Date(now.getTime()+7*3600000),m=d.getUTCHours()*60+d.getUTCMinutes();if(!(a<=b?m>=a&&m<=b:m>=a||m<=b))return 'Hiện ngoài khung giờ mở bán.';}return '';});
function addComponent(){const p=eligible.value.find(p=>!form.value.items.some(i=>i.productId===p.id));if(p)form.value.items.push({productId:p.id,qty:1,discountPct:0});}
async function saveComboForm(){
 if(validationMessage.value||saving.value||confirmOpen.value)return;
 if(availablePreview.value===0||scheduleWarning.value){if(!await askConfirm('Combo chưa thể bán ngay', (stockWarning.value||scheduleWarning.value||'Đã hết giới hạn suất')+'. Bạn vẫn muốn lưu cấu hình?', 'amber'))return;}
 if(saving.value||validationMessage.value)return;
 saving.value=true;formError.value='';
 const payload={...form.value,comboPrice:comboTotal.value,name:form.value.name.trim(),desc:form.value.desc.trim(),startDate:form.value.startDate?form.value.startDate+'T00:00:00+07:00':'',endDate:form.value.endDate?form.value.endDate+'T23:59:59+07:00':'',dailyHours:form.value.dailyHours.trim()};
 try{
   if(editing.value&&selectedCombo.value?.id){
     await s.updateCombo(selectedCombo.value.id,{name:payload.name,desc:payload.desc,comboPrice:payload.comboPrice,quantityLimit:payload.quantityLimit,startDate:payload.startDate,endDate:payload.endDate,dailyHours:payload.dailyHours,items:payload.items});
     showToast('Đã cập nhật combo','neon');
   }else{
     const {code: _code,...createPayload}=payload;
     const saved=await s.saveCombo({...createPayload,startDate:payload.startDate||undefined,endDate:payload.endDate||undefined,dailyHours:payload.dailyHours||undefined,status:'active'});
     showToast(saved.availableSets>0?'Đã tạo '+saved.code+' · '+saved.availableSets+' suất khả dụng':'Đã lưu combo nhưng chưa thể bán: '+comboStatusLabel(saved),saved.availableSets>0?'neon':'amber');
   }
   closePanel();
 }catch(e){formError.value=String(e);showToast('Không lưu được combo','coral');}
 finally{saving.value=false;}
}

const scopedCombos = computed(() => {
  return combos.value.filter((c) => {
    if (!inPeriod(c.createdAt,quickPeriod.value)) return false;
    if (!matchesAdminSearch(headerSearch.value, c.code, c.name, c.status, comboStatusLabel(c), c.desc, c.itemsResolved?.map((item) => `${item.sku} ${item.name}`), c.items.map((item) => item.productId))) return false;
    return true;
  });
});
const statusCounts = computed(()=>{const counts={all:scopedCombos.value.length,active:0,scheduled:0,paused:0,unavailable:0};for(const c of scopedCombos.value)counts[comboFilterKey(c)]++;return counts;});
const filteredCombos=computed(()=>scopedCombos.value.filter(c=>filterStatus.value==='all'||comboFilterKey(c)===filterStatus.value));
const badgeLabel = computed(() => `${filteredCombos.value.length} / ${scopedCombos.value.length} COMBO`);

const emptyCombo: Combo = {
  id: '',
  code: '',
  name: '',
  desc: '',
  status: 'active',
  quantityLimit: 0,
  quantitySold: 0,
  quantityRemaining: 0,
  startDate: '',
  endDate: '',
  dailyHours: '',
  comboPrice: 0,
  discountPct: 0,
  savePct: 0,
  isActive: true,
  createdAt: '',
  items: [],
  itemsResolved: [],
  totalRetail: 0,
  totalDiscount: 0,
  availableSets: 0,
};

const refreshing = ref(false);
async function load() {
  if (refreshing.value) return;
  refreshing.value = true;
  try {
    await Promise.all([s.loadCombos(), s.load()]);
  } catch {
    // comboError already set by store
  } finally {
    loaded.value = true;
    refreshing.value = false;
  }
}

function syncHeaderActions() {
  setHeaderActions([
    {
      type: 'period-group',
      label: 'Khoảng thời gian',
      periods: [
        { label: 'Hôm nay', value: 'today' },
        { label: '7 ngày', value: 'week' },
        { label: 'Tháng này', value: 'month' },
      ],
      activeValue: quickPeriod.value,
      onChange: (value) => { quickPeriod.value = value as PeriodKey; },
    },
    {
      type: 'button',
      label: refreshing.value ? 'Đang tải…' : '↻ Làm mới',
      variant: 'filter',
      onClick: () => { void load(); },
    },
    {
      type: 'button',
      label: '+ Tạo Combo',
      variant: 'primary',
      onClick: () => openDetail(emptyCombo),
    },
  ]);
}
watch([quickPeriod, refreshing], syncHeaderActions, { flush: 'sync' });
syncHeaderActions();

function formatTimeRange(c: Combo): string {
  const parts: string[] = [];
  if (c.startDate) parts.push(new Date(c.startDate).toLocaleDateString('vi-VN'));
  if (c.endDate) parts.push('→ ' + new Date(c.endDate).toLocaleDateString('vi-VN'));
  if (c.dailyHours) parts.push(c.dailyHours);
  return parts.length ? parts.join(' ') : '—';
}

function dateInput(value?: string) {
  if(!value)return '';
  const d=new Date(value);
  if(!Number.isFinite(d.getTime()))return '';
  return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
}
function openDetail(c: Combo | null) {
  selectedCombo.value = c ?? emptyCombo;
  editing.value=false;
  if(!selectedCombo.value.id){form.value={code:'',name:'',desc:'',quantityLimit:0,startDate:'',endDate:'',dailyHours:'',items:[]};formError.value='';addComponent();addComponent();}
  panelOpen.value = true;
}
function openEdit(c: Combo) {
  selectedCombo.value=c;
  editing.value=true;
  formError.value='';
  form.value={
    code:c.code,
    name:c.name,
    desc:c.desc??'',
    quantityLimit:c.quantityLimit??0,
    startDate:dateInput(c.startDate),
    endDate:dateInput(c.endDate),
    dailyHours:c.dailyHours??'',
    items:(c.items??[]).map(i=>({productId:i.productId,qty:i.qty,discountPct:i.discountPct??0})),
  };
  panelOpen.value=true;
}

function closePanel() {
  panelOpen.value = false;
  selectedCombo.value = null;
  editing.value = false;
}

async function toggleCombo(c: Combo) {
  if(saving.value||confirmOpen.value)return;
  saving.value=true;
  const opening=!c.isActive||c.status==='paused';
  try{const updated=await s.updateCombo(c.id,{isActive:true,status:opening?'active':'paused'});if(selectedCombo.value?.id===updated.id)selectedCombo.value=updated;showToast(opening?(comboFilterKey(updated)==='active'?'Đã mở bán combo':'Đã bật combo · '+comboStatusLabel(updated)):'Đã tắt combo',opening&&comboFilterKey(updated)!=='active'?'amber':'neon');}catch{showToast('Không cập nhật được combo','coral');}finally{saving.value=false;}
}

async function removeCombo(c: Combo) {
  if (saving.value || !await askConfirm('Xác nhận xóa combo', `Xóa combo ${c.code} khỏi danh sách?`) || saving.value) return;
  saving.value=true;
  try { await s.removeCombo(c.id); showToast('Đã xoá combo', 'neon'); } catch { showToast('Không thể xóa combo. Vui lòng thử lại.', 'coral'); } finally { saving.value=false; }
}

onMounted(async()=>{await load();if(route.query.create==='1'&&!comboError.value)openDetail(emptyCombo);});
onUnmounted(clearHeaderActions);
</script>
<template>


  <div v-if="comboError" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><PosError :message="comboError" tone="coral" /><button type="button" class="act-btn" @click="load">↻ Thử tải lại</button></div>

  <PosSkeleton v-if="!loaded && !comboError" :lines="2" :blocks="1" />

  <div v-if="loaded && !comboError" class="pos-workspace pos-combos-workspace">
    <PosAlertBar message="Logic Combo: Suất khả dụng = MIN(Tồn kho từng SKU / Số lượng trong gói) • Tự khóa khi bất kỳ SKU thành phần nào hết hàng" tone="amber" />

    <section class="pos-kpis" aria-label="Chỉ số gói Combo">
      <div class="receipt-ticket" style="cursor:default">
        <div class="kpi-code mono"><span>COM_01 // LIVE</span><span>POS_01</span></div>
        <p class="kpi-label">Tổng gói Combo</p>
        <div class="kpi-val mono">{{ comboCount }} gói</div>
        <div class="kpi-foot"><span class="tag-pos tag-pos--neon">MỞ BÁN</span></div>
      </div>
      <div class="receipt-ticket receipt-ticket--amber" style="cursor:default">
        <div class="kpi-code mono"><span>COM_02 // SETS</span><span style="color:var(--amber);">SUẤT</span></div>
        <p class="kpi-label">Tổng suất Combo khả dụng</p>
        <div class="kpi-val mono">{{ comboSets }} suất</div>
        <div class="kpi-foot"><span class="tag-pos tag-pos--amber">TỪNG SKU</span></div>
      </div>
      <div class="receipt-ticket" style="cursor:default">
        <div class="kpi-code mono"><span>COM_03 // SAVED</span><span>80MM</span></div>
        <p class="kpi-label">Tổng giảm giá cấu hình (mỗi gói)</p>
        <div class="kpi-val mono">{{ money(comboSavings) }}</div>
        <div class="kpi-foot"><span class="tag-pos tag-pos--sky">PHÂN BỔ TỪNG MÓN</span></div>
      </div>
    </section>

    <section class="receipt-ticket receipt-ticket--amber receipt-ticket--fit pos-combo-list">
      <PosPanelHead title="Danh sách gói combo sản phẩm" subtitle="Gộp nhiều SKU thành gói Combo • Phân bổ tiền giảm từng món • Khung giờ Available &amp; Tồn kho khả dụng" :tag-label="badgeLabel" tagTone="amber" />
      <div class="filter-toolbar">
        <div class="pos-mini-tabs">
          <button type="button" class="pos-mini-tab" :class="{ active: filterStatus === 'all' }" @click="filterStatus = 'all'">Tất cả (<span>{{ statusCounts.all }}</span>)</button>
          <button type="button" class="pos-mini-tab" :class="{ active: filterStatus === 'active' }" @click="filterStatus = 'active'">Đang mở bán (<span>{{ statusCounts.active }}</span>)</button>
          <button type="button" class="pos-mini-tab" :class="{ active: filterStatus === 'scheduled' }" @click="filterStatus = 'scheduled'">Theo khung giờ (<span>{{ statusCounts.scheduled }}</span>)</button>
          <button type="button" class="pos-mini-tab" :class="{ active: filterStatus === 'paused' }" @click="filterStatus = 'paused'">Tạm ngừng (<span>{{ statusCounts.paused }}</span>)</button>
          <button type="button" class="pos-mini-tab" :class="{ active: filterStatus === 'unavailable' }" @click="filterStatus = 'unavailable'">Chưa khả dụng (<span>{{ statusCounts.unavailable }}</span>)</button>
        </div>
      </div>

      <div class="pos-table-wrap" style="overflow-x: auto">
        <table class="pos-table">
          <thead style="position: sticky; top: 0">
            <tr>
              <th>Mã Combo</th>
              <th>Tên gói &amp; Thành phần SKU</th>
              <th>Giá lẻ → Giá Combo</th>
              <th>Thời gian Available</th>
              <th>Suất khả dụng</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in filteredCombos" :key="c.id">
              <td class="mono" style="color:var(--neon);font-weight:800;">{{ c.code }}</td>
              <td>
                <div style="font-weight:700;color:var(--text-ink);">{{ c.name }}</div>
                <div class="mono" style="font-size:var(--fs-2xs);color:var(--text-dim);">{{ (c.itemsResolved ?? []).map((i: any) => i.name).join(' + ') || '—' }}</div>
                <div class="combo-product-art-row" v-if="(c.itemsResolved ?? []).some((i: any) => comboItemImage(i))">
                  <img v-for="(item, idx) in (c.itemsResolved ?? []).filter((i: any) => comboItemImage(i)).slice(0,4)" :key="idx" :src="comboItemImage(item)" :alt="item.name" loading="lazy" />
                </div>
              </td>
              <td>
                <div class="mono" style="font-weight:800;color:var(--text-ink);">{{ money(c.comboPrice) }}</div>
                <div v-if="c.totalRetail" class="mono" style="font-size:var(--fs-2xs);color:var(--text-dim);text-decoration:line-through;">{{ money(c.totalRetail) }}</div>
              </td>
              <td class="mono" style="font-size:var(--fs-2xs);color:var(--text-sub);">{{ formatTimeRange(c) }}</td>
              <td class="mono" style="font-weight:800;color:var(--text-ink);">{{ c.availableSets }} suất</td>
              <td>
                <PosStatusTag :label="comboStatusLabel(c)" :tone="comboFilterKey(c)==='active' ? 'neon' : comboFilterKey(c)==='scheduled' ? 'amber' : 'coral'" />
              </td>
              <td>
                <div class="act-group">
                  <button type="button" class="act-btn act-btn--go" :disabled="saving" @click="openDetail(c)">Xem chi tiết</button>
                  <button type="button" class="act-btn" :disabled="saving" @click="openEdit(c)">Sửa</button>
                  <button type="button" class="act-btn" :disabled="saving" @click="toggleCombo(c)">{{ c.isActive&&c.status!=='paused' ? 'Tắt bán' : 'Mở bán' }}</button>
                  <button type="button" class="act-btn act-btn--coral" :disabled="saving" @click="removeCombo(c)">Xoá</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="mobile-cards-list" v-if="filteredCombos.length === 0">
        <div class="m-order-card">
          <div class="m-order-top">
            <span class="mono" style="font-weight:800;color:var(--text-ink);">Chưa có combo</span>
            <span class="tag-pos tag-pos--sky">TRỐNG</span>
          </div>
          <div style="font-size:var(--fs-xs);color:var(--text-dim);">Tạo gói Combo đầu tiên từ danh mục sản phẩm.</div>
          <div class="m-order-foot">
            <span class="mono" style="font-weight:800;color:var(--neon);">0 suất</span>
            
          </div>
        </div>
      </div>
      <div class="mobile-cards-list" v-else>
        <div v-for="c in filteredCombos" :key="c.id" class="m-order-card">
          <div class="m-order-top">
            <span class="mono" style="font-weight:800;color:var(--text-ink);">{{ c.code }} • {{ c.name }}</span>
            <PosStatusTag :label="comboStatusLabel(c)" :tone="comboFilterKey(c)==='active' ? 'neon' : comboFilterKey(c)==='scheduled' ? 'amber' : 'coral'" size="sm" />
          </div>
          <div style="font-size:var(--fs-xs);color:var(--text-dim);">{{ (c.itemsResolved ?? []).length }} SKU • {{ money(c.comboPrice) }}</div>
          <div class="m-order-foot">
            <span class="mono" style="font-weight:800;color:var(--neon);">{{ c.availableSets }} suất • tiết kiệm {{ money(c.totalDiscount ?? 0) }} / gói</span>
            <button type="button" class="act-btn act-btn--go" :disabled="saving" @click="openDetail(c)">Chi tiết</button>
            <button type="button" class="act-btn" :disabled="saving" @click="openEdit(c)">Sửa</button>
            <button type="button" class="act-btn" :disabled="saving" @click="toggleCombo(c)">{{ c.isActive&&c.status!=='paused' ? 'Tắt bán' : 'Mở bán' }}</button>
            <button type="button" class="act-btn act-btn--coral" :disabled="saving" @click="removeCombo(c)">Xoá</button>
          </div>
        </div>
      </div>

      <div class="table-foot-summary">
        <span>Suất Combo khả dụng = MIN(Tồn kho từng SKU / Số lượng trong Combo) • Giá từng món theo % giảm đã cấu hình</span>
        <span style="color:var(--amber);">TIẾT KIỆM QUA COMBO: <b>{{ money(comboSavings) }}</b></span>
      </div>
    </section>

    <PosRightPanel v-model:is-open="panelOpen" :busy="saving" :title="editing ? 'SỬA COMBO' : selectedCombo?.id ? 'CHI TIẾT COMBO' : 'TẠO COMBO'" tone="amber" width="820px" max-width="96vw">
      <template #body>
        <form v-if="selectedCombo&&(!selectedCombo.id||editing)" id="combo-create-form" class="combo-create-form" @submit.prevent="saveComboForm">
          <section class="combo-form-section">
            <div class="combo-form-section-head">
              <span class="combo-form-step">01</span>
              <div><h4>Thông tin Combo</h4><p>Định danh và mô tả gói bán</p></div>
            </div>
            <div class="combo-form-grid">
              <label v-if="editing" class="combo-form-field">Mã Combo
                <input :value="form.code" readonly class="pos-input" />
                <small v-if="editing">Mã Combo được giữ nguyên sau khi tạo</small>
              </label>
              <label class="combo-form-field" :class="{'combo-form-field--full':!editing}">Tên Combo
                <input v-model="form.name" required maxlength="200" class="pos-input" placeholder="Nhập tên Combo" />
              </label>
              <label class="combo-form-field combo-form-field--full">Mô tả
                <textarea v-model="form.desc" maxlength="500" class="pos-input combo-form-textarea" rows="2" placeholder="Mô tả ngắn về Combo (không bắt buộc)"></textarea>
              </label>
            </div>
          </section>

          <section class="combo-form-section">
            <div class="combo-form-section-head">
              <span class="combo-form-step">02</span>
              <div><h4>Sản phẩm thành phần</h4><p>Chọn SKU, số lượng và mức giảm riêng cho từng sản phẩm</p></div>
            </div>
            <div class="combo-form-items">
              <div v-for="(item,idx) in form.items" :key="idx" class="combo-create-row">
                <label class="combo-form-field combo-form-product">Sản phẩm {{idx+1}}
                  <select v-model="item.productId" class="pos-input" :aria-label="'Sản phẩm '+(idx+1)">
                    <option value="" disabled>Chọn sản phẩm</option>
                    <option v-for="p in eligible" :key="p.id" :value="p.id" :disabled="form.items.some((i,j)=>j!==idx&&i.productId===p.id)">{{p.name}} · tồn {{p.stock}}</option>
                  </select>
                </label>
                <label class="combo-form-field combo-form-qty">Số lượng
                  <input v-model.number="item.qty" type="number" min="1" max="99" class="pos-input" :aria-label="'Số lượng '+(idx+1)" />
                </label>
                <label class="combo-form-field combo-form-discount">Giảm giá (%)
                  <input v-model.number="item.discountPct" type="number" min="0" max="100" class="pos-input" :aria-label="'Phần trăm giảm '+(idx+1)" />
                </label>
                <button type="button" class="combo-remove-item" :aria-label="'Xóa dòng '+(idx+1)" :disabled="form.items.length<=1" @click="form.items.splice(idx,1)">×</button>
              </div>
            </div>
            <button type="button" class="combo-add-item" :disabled="form.items.length>=eligible.length" @click="addComponent">+ Thêm sản phẩm thành phần</button>
            <div aria-live="polite"><PosAlertBar :message="stockWarning ? 'Thiếu tồn kho: '+stockWarning+' — nhập kho hoặc giảm số lượng mỗi gói.' : 'Tồn kho dự kiến: '+stockSets+' suất'" :tone="stockWarning?'coral':'neon'" /></div>
            <div class="combo-price-summary">
              <div><span>Giá bán lẻ</span><b>{{money(retail)}}</b></div>
              <div><span>Giá Combo sau giảm</span><b class="combo-price-total">{{money(comboTotal)}}</b></div>
              <div><span>Khách tiết kiệm</span><b class="combo-price-saving">{{money(retail-comboTotal)}}</b></div>
              <div><span>Tổng giá vốn</span><b>{{comboTotalCost===null?'Chưa đủ giá vốn':money(comboTotalCost)}}</b></div>
              <div><span>Lãi gộp ước tính / suất</span><b :style="comboEstimatedProfit!==null&&comboEstimatedProfit<=0?'color:var(--coral)':'color:var(--neon)'">{{comboEstimatedProfit===null?'—':money(comboEstimatedProfit)}}</b></div>
            </div>
            <PosAlertBar v-if="comboEstimatedProfit!==null&&comboEstimatedProfit<=0" tone="coral" message="Cảnh báo bán lỗ: Giá Combo đang thấp hơn hoặc bằng tổng giá vốn thành phần." />
          </section>

          <section class="combo-form-section">
            <div class="combo-form-section-head">
              <span class="combo-form-step">03</span>
              <div><h4>Điều kiện áp dụng</h4><p>Thiết lập số suất và thời gian bán Combo</p></div>
            </div>
            <div class="combo-form-grid">
              <label class="combo-form-field">Giới hạn suất
                <input v-model.number="form.quantityLimit" required type="number" min="0" class="pos-input" />
                <small>Nhập 0 nếu không giới hạn số lượng</small>
              </label>
              <label class="combo-form-field">Khung giờ bán (tùy chọn)
                <input v-model="form.dailyHours" placeholder="08:00 – 17:30" class="pos-input" />
              </label>
              <label class="combo-form-field">Ngày bắt đầu
                <input v-model="form.startDate" type="date" class="pos-input" />
              </label>
              <label class="combo-form-field">Ngày kết thúc
                <input v-model="form.endDate" type="date" class="pos-input" />
              </label>
            </div>
          </section>
          <div aria-live="polite"><PosAlertBar v-if="validationMessage" :message="validationMessage" tone="coral" /><PosAlertBar v-else :message="'Suất dự kiến: '+availablePreview+(scheduleWarning?' · '+scheduleWarning:availablePreview===0?' · Chưa thể bán ngay':'')" :tone="availablePreview===0||scheduleWarning?'amber':'neon'" /></div>
          <p v-if="formError" class="combo-form-error" role="alert">{{formError}}</p>
        </form>        <div v-else-if="selectedCombo" class="pos-panel-body-inner">
          <div class="pos-modal-kv">
            <span>Mã combo</span><b class="mono">{{ selectedCombo.code }}</b>
          </div>
          <div class="pos-modal-kv">
            <span>Tên gói</span><b>{{ selectedCombo.name }}</b>
          </div>
          <div class="pos-modal-kv">
            <span>Giá lẻ tổng</span><b class="mono">{{ money(selectedCombo.totalRetail ?? 0) }}</b>
          </div>
          <div class="pos-modal-kv">
            <span>Giá Combo</span><b class="mono">{{ money(selectedCombo.comboPrice) }}</b>
          </div>
          <div class="pos-modal-kv">
            <span>Tiết kiệm/gói</span><b class="mono">{{ money(selectedCombo.totalDiscount ?? 0) }}</b>
          </div>
          <div class="pos-modal-kv">
            <span>Giới hạn suất</span><b class="mono">{{ selectedCombo.quantityLimit > 0 ? selectedCombo.quantityLimit + ' gói' : 'Không giới hạn' }}</b>
          </div>
          <div class="pos-modal-kv">
            <span>Đã bán</span><b class="mono">{{ selectedCombo.quantitySold }} gói</b>
          </div>
          <div class="pos-modal-kv">
            <span>Còn lại</span><b class="mono">{{ selectedCombo.availableSets }} suất</b>
          </div>
          <div class="pos-modal-kv">
            <span>Khung giờ</span><b>{{ selectedCombo.dailyHours || '—' }}</b>
          </div>
          <div class="pos-modal-kv">
            <span>Thời gian</span><b>{{ formatTimeRange(selectedCombo) }}</b>
          </div>
          <div class="pos-modal-kv">
            <span>Thành phần</span>
            <div class="combo-detail-components" style="margin-top:8px;">
              <div v-for="(it, idx) in (selectedCombo.itemsResolved ?? [])" :key="idx" class="combo-detail-component">
                <img v-if="comboItemImage(it)" :src="comboItemImage(it)" :alt="it.name" loading="lazy" />
                <span class="combo-item-chip">{{ it.name }} ×{{ it.qty }} · giảm {{ it.discountPct ?? 'theo cơ chế cũ' }}{{ it.discountPct !== null && it.discountPct !== undefined ? '%' : '' }}</span>
              </div>
            </div>
          </div>
        </div>
      </template>
      <template #foot>
        <button type="button" class="pos-btn" @click="closePanel">Đóng</button>
        <button v-if="selectedCombo&&(!selectedCombo.id||editing)" type="submit" form="combo-create-form" class="pos-btn pos-btn--neon" :disabled="!!validationMessage||saving||confirmOpen">{{saving?'Đang lưu…':editing?'Lưu thay đổi':availablePreview===0||scheduleWarning?'Lưu cấu hình':'Lưu & mở bán'}}</button>
        <button v-if="selectedCombo?.id&&!editing" type="button" class="pos-btn pos-btn--neon" @click="openEdit(selectedCombo)">Sửa Combo</button>
      </template>
    </PosRightPanel>
  </div>
<Teleport to="body"><PosModalSheet :is-open="confirmOpen" :title="confirmTitle" :tone="confirmTone" @update:is-open="finishConfirm(false)" @confirm="finishConfirm(true)"><template #body><p class="pos-confirm-desc">{{confirmMessage}}</p></template></PosModalSheet></Teleport>
</template>

<style scoped>
.combo-create-form{display:grid;gap:12px;padding:12px;min-width:0}.combo-create-form label{display:grid;gap:4px}.combo-create-row{display:grid;grid-template-columns:minmax(0,1fr) 58px 94px auto;gap:6px;align-items:center}.combo-discount-field{display:grid;gap:3px;font-size:11px;color:var(--text-sub)}.combo-create-form .pos-input{width:100%;min-width:0;box-sizing:border-box}

.pos-workspace {
  width: 100%;
  flex: 1;
  padding: 20px 24px 32px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.pos-head-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}
.pos-head-row h1 {
  margin: 0;
  font-size: var(--fs-lg);
  font-weight: 800;
  letter-spacing: -0.015em;
  color: var(--text-ink);
}
.pos-head-row p {
  margin: 2px 0 0;
  font-size: var(--fs-sm);
  font-weight: 600;
  color: var(--text-sub);
}
.pos-header-search {
  position: relative;
  flex: 1 1 260px;
  min-width: 220px;
  max-width: 360px;
}
.pos-header-search svg {
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  width: 15px;
  height: 15px;
  color: var(--text-dim);
  pointer-events: none;
}
.pos-search {
  width: 100%;
  height: 36px;
  background: var(--surface-pos);
  border: 1.5px solid var(--line-crisp);
  border-radius: 9px;
  padding: 0 38px 0 35px;
  color: var(--text-ink);
  font-family: var(--font-sans);
  font-size: var(--fs-xs);
  font-weight: 600;
  outline: none;
}
.pos-search:focus {
  border-color: var(--neon);
}
.pos-kbd {
  position: absolute;
  right: 9px;
  top: 50%;
  transform: translateY(-50%);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 5px;
  background: var(--surface-pill);
  color: var(--text-sub);
  border: 1px dashed var(--line-bright);
  pointer-events: none;
}
.pos-period-group {
  display: inline-flex;
  background: var(--surface-pos);
  border: 1.5px dashed var(--line-bright);
  border-radius: 9px;
  padding: 3px;
  gap: 3px;
}
.filter-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}
.pos-mini-tabs {
  display: inline-flex;
  background: var(--bg-pos);
  border: 1.5px dashed var(--line-crisp);
  border-radius: 8px;
  padding: 3px;
  gap: 3px;
  flex-wrap: wrap;
}
.combo-item-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  padding: 2px 7px;
  margin: 2px 4px 2px 0;
  border-radius: 5px;
  background: var(--surface-elev);
  border: 1px dashed var(--line-bright);
  color: var(--text-sub);
}
.pos-panel-body-inner {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.pos-modal-kv {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 7px 0;
  border-bottom: 1px dashed var(--line-crisp);
  font-size: var(--fs-sm);
}
.pos-modal-kv span {
  color: var(--text-dim);
}
.pos-modal-kv b {
  color: var(--text-ink);
  text-align: right;
}
.table-foot-summary {
  margin-top: auto;
  padding-top: 12px;
  border-top: 1.5px dashed var(--line-crisp);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  color: var(--text-dim);
  flex-wrap: wrap;
}
.m-order-card {
  background: var(--surface-elev);
  border-top: 1.5px dashed var(--line-bright);
  border-right: 1.5px dashed var(--line-bright);
  border-bottom: 1.5px dashed var(--line-bright);
  border-left: 4px solid var(--neon);
  border-radius: 10px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.m-order-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}
.m-order-top > span:first-child {
  min-width: 0;
  overflow-wrap: anywhere;
}
.m-order-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px dashed var(--line-crisp);
}
.m-order-foot > span {
  flex: 1 0 100%;
  min-width: 0;
}
.m-order-foot > .act-btn {
  flex: 1 1 calc(50% - 8px);
  min-width: 0;
  min-height: 44px;
  justify-content: center;
}
.receipt-ticket {
  padding: 16px 18px;
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.08s !important;
    animation-delay: 0s !important;
    transition-duration: 0.08s !important;
    transition-delay: 0s !important;
  }
}
.combo-product-art-row { display:flex; gap:4px; margin-top:5px; }
.combo-product-art-row img { width:24px; height:24px; border-radius:5px; object-fit:contain; background:var(--surface-2); }
.combo-detail-components { display:flex; flex-wrap:wrap; gap:8px; }
.combo-detail-component { display:flex; align-items:center; gap:5px; min-width:0; }
.combo-detail-component img { width:36px; height:36px; border-radius:7px; object-fit:contain; background:var(--surface-2); }
</style>

<style scoped>
/* Combos sits inside AdminShell padding: use one spacing system, not nested gutters. */
.pos-workspace {
  width: 100%;
  min-width: 0;
  padding: 0;
  gap: 16px;
}
.pos-workspace > .pos-head-row,
.pos-workspace > .filter-toolbar,
.pos-workspace > .pos-kpis,
.pos-workspace > .receipt-ticket {
  margin: 0;
}
.pos-workspace > .pos-head-row { gap: 16px; }
.pos-workspace > .filter-toolbar { justify-content: flex-start; }
.pos-workspace > .pos-kpis { gap: 12px; }
.pos-workspace > .receipt-ticket { min-width: 0; }
@media (max-width: 860px) {
  .pos-workspace { gap: 14px; }
  .pos-workspace > .pos-head-row { align-items: stretch; }
}
@media (max-width: 560px) {
  .pos-workspace { gap: 12px; }
}
</style>


<style scoped>
/* The combo route uses the remaining viewport height; only the list data scrolls. */
:global(.pos-content:has(.pos-combos-workspace)) {
  min-height: 0;
  overflow: hidden;
}
:global(.pos-content:has(.pos-combos-workspace) .pos-route-frame) {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
  width: 100%;
  overflow: hidden;
}
.pos-combos-workspace {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}
.pos-combo-list {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}
.pos-combo-list > .pos-table-wrap {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto !important;
  overscroll-behavior: contain;
  scrollbar-width: auto;
  scrollbar-color: var(--line-bright) var(--surface-pos);
}
.pos-combo-list > .pos-table-wrap::-webkit-scrollbar,
.pos-combo-list > .mobile-cards-list::-webkit-scrollbar { width: 10px; }
.pos-combo-list > .pos-table-wrap::-webkit-scrollbar-thumb,
.pos-combo-list > .mobile-cards-list::-webkit-scrollbar-thumb {
  background: var(--line-bright);
  border: 2px solid var(--surface-pos);
  border-radius: 8px;
}
.pos-combo-list > .mobile-cards-list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.pos-combo-list > .table-foot-summary {
  flex: 0 0 auto;
}
@media (max-width: 860px) {
  :global(.pos-content:has(.pos-combos-workspace)) {
    overflow: visible;
    flex: 0 0 auto;
    padding-bottom: calc(var(--bottom-nav-h) + env(safe-area-inset-bottom, 0px) + 20px);
  }
  :global(.pos-content:has(.pos-combos-workspace) .pos-route-frame) {
    overflow: visible;
    flex: 0 0 auto;
  }
  .pos-combos-workspace,
  .pos-combo-list,
  .pos-combo-list > .mobile-cards-list {
    overflow: visible;
    flex: 0 0 auto;
    min-height: 0;
  }
  .pos-combo-list > .mobile-cards-list { padding-bottom: 4px; }
}

/* Combo create/update drawer form — consistent POS control system. */
.combo-create-form {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
  padding: 2px 2px 12px;
  color: var(--text-ink);
}
.combo-form-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  padding: 14px;
  background: var(--surface-elev);
  border: 1px solid var(--line-crisp);
  border-left: 3px solid var(--amber);
  border-radius: var(--radius-lg);
}
.combo-form-section-head {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding-bottom: 10px;
  border-bottom: 1px dashed var(--line-crisp);
}
.combo-form-step {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 28px;
  width: 28px;
  height: 28px;
  border: 1px solid var(--line-amber);
  border-radius: var(--radius-sm);
  background: var(--amber-soft);
  color: var(--amber);
  font: 800 var(--fs-xs)/1 var(--font-mono);
}
.combo-form-section-head h4 {
  margin: 0;
  color: var(--text-ink);
  font-size: var(--fs-sm);
  font-weight: 800;
}
.combo-form-section-head p {
  margin: 3px 0 0;
  color: var(--text-dim);
  font-size: var(--fs-2xs);
  line-height: 1.45;
}
.combo-form-grid {
  display: grid;
  grid-template-columns: repeat(2,minmax(0,1fr));
  gap: 12px;
  min-width: 0;
}
.combo-form-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  color: var(--text-sub);
  font-size: var(--fs-xs);
  font-weight: 700;
}
.combo-form-field--full { grid-column: 1 / -1; }
.combo-form-field small {
  color: var(--text-dim);
  font-size: var(--fs-2xs);
  font-weight: 500;
}
.combo-create-form .pos-input {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 40px;
  padding: 9px 11px;
  appearance: none;
  border: 1px solid var(--line-bright);
  border-radius: var(--radius-md);
  background-color: var(--bg-pos);
  color: var(--text-ink);
  font: 600 var(--fs-sm)/1.35 var(--font-sans);
  color-scheme: dark;
  transition: border-color .14s ease, box-shadow .14s ease, background .14s ease;
}
.combo-create-form select.pos-input {
  padding-right: 30px;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none' stroke='%23aeb8c8' stroke-width='1.5'%3E%3Cpath d='m2 4 4 4 4-4'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 10px center;
}
.combo-create-form select option { background: var(--surface-pos); color: var(--text-ink); }
.combo-create-form .pos-input::placeholder { color: var(--text-dim); opacity: 1; }
.combo-create-form .pos-input:focus {
  outline: none;
  border-color: var(--amber);
  box-shadow: 0 0 0 3px var(--amber-soft);
}
.combo-create-form .pos-input:read-only {
  opacity: .7;
  cursor: not-allowed;
}
.combo-form-textarea { resize: vertical; min-height: 68px; }
.combo-form-items { display: flex; flex-direction: column; gap: 10px; }
.combo-create-row {
  display: grid;
  grid-template-columns: minmax(0,1fr) 82px 96px 34px;
  align-items: end;
  gap: 8px;
  padding: 10px;
  background: var(--bg-pos);
  border: 1px dashed var(--line-crisp);
  border-radius: var(--radius-md);
}
.combo-form-product { min-width: 0; }
.combo-form-qty,.combo-form-discount { min-width: 0; }
.combo-remove-item {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 40px;
  border: 1px solid var(--line-coral-border);
  border-radius: var(--radius-md);
  background: var(--coral-soft);
  color: var(--coral);
  font-size: 20px;
  cursor: pointer;
}
.combo-remove-item:disabled { opacity: .35; cursor: not-allowed; }
.combo-add-item {
  align-self: flex-start;
  min-height: 38px;
  padding: 8px 12px;
  border: 1px dashed var(--line-amber);
  border-radius: var(--radius-md);
  background: var(--amber-soft);
  color: var(--amber);
  font: 700 var(--fs-xs) var(--font-mono);
  cursor: pointer;
}
.combo-add-item:disabled { opacity: .4; cursor: not-allowed; }
.combo-price-summary {
  display: grid;
  grid-template-columns: repeat(3,minmax(0,1fr));
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--line-amber);
  border-radius: var(--radius-md);
  background: var(--amber-soft);
}
.combo-price-summary > div { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.combo-price-summary span { color: var(--text-sub); font-size: var(--fs-2xs); }
.combo-price-summary b { color: var(--text-ink); font: 800 var(--fs-sm) var(--font-mono); overflow-wrap: anywhere; }
.combo-price-summary .combo-price-total { color: var(--amber); }
.combo-price-summary .combo-price-saving { color: var(--neon); }
.combo-form-error {
  margin: 0;
  padding: 10px 12px;
  border: 1px solid var(--line-coral-border);
  border-left: 3px solid var(--coral);
  border-radius: var(--radius-md);
  background: var(--coral-soft);
  color: var(--coral);
  font-size: var(--fs-xs);
  overflow-wrap: anywhere;
}
@media (max-width: 560px) {
  .combo-form-section { padding: 11px; }
  .combo-form-grid { grid-template-columns: 1fr; }
  .combo-form-field--full { grid-column: auto; }
  .combo-create-row {
    grid-template-columns: minmax(0,1fr) 74px 84px 32px;
    gap: 6px;
    padding: 8px;
  }
  .combo-create-row .pos-input { padding: 8px 7px; font-size: var(--fs-xs); }
  .combo-price-summary { grid-template-columns: 1fr; }
  .combo-price-summary > div { flex-direction: row; align-items: center; justify-content: space-between; }
}

/* Combo editor uses a wider drawer with a compact, balanced content gutter. */
:global(.pos-panel-body:has(.combo-create-form)) {
  padding: 0 14px;
  gap: 8px;
}
:global(.pos-panel-body:has(.combo-create-form)) .combo-create-form {
  padding: 0 0 14px;
  gap: 14px;
}
.combo-form-section { padding: 12px; }
.combo-form-grid { gap: 10px 12px; }
.combo-create-row {
  grid-template-columns: minmax(0,1fr) 96px 112px 36px;
  gap: 10px;
  padding: 10px 12px;
}
.combo-form-product .pos-input {
  text-overflow: clip;
  white-space: normal;
}
@media (max-width: 860px) {
  :global(.pos-panel-body:has(.combo-create-form)) { padding: 0 10px; }
  .combo-create-row {
    grid-template-columns: minmax(0,1fr) 86px 96px 34px;
    gap: 7px;
    padding: 9px;
  }
}
@media (max-width: 640px) {
  .combo-create-form .pos-input {
    min-height: 44px;
    font-size: 16px;
  }
  .combo-add-item {
    min-height: 44px;
    width: 100%;
    text-align: center;
  }
}
@media (max-width: 560px) {
  :global(.pos-panel-body:has(.combo-create-form)) { padding: 0 8px; }
  .combo-form-section { padding: 10px; }
  .combo-create-row {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 44px;
    gap: 8px;
    padding: 9px;
  }
  .combo-form-product { grid-column: 1 / -1; }
  .combo-remove-item { width: 44px; height: 44px; }
  .combo-create-row .pos-input { min-height: 44px; font-size: 16px; }
}

.pos-combos-workspace > .pos-head-row { display:flex; align-items:center; justify-content:flex-end; flex-wrap:wrap; min-width:0; }
.pos-combos-workspace .pos-header-search { flex:1 1 220px; min-width:0; max-width:420px; }
.pos-combos-workspace .pos-head-actions { display:flex; flex-wrap:wrap; gap:8px; align-items:center; justify-content:flex-end; min-width:0; }
@media(max-width:640px){.pos-combos-workspace .pos-header-search{flex-basis:100%;max-width:none}.pos-combos-workspace .pos-head-actions{width:100%;justify-content:space-between}}
</style>