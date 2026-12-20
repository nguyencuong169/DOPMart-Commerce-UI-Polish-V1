<script setup lang="ts">
import PosModalSheet from '../components/common/PosModalSheet.vue';
import {useConfirmDialog} from '../composables/useConfirmDialog';
const {confirmOpen,confirmTitle,confirmMessage,confirmTone,askConfirm,finishConfirm}=useConfirmDialog();

import { inPeriod, type PeriodKey } from '../composables/periodFilter';
import { ref, computed, nextTick, onMounted, onUnmounted, watch } from 'vue';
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
import ComboProductPicker from '../components/combos/ComboProductPicker.vue';
import PosStatusTag from '../components/common/PosStatusTag.vue';

import type { Combo, ComboItem } from '../store';
import { comboDateInput, comboEditPatch, comboScheduleDate, sameComboItems } from '../utils/comboEdit';
import { stockUnitName } from '../utils/baseSaleUnit';
import { resolveAdminProductImageUrl } from '../utils/productImage';
import { matchesAdminSearch } from '../utils/adminSearch';
import { comboSellingToggle, comboStatusDetails, type ComboStatusGroup } from '../utils/comboStatus';

const s = useAdmin();
const route=useRoute();
const { showToast } = useToast();

const combos = computed(() => s.combos);
const comboError = computed(() => s.comboError);
const catalogCount = computed(() => combos.value.length);
const comboStatusLabel = (combo: Combo) => comboStatusDetails(combo).label;
function comboItemImage(item: { imagePath?: string | null }): string { return resolveAdminProductImageUrl(item.imagePath); }

const loaded = ref(false);
type ComboFilter = 'all' | ComboStatusGroup;
const filterStatus = ref<ComboFilter>('all');
const comboFilterKey = (combo: Combo) => comboStatusDetails(combo).group;
const headerSearch = useAdminHeaderSearch();
const { setActions: setHeaderActions, clearActions: clearHeaderActions } = provideHeaderActions();
const createdPeriod = ref<'all' | PeriodKey>('all');
const statusOptions: { key: ComboFilter; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'active', label: 'Đang bán' },
  { key: 'scheduled', label: 'Theo lịch' },
  { key: 'paused', label: 'Tạm ngừng' },
  { key: 'unavailable', label: 'Chưa khả dụng' },
];

const panelOpen = ref(false);
const editing = ref(false);
const selectedCombo = ref<Combo | null>(null);
const saving=ref(false), formError=ref('');
type DraftItem = ComboItem & { rowId: number; discountPct: number | null };
let nextRowId = 0;
const draftItem = (item?: ComboItem): DraftItem => ({
  rowId: ++nextRowId,
  productId: item?.productId ?? '',
  qty: item?.qty ?? 1,
  discountPct: item ? item.discountPct ?? null : 0,
});
const form = ref({ code: '', name: '', desc: '', quantityLimit: 0, startDate: '', endDate: '', dailyHours: '', items: [] as DraftItem[] });
const recalculatePrice = ref(false);
const formAttempted = ref(false);
const original = computed(() => editing.value ? selectedCombo.value : null);
const legacyPricing = computed(() => original.value?.items.some(i => i.discountPct == null) ?? false);
const items = computed<ComboItem[]>(() => form.value.items.map(({ productId, qty, discountPct }) => ({ productId, qty, discountPct })));
const editingPrice = computed(() => !original.value || recalculatePrice.value || !sameComboItems(items.value, original.value.items));
const panelId = 'combo-admin-panel';
const eligible=computed(()=>s.products.filter(p=>p.active&&p.category!=='combo').map(p=>{
 const unit=p.units?.find(u=>u.isDefault)??p.units?.find(u=>u.multiplier===1);
 const multiplier=unit?.multiplier??1;
 return {...p,stockUnit:stockUnitName(p),catalogUnit:p.unit,unit:unit?.name??p.unit,price:unit?.price??p.price,multiplier,
  costPrice:p.costPrice===undefined?undefined:p.costPrice*multiplier,
  availableStock:p.availableStock??Math.max(0,p.stock-(p.reservedQuantity??0))};
}));
const retail=computed(()=>form.value.items.reduce((n,i)=>n+(eligible.value.find(p=>p.id===i.productId)?.price??0)*i.qty,0));
const calculatedTotal = computed(() => form.value.items.reduce((n, i) => {
 const p = eligible.value.find(p => p.id === i.productId);
 return n + Math.round((p?.price ?? 0) * i.qty * (100 - (i.discountPct ?? 0)) / 100);
}, 0));
const comboTotal = computed(() => editingPrice.value ? calculatedTotal.value : original.value!.comboPrice);
const comboCostKnown = computed(() => form.value.items.length >= 2 && form.value.items.every(i => eligible.value.find(p => p.id === i.productId)?.costKnown));
const comboTotalCost = computed(() => comboCostKnown.value ? form.value.items.reduce((n,i) => n + (eligible.value.find(p => p.id === i.productId)?.costPrice ?? 0) * i.qty, 0) : null);
const comboEstimatedProfit = computed(() => comboTotalCost.value === null ? null : comboTotal.value - comboTotalCost.value);
const draftPatch = computed(() => original.value ? comboEditPatch(original.value, {
 name: form.value.name, desc: form.value.desc, items: items.value, quantityLimit: form.value.quantityLimit,
 startDate: form.value.startDate, endDate: form.value.endDate, dailyHours: form.value.dailyHours,
}, editingPrice.value ? comboTotal.value : undefined) : {});
const hasEdits = computed(() => !original.value || Object.keys(draftPatch.value).length > 0);
const scheduleChanged = computed(() => !original.value || ['startDate','endDate','dailyHours','quantityLimit'].some(key => key in draftPatch.value));
const stockRows = computed(() => form.value.items.map(i => {
 const p = eligible.value.find(p => p.id === i.productId);
 const qty = i.qty * (p?.multiplier ?? 1);
 return { p, qty, sets: p && Number.isSafeInteger(i.qty) && i.qty > 0 ? Math.floor(p.availableStock / qty) : 0 };
}));
const stockSets = computed(() => stockRows.value.length >= 2 ? Math.min(...stockRows.value.map(i => i.sets)) : 0);
const availablePreview = computed(() => Math.min(stockSets.value, form.value.quantityLimit > 0
 ? Math.max(0, form.value.quantityLimit - (original.value?.quantitySold ?? 0)) : Infinity));
const itemsSelected = computed(() => items.value.length >= 2 && stockRows.value.every(row => row.p));
const hoursPattern = /^([01]\d|2[0-3]):[0-5]\d\s*[-–]\s*([01]\d|2[0-3]):[0-5]\d$/;
const validationMessage = computed(() => {
 const f = form.value;
 if (!f.name.trim()) return 'Nhập tên Combo.';
 if (scheduleChanged.value) {
  if (!Number.isSafeInteger(f.quantityLimit) || f.quantityLimit < 0 || f.quantityLimit > 2147483647) return 'Giới hạn suất không hợp lệ.';
  if (f.dailyHours.trim() && !hoursPattern.test(f.dailyHours.trim())) return 'Nhập khung giờ theo mẫu 08:00 – 17:30.';
  const dateStart = !original.value ? comboScheduleDate(f.startDate) : draftPatch.value.startDate ?? original.value.startDate;
  const dateEnd = !original.value ? comboScheduleDate(f.endDate, true) : draftPatch.value.endDate ?? original.value.endDate;
  if (dateStart && dateEnd && +new Date(dateStart) > +new Date(dateEnd)) return 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.';
  if (dateEnd && (!original.value || draftPatch.value.endDate !== undefined) && +new Date(dateEnd) < Date.now()) return 'Ngày kết thúc đã qua. Hãy chọn lại.';
 }
 if (!editingPrice.value) return '';
 if (s.error) return 'Không tải được tồn kho. Hãy làm mới trước khi đổi giá hoặc thành phần.';
 if (!itemsSelected.value || new Set(items.value.map(i => i.productId)).size !== items.value.length) return 'Chọn ít nhất 2 SKU khác nhau.';
 if (items.value.some(i => !Number.isInteger(i.qty) || i.qty < 1 || i.qty > 99)) return 'Số lượng mỗi SKU phải từ 1 đến 99.';
 if (items.value.some(i => i.discountPct == null || !Number.isInteger(i.discountPct) || i.discountPct < 0 || i.discountPct > 100)) return 'Nhập mức giảm 0–100% cho từng món (0% nếu không giảm).';
 if (!Number.isSafeInteger(comboTotal.value) || comboTotal.value <= 0 || comboTotal.value > 2_000_000_000) return 'Giá Combo phải lớn hơn 0 và không vượt 2 tỷ đồng.';
 return '';
});
const stockWarning = computed(() => stockRows.value.filter(i => i.p && i.sets === 0).map(({p, qty}) =>
 `${p!.name}: còn ${p!.availableStock} ${p!.stockUnit}, cần ${qty}`).join('; '));
const scheduleWarning = computed(() => {
 const f = form.value, now = new Date(), baseline = original.value;
 const start = !baseline ? comboScheduleDate(f.startDate) : draftPatch.value.startDate ?? baseline.startDate;
 const end = !baseline ? comboScheduleDate(f.endDate, true) : draftPatch.value.endDate ?? baseline.endDate;
 if (start && new Date(start) > now) return 'Chưa đến ngày mở bán.';
 if (end && new Date(end) < now) return 'Đã hết lịch bán.';
 if (hoursPattern.test(f.dailyHours.trim())) {
  const [a,b] = f.dailyHours.trim().split(/\s*[-–]\s*/).map(t => {
   const [h,m] = t.split(':').map(Number); return h*60+m;
  });
  const d = new Date(now.getTime()+7*3600000), m = d.getUTCHours()*60+d.getUTCMinutes();
  if (!(a<=b ? m>=a&&m<=b : m>=a||m<=b)) return 'Hiện ngoài khung giờ mở bán.';
 }
 return '';
});
function focusComponent(rowId: number | undefined) {
 void nextTick(() => document.querySelector<HTMLElement>(`#${panelId} [data-row-id="${rowId}"] input[role="combobox"]`)?.focus());
}
function addComponent() {
 const row = draftItem();
 form.value.items.push(row);
 focusComponent(row.rowId);
}
function removeComponent(idx: number) {
 if (form.value.items.length <= 2) return;
 form.value.items.splice(idx, 1);
 focusComponent(form.value.items[Math.min(idx, form.value.items.length - 1)]?.rowId);
}
function usePerItemPricing() {
 form.value.items.forEach(i => { if (i.discountPct == null) i.discountPct = 0; });
 recalculatePrice.value = true;
}
async function saveComboForm() {
 if (saving.value || confirmOpen.value || !hasEdits.value) return;
 formAttempted.value = true;
 if (validationMessage.value) return;
 const baseline = original.value;
 const update = draftPatch.value;
 const warnings: string[] = [];
 if (baseline && editingPrice.value && (legacyPricing.value || comboTotal.value !== baseline.comboPrice)) {
  const price = `Giá gói: ${money(baseline.comboPrice)} → ${money(comboTotal.value)}.`;
  warnings.push(legacyPricing.value ? 'Đổi từ giá cố định sang tính giảm theo từng món. ' + price : price);
 }
 if ((scheduleChanged.value || editingPrice.value) && itemsSelected.value && (availablePreview.value === 0 || scheduleWarning.value)) {
  warnings.push(stockWarning.value ? 'Thiếu tồn: ' + stockWarning.value + '.' : scheduleWarning.value || 'Đã hết giới hạn suất.');
 }
 if (warnings.length && !await askConfirm('Xác nhận lưu Combo', warnings.join(' ') + ' Anh muốn lưu cấu hình này?', 'amber')) return;
 if (saving.value || validationMessage.value) return;
 saving.value = true;
 formError.value = '';
 try {
   if (baseline) {
     await s.updateCombo(baseline.id, update);
     showToast('Đã cập nhật combo', 'neon');
   } else {
     const f = form.value;
     const saved = await s.saveCombo({
       name: f.name.trim(), desc: f.desc.trim(), items: items.value, comboPrice: comboTotal.value,
       quantityLimit: f.quantityLimit, startDate: comboScheduleDate(f.startDate) || undefined,
       endDate: comboScheduleDate(f.endDate, true) || undefined, dailyHours: f.dailyHours.trim() || undefined, status: 'active',
     });
     showToast(saved.availableSets > 0 ? 'Đã tạo ' + saved.code + ' · ' + saved.availableSets + ' suất khả dụng' : 'Đã lưu combo: ' + comboStatusLabel(saved), saved.availableSets > 0 ? 'neon' : 'amber');
   }
   closePanel();
 } catch(e) {
   formError.value = e instanceof Error ? e.message : String(e);
   showToast('Không lưu được combo', 'coral');
 } finally { saving.value = false; }
}

const scopedCombos = computed(() => {
  return combos.value.filter((c) => {
    if (createdPeriod.value !== 'all' && !inPeriod(c.createdAt, createdPeriod.value)) return false;
    if (!matchesAdminSearch(headerSearch.value, c.code, c.name, c.status, comboStatusLabel(c), c.desc, c.itemsResolved?.map((item) => `${item.sku} ${item.name}`), c.items.map((item) => item.productId))) return false;
    return true;
  });
});
const statusCounts = computed(()=>{const counts={all:scopedCombos.value.length,active:0,scheduled:0,paused:0,unavailable:0};for(const c of scopedCombos.value)counts[comboFilterKey(c)]++;return counts;});
const filteredCombos=computed(()=>scopedCombos.value.filter(c=>filterStatus.value==='all'||comboFilterKey(c)===filterStatus.value));
const badgeLabel = computed(() => `Hiện ${filteredCombos.value.length}/${catalogCount.value} combo`);
const hasFilters = computed(() => filterStatus.value !== 'all' || createdPeriod.value !== 'all' || !!headerSearch.value.trim());

function clearFilters() {
  filterStatus.value = 'all';
  createdPeriod.value = 'all';
  headerSearch.value = '';
  void nextTick(() => document.getElementById('combo-filter-all')?.focus());
}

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
      type: 'button',
      label: refreshing.value ? 'Đang tải…' : '↻ Làm mới',
      variant: 'filter',
      onClick: () => { void load(); },
    },
    {
      type: 'module',
      id: 'create-combo',
      label: 'Tạo Combo',
      primary: true,
      onClick: () => openDetail(emptyCombo),
    },
  ]);
}
watch(refreshing, syncHeaderActions, { flush: 'sync' });
syncHeaderActions();

function formatTimeRange(c: Combo): string {
  const parts: string[] = [];
  if (c.startDate) parts.push('Từ ' + new Date(c.startDate).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }));
  if (c.endDate) parts.push('Đến ' + new Date(c.endDate).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }));
  if (c.dailyHours) parts.push(c.dailyHours);
  return parts.length ? parts.join(' · ') : 'Không giới hạn lịch bán';
}

function openDetail(c: Combo | null) {
  selectedCombo.value = c ?? emptyCombo;
  editing.value=false;
  formAttempted.value = false;
  recalculatePrice.value = false;
  if (!selectedCombo.value.id) {
    form.value = { code: '', name: '', desc: '', quantityLimit: 0, startDate: '', endDate: '', dailyHours: '', items: [draftItem(), draftItem()] };
    formError.value = '';
  }
  panelOpen.value = true;
}
function openEdit(c: Combo) {
  const fromDetail = panelOpen.value;
  selectedCombo.value=c;
  editing.value=true;
  formAttempted.value = false;
  recalculatePrice.value = false;
  formError.value='';
  form.value={
    code:c.code,
    name:c.name,
    desc:c.desc??'',
    quantityLimit:c.quantityLimit??0,
    startDate:comboDateInput(c.startDate),
    endDate:comboDateInput(c.endDate),
    dailyHours:c.dailyHours??'',
    items:(c.items??[]).map(draftItem),
  };
  panelOpen.value=true;
  if (fromDetail) void nextTick(() => {
    const panel = document.getElementById(panelId);
    panel?.querySelector('.pos-panel-body')?.scrollTo(0, 0);
    panel?.focus({ preventScroll: true });
  });
}

function closePanel() {
  panelOpen.value = false;
  selectedCombo.value = null;
  editing.value = false;
}

async function toggleCombo(c: Combo) {
  if(saving.value||confirmOpen.value)return;
  saving.value=true;
  const { opening, status: nextStatus } = comboSellingToggle(c);
  try {
    const updated = await s.updateComboSellingStatus(c.id, nextStatus);
    if (selectedCombo.value?.id === updated.id) selectedCombo.value = updated;
    const status = comboStatusDetails(updated);
    showToast(opening ? `Đã bật bán · ${status.label}` : 'Đã tắt bán combo', opening && status.group !== 'active' ? 'amber' : 'neon');
  } catch (error) {
    showToast(error instanceof Error ? error.message : 'Không cập nhật được combo', 'coral', 5500);
  } finally {
    saving.value = false;
  }
}

async function removeCombo(c: Combo) {
  if (saving.value || !await askConfirm('Xác nhận xóa combo', `Xóa combo ${c.code} khỏi danh sách?`) || saving.value) return;
  saving.value=true;
  try {
    await s.removeCombo(c.id);
    if (selectedCombo.value?.id === c.id) closePanel();
    showToast('Đã xoá combo', 'neon');
    // Let the drawer try its original trigger before falling back to the filter.
    await nextTick();
    await nextTick();
    if (document.activeElement === document.body) document.getElementById('combo-filter-all')?.focus({ preventScroll: true });
  } catch { showToast('Không thể xóa combo. Vui lòng thử lại.', 'coral'); } finally { saving.value=false; }
}

onMounted(async()=>{await load();if(route.query.create==='1'&&!comboError.value)openDetail(emptyCombo);});
onUnmounted(clearHeaderActions);
</script>
<template>


  <div v-if="comboError" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><PosError :message="comboError" tone="coral" /><button type="button" class="act-btn" @click="load">↻ Thử tải lại</button></div>

  <PosSkeleton v-if="!loaded && !comboError" :lines="2" :blocks="1" />

  <div v-if="loaded && !comboError" class="pos-workspace pos-combos-workspace">
    <section class="receipt-ticket receipt-ticket--amber receipt-ticket--fit pos-combo-list">
      <PosPanelHead title="Danh sách" :tag-label="badgeLabel" tagTone="amber" />
      <div class="filter-toolbar">
        <div class="pos-mini-tabs" role="group" aria-label="Lọc trạng thái combo">
          <button
            v-for="option in statusOptions"
            :id="`combo-filter-${option.key}`"
            :key="option.key"
            type="button"
            class="pos-mini-tab"
            :class="{ active: filterStatus === option.key }"
            :aria-pressed="filterStatus === option.key"
            @click="filterStatus = option.key"
          >{{ option.label }} ({{ statusCounts[option.key] }})</button>
        </div>
        <label class="combo-period-filter" for="combo-created-period">
          <span>Ngày tạo</span>
          <select id="combo-created-period" v-model="createdPeriod" class="pos-input">
            <option value="all">Mọi thời điểm</option>
            <option value="today">Hôm nay</option>
            <option value="week">7 ngày gần đây</option>
            <option value="month">Tháng này</option>
          </select>
        </label>
      </div>

      <div v-if="!filteredCombos.length" class="combo-empty">
        <h3>{{ hasFilters || catalogCount ? 'Không có combo khớp bộ lọc' : 'Chưa có combo' }}</h3>
        <p>{{ hasFilters || catalogCount ? 'Thử bỏ bộ lọc để xem lại toàn bộ danh sách.' : 'Tạo combo đầu tiên từ các sản phẩm đang kinh doanh.' }}</p>
        <button v-if="hasFilters" type="button" class="act-btn" @click="clearFilters">Bỏ bộ lọc</button>
        <button v-else type="button" class="act-btn act-btn--go" @click="openDetail(emptyCombo)">Tạo combo</button>
      </div>

      <div v-if="filteredCombos.length" class="pos-table-wrap" role="region" aria-label="Bảng danh sách combo" tabindex="0">
        <table class="pos-table">
          <thead style="position: sticky; top: 0">
            <tr>
              <th>Mã Combo</th>
              <th>Tên gói &amp; Thành phần SKU</th>
              <th>Giá lẻ → Giá Combo</th>
              <th>Lịch bán</th>
              <th>Suất khả dụng / Đã bán</th>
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
              <td class="mono" style="font-weight:800;color:var(--text-ink);">{{ c.availableSets }} suất<div class="combo-row-metadata">Đã bán {{ c.quantitySold }} suất</div></td>
              <td>
                <PosStatusTag :label="comboStatusLabel(c)" :tone="comboStatusDetails(c).tone" />
              </td>
              <td>
                <div class="act-group">
                  <button type="button" class="act-btn act-btn--go" :disabled="saving" :data-admin-row-focus="`combo:view:${c.id}`" @click="openDetail(c)">Xem chi tiết</button>
                  <button type="button" class="act-btn" :disabled="saving" :data-admin-row-focus="`combo:edit:${c.id}`" @click="openEdit(c)">Sửa</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="filteredCombos.length" class="mobile-cards-list">
        <div v-for="c in filteredCombos" :key="c.id" class="m-order-card">
          <div class="m-order-top">
            <span class="combo-row-metadata mono">{{ c.code }}</span>
            <PosStatusTag :label="comboStatusLabel(c)" :tone="comboStatusDetails(c).tone" size="sm" />
          </div>
          <h3 class="combo-card-name">{{ c.name }}</h3>
          <div class="combo-card-facts">
            <b class="mono">{{ money(c.comboPrice) }}</b>
            <span class="combo-row-metadata">{{ c.availableSets }} suất · Đã bán {{ c.quantitySold }}</span>
          </div>
          <div v-if="c.startDate || c.endDate || c.dailyHours" class="combo-row-metadata">{{ formatTimeRange(c) }}</div>
          <div class="m-order-foot">
            <button type="button" class="act-btn" :disabled="saving" :data-admin-row-focus="`combo:view:${c.id}`" @click="openDetail(c)">Chi tiết</button>
            <button type="button" class="act-btn" :disabled="saving" :data-admin-row-focus="`combo:edit:${c.id}`" @click="openEdit(c)">Sửa</button>
          </div>
        </div>
      </div>

    </section>

    <PosRightPanel :panel-id="panelId" :is-open="panelOpen" @update:is-open="closePanel" :busy="saving" :title="editing ? 'SỬA COMBO' : selectedCombo?.id ? 'CHI TIẾT COMBO' : 'TẠO COMBO'" tone="amber" width="820px" max-width="96vw">
      <template #body>
        <form v-if="selectedCombo&&(!selectedCombo.id||editing)" id="combo-create-form" class="combo-create-form" @submit.prevent="saveComboForm">
          <section class="combo-form-section">
            <div class="combo-form-section-head">
              <span class="combo-form-step">01</span>
              <h4>Thông tin Combo</h4>
            </div>
            <div class="combo-form-grid">
              <label v-if="editing" class="combo-form-field">Mã Combo
                <input :value="form.code" readonly class="pos-input" />

              </label>
              <label class="combo-form-field" :class="{'combo-form-field--full':!editing}">Tên Combo
                <input v-model="form.name" required maxlength="200" class="pos-input" placeholder="Nhập tên Combo" />
              </label>
              <label class="combo-form-field combo-form-field--full">Mô tả
                <textarea v-model="form.desc" maxlength="2000" class="pos-input combo-form-textarea" rows="2" placeholder="Không bắt buộc"></textarea>
              </label>
            </div>
          </section>

          <section class="combo-form-section">
            <div class="combo-form-section-head">
              <span class="combo-form-step">02</span>
              <h4>Thành phần và giá bán</h4>
            </div>
            <div v-if="legacyPricing && !editingPrice" class="combo-pricing-notice">
              <span>Combo dùng giá cố định. Sửa tên hoặc lịch không đổi giá.</span>
              <button type="button" class="pos-btn" :disabled="saving" @click="usePerItemPricing">Tính lại theo từng món</button>
            </div>
            <div v-else-if="original && !editingPrice && itemsSelected && calculatedTotal !== comboTotal" class="combo-pricing-notice">
              <span>Giá lẻ đã đổi. Giá Combo vẫn giữ nguyên khi chưa tính lại.</span>
              <button type="button" class="pos-btn" :disabled="saving" @click="usePerItemPricing">Tính lại theo giá lẻ</button>
            </div>
            <div class="combo-form-items">
              <div v-for="(item,idx) in form.items" :key="item.rowId" :data-row-id="item.rowId" class="combo-create-row">
                <ComboProductPicker
                  v-model="item.productId"
                  class="combo-form-product"
                  :label="`Sản phẩm ${idx+1}`"
                  :products="eligible"
                  :disabled-ids="form.items.filter((_, row) => row !== idx).map(row => row.productId)"
                />
                <label class="combo-form-field combo-form-qty">SL đơn vị bán
                  <input v-model.number="item.qty" type="number" min="1" max="99" class="pos-input" :aria-label="'Số lượng '+(idx+1)" />
                </label>
                <label class="combo-form-field combo-form-discount">Giảm giá (%)
                  <input :value="item.discountPct" @input="item.discountPct = ($event.target as HTMLInputElement).value === '' ? null : ($event.target as HTMLInputElement).valueAsNumber" type="number" min="0" max="100" placeholder="—" class="pos-input" :aria-label="'Phần trăm giảm '+(idx+1)" />
                </label>
                <button type="button" class="combo-remove-item" :aria-label="'Xóa dòng '+(idx+1)" :disabled="form.items.length<=2" @click="removeComponent(idx)">×</button>
              </div>
            </div>
            <button type="button" class="combo-add-item" :disabled="form.items.length>=Math.min(eligible.length, 100) || form.items.some(row => !row.productId)" @click="addComponent">+ Thêm sản phẩm thành phần</button>
            <div v-if="itemsSelected && (!editingPrice || !validationMessage)" class="combo-price-summary">
              <div class="combo-price-primary"><span>{{ !editing ? 'Giá Combo' : editingPrice ? 'Giá Combo sau sửa' : 'Giá Combo hiện tại' }}</span><b class="combo-price-total">{{money(comboTotal)}}</b></div>
              <div><span>Giá bán lẻ</span><b>{{money(retail)}}</b></div>
              <div><span>Khách tiết kiệm</span><b class="combo-price-saving">{{money(Math.max(0, retail-comboTotal))}}</b></div>
              <div><span>Tổng giá vốn</span><b>{{comboTotalCost===null?'Chưa đủ giá vốn':money(comboTotalCost)}}</b></div>
              <div><span>Lãi gộp ước tính / suất</span><b :style="comboEstimatedProfit!==null&&comboEstimatedProfit<=0?'color:var(--coral)':'color:var(--neon)'">{{comboEstimatedProfit===null?'—':money(comboEstimatedProfit)}}</b></div>
            </div>
            <PosAlertBar v-if="itemsSelected && (!editingPrice || !validationMessage) && comboEstimatedProfit!==null&&comboEstimatedProfit<=0" tone="coral" message="Cảnh báo bán lỗ: Giá Combo đang thấp hơn hoặc bằng tổng giá vốn thành phần." />
          </section>

          <section class="combo-form-section">
            <div class="combo-form-section-head">
              <span class="combo-form-step">03</span>
              <h4>Lịch bán và giới hạn</h4>
            </div>
            <div class="combo-form-grid">
              <label class="combo-form-field">Giới hạn suất
                <input v-model.number="form.quantityLimit" required type="number" min="0" max="2147483647" class="pos-input" />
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
          <div aria-live="polite">
            <PosAlertBar v-if="formAttempted && validationMessage" :message="validationMessage" tone="coral" />
            <PosAlertBar v-else-if="itemsSelected" :message="stockWarning ? 'Thiếu tồn khả dụng: '+stockWarning : availablePreview+' suất dự kiến'+(scheduleWarning?' · '+scheduleWarning:'')" :tone="stockWarning || scheduleWarning || availablePreview===0?'amber':'neon'" />
          </div>
          <p v-if="formError" class="combo-form-error" role="alert">{{formError}}</p>
        </form>
        <div v-else-if="selectedCombo" class="pos-panel-body-inner">
          <div class="pos-modal-kv">
            <span>Mã combo</span><b class="mono">{{ selectedCombo.code }}</b>
          </div>
          <div class="pos-modal-kv">
            <span>Tên gói</span><b>{{ selectedCombo.name }}</b>
          </div>
          <div v-if="selectedCombo.desc" class="pos-modal-kv">
            <span>Mô tả</span><b>{{ selectedCombo.desc }}</b>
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
            <span>Thời gian</span><b>{{ formatTimeRange(selectedCombo) }}</b>
          </div>
          <div class="pos-modal-kv">
            <span>Thành phần</span>
            <div class="combo-detail-components" style="margin-top:8px;">
              <div v-for="it in (selectedCombo.itemsResolved ?? [])" :key="it.productId" class="combo-detail-component">
                <img v-if="comboItemImage(it)" :src="comboItemImage(it)" :alt="it.name" loading="lazy" />
                <span class="combo-item-chip">{{ it.name }} ×{{ it.qty }} {{ it.unit }}<template v-if="it.discountPct != null"> · Giảm {{ it.discountPct }}%</template></span>
              </div>
            </div>
          </div>
          <div class="combo-detail-actions" aria-label="Quản lý Combo">
            <button type="button" class="pos-btn" :disabled="saving || confirmOpen" @click="toggleCombo(selectedCombo)">{{ comboSellingToggle(selectedCombo).label }}</button>
            <button type="button" class="pos-btn pos-btn--coral" :disabled="saving || confirmOpen" @click="removeCombo(selectedCombo)">Xoá Combo</button>
          </div>
        </div>
      </template>
      <template #foot>
        <button type="button" class="pos-btn" :disabled="saving || confirmOpen" @click="closePanel">{{ editing || !selectedCombo?.id ? 'Hủy' : 'Đóng' }}</button>
        <button v-if="selectedCombo&&(!selectedCombo.id||editing)" type="submit" form="combo-create-form" class="pos-btn pos-btn--neon" :disabled="!hasEdits||saving||confirmOpen">{{saving?'Đang lưu…':editing?'Lưu thay đổi':!itemsSelected?'Tạo Combo':availablePreview===0||scheduleWarning?'Lưu cấu hình':'Lưu & mở bán'}}</button>
        <button v-if="selectedCombo?.id&&!editing" type="button" class="pos-btn pos-btn--neon" :disabled="saving || confirmOpen" @click="openEdit(selectedCombo)">Sửa Combo</button>
      </template>
    </PosRightPanel>
  </div>
<Teleport to="body"><PosModalSheet :is-open="confirmOpen" :title="confirmTitle" :tone="confirmTone" @update:is-open="finishConfirm(false)" @confirm="finishConfirm(true)"><template #body><p class="pos-confirm-desc">{{confirmMessage}}</p></template></PosModalSheet></Teleport>
</template>

<style scoped>
.combo-row-metadata { color: var(--text-sub); font-size: var(--fs-2xs); font-weight: 600; overflow-wrap: anywhere; }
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
.combo-period-filter {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--text-sub);
  font-size: var(--fs-xs);
  font-weight: 700;
}
.combo-period-filter select {
  min-height: 36px;
  border: 1px solid var(--line-bright);
  border-radius: 8px;
  background: var(--surface-elev);
  color: var(--text-ink);
  color-scheme: dark;
  font: inherit;
  padding: 4px 8px;
}
.combo-empty {
  display: grid;
  justify-items: center;
  align-content: center;
  text-align: center;
  gap: 8px;
  flex: 1 1 auto;
  min-height: 132px;
  border: 1px dashed var(--line-bright);
  border-radius: var(--radius-md);
  padding: 14px;
  color: var(--text-sub);
}
.combo-empty h3 { margin: 0; color: var(--text-ink); font-size: var(--fs-sm); }
.combo-empty p { margin: 0; font-size: var(--fs-xs); }
@media (max-width: 640px) {
  .combo-period-filter select, .combo-empty .act-btn { min-height: 44px; }
}
.m-order-card {
  background: var(--surface-elev);
  border-top: 1.5px dashed var(--line-bright);
  border-right: 1.5px dashed var(--line-bright);
  border-bottom: 1.5px dashed var(--line-bright);
  border-left: 4px solid var(--line-bright);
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
.combo-card-name { margin: 0; font-size: var(--fs-sm); color: var(--text-ink); overflow-wrap: anywhere; }
.combo-card-facts { display: flex; gap: 4px 12px; align-items: baseline; flex-wrap: wrap; }
.combo-card-facts b { font-size: var(--fs-sm); color: var(--text-ink); }
.combo-detail-actions, .combo-pricing-notice { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.combo-detail-actions { padding: 8px 0; }
.combo-pricing-notice { justify-content: space-between; font-size: var(--fs-xs); color: var(--text-sub); }
.pos-modal-kv b { min-width: 0; overflow-wrap: anywhere; }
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
  align-items: start;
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
  margin-top: calc(var(--fs-xs) * 1.5 + 6px);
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
.combo-price-primary .combo-price-total { font-size: var(--fs-base, 1rem); }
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
  .combo-remove-item { height: 44px; }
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
  :global(#combo-admin-panel .pos-panel-foot > button[type="submit"]) { flex: 1; }
  :global(#combo-admin-panel .pos-panel-foot > button),
  .combo-detail-actions .pos-btn, .combo-pricing-notice .pos-btn { min-height: 44px; }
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