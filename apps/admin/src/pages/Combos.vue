<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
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
import PosToast from '../components/common/PosToast.vue';
import ReceiptTicket from '../components/common/ReceiptTicket.vue';
import type { Combo } from '../store';

const s = useAdmin();
const route=useRoute();
const { showToast } = useToast();

const combos = computed(() => s.combos);
const comboError = computed(() => s.comboError);
const comboCount = computed(() => combos.value.length);
const comboSets = computed(() => combos.value.reduce((n, c) => n + Math.max(0, c.availableSets ?? 0), 0));
const comboSavings = computed(() => combos.value.reduce((n, c) => n + Math.max(0, c.totalDiscount ?? 0), 0));

const loaded = ref(false);
const filterStatus = ref<'all' | 'active' | 'scheduled' | 'paused'>('all');
const searchQuery = ref('');
const panelOpen = ref(false);
const editing = ref(false);
const selectedCombo = ref<Combo | null>(null);
const saving=ref(false), formError=ref('');
const form=ref({code:'',name:'',desc:'',quantityLimit:0,startDate:'',endDate:'',dailyHours:'',items:[] as {productId:string;qty:number;discountPct:number}[]});
const eligible=computed(()=>s.products.filter(p=>p.active&&p.category!=='combo'));
const retail=computed(()=>form.value.items.reduce((n,i)=>n+(eligible.value.find(p=>p.id===i.productId)?.price??0)*i.qty,0));
const comboTotal=computed(()=>form.value.items.reduce((n,i)=>{const p=eligible.value.find(p=>p.id===i.productId);return n+Math.round((p?.price??0)*i.qty*(100-i.discountPct)/100);},0));
const valid=computed(()=>!!form.value.code.trim()&&!!form.value.name.trim()&&Number.isSafeInteger(comboTotal.value)&&comboTotal.value>0&&Number.isSafeInteger(form.value.quantityLimit)&&form.value.quantityLimit>=0&&(!form.value.startDate||!form.value.endDate||form.value.startDate<=form.value.endDate)&&(!form.value.dailyHours||/^([01]\d|2[0-3]):[0-5]\d\s*[-–]\s*([01]\d|2[0-3]):[0-5]\d$/.test(form.value.dailyHours))&&form.value.items.length>=2&&new Set(form.value.items.map(i=>i.productId)).size===form.value.items.length&&form.value.items.every(i=>eligible.value.some(p=>p.id===i.productId)&&Number.isSafeInteger(i.qty)&&i.qty>=1&&i.qty<=99&&Number.isInteger(i.discountPct)&&i.discountPct>=0&&i.discountPct<=100));
function addComponent(){const p=eligible.value.find(p=>!form.value.items.some(i=>i.productId===p.id));if(p)form.value.items.push({productId:p.id,qty:1,discountPct:0});}
async function saveComboForm(){
 if(!valid.value||saving.value)return;
 saving.value=true;formError.value='';
 const payload={...form.value,comboPrice:comboTotal.value,code:form.value.code.trim().toUpperCase(),name:form.value.name.trim(),desc:form.value.desc.trim(),startDate:form.value.startDate?form.value.startDate+'T00:00:00+07:00':'',endDate:form.value.endDate?form.value.endDate+'T23:59:59+07:00':'',dailyHours:form.value.dailyHours.trim()};
 try{
   if(editing.value&&selectedCombo.value?.id){
     await s.updateCombo(selectedCombo.value.id,{name:payload.name,desc:payload.desc,comboPrice:payload.comboPrice,quantityLimit:payload.quantityLimit,startDate:payload.startDate,endDate:payload.endDate,dailyHours:payload.dailyHours,items:payload.items});
     showToast('Đã cập nhật combo','neon');
   }else{
     await s.saveCombo({...payload,startDate:payload.startDate||undefined,endDate:payload.endDate||undefined,dailyHours:payload.dailyHours||undefined,status:'active'});
     showToast('Đã tạo combo','neon');
   }
   closePanel();
 }catch(e){formError.value=String(e);showToast('Không lưu được combo','coral');}
 finally{saving.value=false;}
}

const filteredCombos = computed(() => {
  return combos.value.filter((c) => {
    if (searchQuery.value) {
      const q = searchQuery.value.toLowerCase();
      if (!c.code?.toLowerCase().includes(q) && !c.name?.toLowerCase().includes(q)) return false;
    }
    if (filterStatus.value === 'active' && (!c.isActive||c.status!=='active')) return false;
    if (filterStatus.value === 'paused' && c.isActive && c.status!=='paused') return false;
    if (filterStatus.value === 'scheduled' && (!c.startDate || !c.endDate)) return false;
    return true;
  });
});
const badgeLabel = computed(() => `${filteredCombos.value.length} / ${comboCount.value} COMBO`);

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

async function load() {
  try {
    await Promise.all([s.loadCombos(),s.load()]);
  } catch {
    // comboError already set by store
  } finally {
    loaded.value = true;
  }
}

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
  const opening=!c.isActive||c.status==='paused';
  try{await s.updateCombo(c.id,{isActive:true,status:opening?'active':'paused'});showToast(opening?'Đã mở bán combo':'Đã tắt combo','neon');}catch{showToast('Không cập nhật được combo','coral');}
}

async function removeCombo(c: Combo) {
  if (!confirm(`Xoá combo ${c.code}?`)) return;
  await s.removeCombo(c.id);
  showToast('Đã xoá combo', 'neon');
}

onMounted(async()=>{await load();if(route.query.create==='1'&&!comboError.value)openDetail(emptyCombo);});
</script>
<template>
  <PosToast />

  <PosError v-if="comboError" :message="comboError" tone="coral" />

  <PosSkeleton v-if="!loaded && !comboError" :lines="2" :blocks="1" />

  <div v-if="loaded && !comboError" class="pos-workspace pos-combos-workspace">
    <div class="pos-head-row">
      <div>
        <h1 style="text-wrap: balance;">DOP&nbsp;Mart • Gói Combo</h1>
        <p>Đóng gói nhiều SKU thành gói Combo bán nhanh tại quầy • Nhập % giảm riêng từng SKU • Hạch toán từng món trên Bill&nbsp;80mm</p>
      </div>
      <div class="pos-header-search">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <input type="text" class="pos-search" v-model="searchQuery" aria-label="Tìm tên combo, mã SKU thành phần…" placeholder="Tìm tên combo, mã SKU thành phần…">
        <span class="pos-kbd">/</span>
      </div>
      <div class="pos-head-actions">
        <div class="pos-period-group">
          <button type="button" class="pos-period-btn active" data-period="today">Hôm nay</button>
          <button type="button" class="pos-period-btn" data-period="week">7 ngày</button>
          <button type="button" class="pos-period-btn" data-period="month">Tháng 12</button>
        </div>
        <button type="button" class="pos-btn pos-btn--amber" @click="openDetail(emptyCombo)">+ Tạo Combo</button>
      </div>
    </div>

    <PosAlertBar message="Logic Combo: Suất khả dụng = MIN(Tồn kho từng SKU / Số lượng trong gói) • Tự khóa khi bất kỳ SKU thành phần nào hết hàng" tone="amber" />
    <div class="filter-toolbar">
        <button type="button" class="act-btn act-btn--go" @click="openDetail(emptyCombo)">Xem bill Combo mẫu</button>
        <button type="button" class="act-btn act-btn--ghost" @click="openDetail(emptyCombo)">Đóng gói Combo mới</button>
    </div>

    <section class="pos-kpis" aria-label="Chỉ số gói Combo">
      <div class="receipt-ticket" style="cursor:default">
        <div class="kpi-code mono"><span>COM_01 // LIVE</span><span>POS_01</span></div>
        <p class="kpi-label">Gói Combo đang mở bán</p>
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
        <p class="kpi-label">Tiết kiệm qua Combo hôm nay</p>
        <div class="kpi-val mono">{{ money(comboSavings) }}</div>
        <div class="kpi-foot"><span class="tag-pos tag-pos--sky">PHÂN BỔ TỪNG MÓN</span></div>
      </div>
    </section>

    <section class="receipt-ticket receipt-ticket--amber receipt-ticket--fit pos-combo-list">
      <PosPanelHead title="[DANH_SACH_GOI_COMBO_SAN_PHAM_POS]" subtitle="Gộp nhiều SKU thành gói Combo • Phân bổ tiền giảm từng món • Khung giờ Available &amp; Tồn kho khả dụng" :tag-label="badgeLabel" tagTone="amber" />
      <div class="filter-toolbar">
        <div class="pos-mini-tabs">
          <button type="button" class="pos-mini-tab" :class="{ active: filterStatus === 'all' }" @click="filterStatus = 'all'">Tất cả (<span>{{ filteredCombos.length }}</span>)</button>
          <button type="button" class="pos-mini-tab" :class="{ active: filterStatus === 'active' }" @click="filterStatus = 'active'">Đang mở bán (<span>{{ filteredCombos.filter(c => c.isActive).length }}</span>)</button>
          <button type="button" class="pos-mini-tab" :class="{ active: filterStatus === 'scheduled' }" @click="filterStatus = 'scheduled'">Theo khung giờ (<span>{{ filteredCombos.filter(c => c.startDate || c.endDate).length }}</span>)</button>
          <button type="button" class="pos-mini-tab" :class="{ active: filterStatus === 'paused' }" @click="filterStatus = 'paused'">Tạm ngừng (<span>{{ filteredCombos.filter(c => !c.isActive).length }}</span>)</button>
        </div>
        <button type="button" class="act-btn act-btn--go" @click="openDetail(emptyCombo)">+ Tạo gói Combo mới</button>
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
              </td>
              <td>
                <div class="mono" style="font-weight:800;color:var(--text-ink);">{{ money(c.comboPrice) }}</div>
                <div v-if="c.totalRetail" class="mono" style="font-size:var(--fs-2xs);color:var(--text-dim);text-decoration:line-through;">{{ money(c.totalRetail) }}</div>
              </td>
              <td class="mono" style="font-size:var(--fs-2xs);color:var(--text-sub);">{{ formatTimeRange(c) }}</td>
              <td class="mono" style="font-weight:800;color:var(--text-ink);">{{ c.availableSets }} suất</td>
              <td>
                <PosStatusTag :label="!c.isActive||c.status==='paused' ? 'Tạm ngừng' : c.availableSets>0 ? 'Còn hàng' : 'Hết hàng'" :tone="c.isActive&&c.status==='active'&&c.availableSets>0 ? 'neon' : 'coral'" />
              </td>
              <td>
                <div class="act-group">
                  <button type="button" class="act-btn act-btn--go" @click="openDetail(c)">Xem chi tiết</button>
                  <button type="button" class="act-btn" @click="openEdit(c)">Sửa</button>
                  <button type="button" class="act-btn" @click="toggleCombo(c)">{{ c.isActive&&c.status!=='paused' ? 'Tắt bán' : 'Mở bán' }}</button>
                  <button type="button" class="act-btn act-btn--coral" @click="removeCombo(c)">Xoá</button>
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
            <button type="button" class="act-btn act-btn--go" @click="openDetail(emptyCombo)">+ Tạo Combo</button>
          </div>
        </div>
      </div>
      <div class="mobile-cards-list" v-else>
        <div v-for="c in filteredCombos" :key="c.id" class="m-order-card">
          <div class="m-order-top">
            <span class="mono" style="font-weight:800;color:var(--text-ink);">{{ c.code }} • {{ c.name }}</span>
            <PosStatusTag :label="!c.isActive||c.status==='paused' ? 'Tạm ngừng' : c.availableSets>0 ? 'Còn hàng' : 'Hết hàng'" :tone="c.isActive&&c.status==='active'&&c.availableSets>0 ? 'neon' : 'coral'" size="sm" />
          </div>
          <div style="font-size:var(--fs-xs);color:var(--text-dim);">{{ (c.itemsResolved ?? []).length }} SKU • {{ money(c.comboPrice) }}</div>
          <div class="m-order-foot">
            <span class="mono" style="font-weight:800;color:var(--neon);">{{ c.availableSets }} suất • tiết kiệm {{ money(c.totalDiscount ?? 0) }} / gói</span>
            <button type="button" class="act-btn act-btn--go" @click="openDetail(c)">Chi tiết</button>
            <button type="button" class="act-btn" @click="openEdit(c)">Sửa</button>
          </div>
        </div>
      </div>

      <div class="table-foot-summary">
        <span>Suất Combo khả dụng = MIN(Tồn kho từng SKU / Số lượng trong Combo) • Giá từng món theo % giảm đã cấu hình</span>
        <span style="color:var(--amber);">TIẾT KIỆM QUA COMBO: <b>{{ money(comboSavings) }}</b></span>
      </div>
    </section>

    <PosRightPanel v-model:is-open="panelOpen"  :title="editing ? 'SỬA COMBO' : selectedCombo?.id ? 'CHI TIẾT COMBO' : 'TẠO COMBO'" tone="amber" width="460px">
      <template #body>
        <form v-if="selectedCombo&&(!selectedCombo.id||editing)" id="combo-create-form" class="combo-create-form" @submit.prevent="saveComboForm">
          <label>Mã combo<input :value="form.code" readonly class="pos-input" /></label>
          <label>Mã combo<input v-model="form.code" required maxlength="80" class="pos-input" /></label>
          <label>Tên combo<input v-model="form.name" required maxlength="200" class="pos-input" /></label>
          <label>Mô tả<input v-model="form.desc" maxlength="500" class="pos-input" /></label>
          <div class="pos-modal-kv"><span>Giá combo sau giảm</span><b class="mono">{{ money(comboTotal) }}</b></div>
          <label>Giới hạn suất (0 = không giới hạn)<input v-model.number="form.quantityLimit" required type="number" min="0" class="pos-input" /></label>
          <label>Bắt đầu (không bắt buộc)<input v-model="form.startDate" type="date" class="pos-input" /></label>
          <label>Kết thúc (không bắt buộc)<input v-model="form.endDate" type="date" class="pos-input" /></label>
          <label>Khung giờ Việt Nam (tùy chọn)<input v-model="form.dailyHours" placeholder="08:00 – 17:30" class="pos-input" /></label>
          <h4>Sản phẩm thành phần</h4>
          <div v-for="(item,idx) in form.items" :key="idx" class="combo-create-row">
            <select v-model="item.productId" class="pos-input" :aria-label="'Sản phẩm '+(idx+1)">
              <option v-for="p in eligible" :key="p.id" :value="p.id" :disabled="form.items.some((i,j)=>j!==idx&&i.productId===p.id)">{{p.name}}</option>
            </select>
            <input v-model.number="item.qty" type="number" min="1" max="99" class="pos-input" :aria-label="'Số lượng '+(idx+1)" />
            <label class="combo-discount-field">Giảm %<input v-model.number="item.discountPct" type="number" min="0" max="100" class="pos-input" :aria-label="'Phần trăm giảm '+(idx+1)" /></label>
            <button type="button" class="act-btn" :aria-label="'Xóa dòng '+(idx+1)" @click="form.items.splice(idx,1)">×</button>
          </div>
          <button type="button" class="act-btn" :disabled="form.items.length>=eligible.length" @click="addComponent">+ Thêm sản phẩm</button>
          <p>Giá lẻ: <b>{{money(retail)}}</b> · Giá combo: <b>{{money(comboTotal)}}</b> · Tiết kiệm: <b>{{money(retail-comboTotal)}}</b></p>
          <p v-if="formError" role="alert">{{formError}}</p>
        </form>
        <div v-else-if="selectedCombo" class="pos-panel-body-inner">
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
            <span>Giới hạn suất</span><b class="mono">{{ selectedCombo.quantityLimit }} gói</b>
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
            <div style="margin-top:4px;">
              <span v-for="(it, idx) in (selectedCombo.itemsResolved ?? [])" :key="idx" class="combo-item-chip">{{ it.name }} ×{{ it.qty }} · giảm {{ it.discountPct ?? 'theo cơ chế cũ' }}{{ it.discountPct !== null && it.discountPct !== undefined ? '%' : '' }}</span>
            </div>
          </div>
        </div>
      </template>
      <template #foot>
        <button type="button" class="pos-btn" @click="closePanel">Đóng</button>
        <button v-if="selectedCombo&&(!selectedCombo.id||editing)" type="submit" form="combo-create-form" class="pos-btn pos-btn--neon" :disabled="!valid||saving">{{saving?'Đang lưu…':editing?'Lưu thay đổi':'Lưu & mở bán'}}</button>
        <button v-if="selectedCombo?.id&&!editing" type="button" class="pos-btn pos-btn--neon" @click="openEdit(selectedCombo)">Sửa Combo</button>
      </template>
    </PosRightPanel>
  </div>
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
.pos-period-btn {
  border: none;
  background: transparent;
  color: var(--text-sub);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  padding: 6px 11px;
  border-radius: 6px;
  cursor: pointer;
}
.pos-period-btn.active {
  background: var(--neon);
  color: #07100A;
  font-weight: 800;
}
.pos-btn {
  height: 36px;
  padding: 0 13px;
  border-radius: 8px;
  border: 1.5px dashed var(--line-bright);
  background: var(--surface-elev);
  color: var(--text-ink);
  font-family: var(--font-sans);
  font-size: var(--fs-xs);
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
  white-space: nowrap;
  transition: transform 0.12s ease, border-color 0.14s ease, background-color 0.14s ease;
}
.pos-btn:hover {
  border-color: var(--neon);
  transform: translateY(-1px);
}
.pos-btn--neon {
  background: var(--neon);
  color: #07100A;
  border-style: solid;
  border-color: var(--neon);
  font-weight: 800;
}
.pos-btn--amber {
  background: var(--amber);
  color: #090C10;
  border-style: solid;
  border-color: var(--amber);
  font-weight: 800;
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
.pos-mini-tab {
  border: none;
  background: transparent;
  color: var(--text-sub);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  padding: 5px 10px;
  border-radius: 6px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.pos-mini-tab.active {
  background: var(--surface-pill);
  color: var(--neon);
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
  gap: 8px;
}
.m-order-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px dashed var(--line-crisp);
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
    padding-bottom: calc(var(--bottom-nav-h) + env(safe-area-inset-bottom, 0px) + 18px);
  }
  .pos-combo-list > .mobile-cards-list { padding-bottom: 8px; }
}
</style>
