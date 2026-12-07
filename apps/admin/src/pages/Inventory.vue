<script setup lang="ts">
import { watchEffect } from "vue";
import { provideHeaderActions } from "../composables/useHeaderActions";
import { inPeriod, type PeriodKey } from '../composables/periodFilter';


import { ref, onMounted, computed } from 'vue';
import { adminRequest } from '../auth';
import { useAdmin } from '../store';
import PosError from '../components/common/PosError.vue';
import PosButton from '../components/common/PosButton.vue';
import PosSkeleton from '../components/common/PosSkeleton.vue';

const s = useAdmin();
const quickPeriod = ref<PeriodKey>('month');

const movements = ref<{
  id: string;
  productId: string;
  delta: number;
  reason: string;
  staffId: string;
  createdAt: string;
}[]>([]);
const filteredMovements=computed(()=>movements.value.filter(m=>inPeriod(m.createdAt,quickPeriod.value)));
const historyError = ref('');
const historyBusy = ref(false);
const applying = ref(false);
async function history() {
  if (historyBusy.value) return;
  historyBusy.value = true;
  historyError.value = '';
  try {
    movements.value = await adminRequest('/inventory/movements');
  } catch (e) {
    historyError.value = 'Không tải được lịch sử nhập xuất. Kiểm tra kết nối và nhấn Làm mới.';
  } finally {
    historyBusy.value = false;
  }
}
onMounted(async () => {
  try { await Promise.all([s.load(), history()]); }
  catch { historyError.value = 'Không tải được dữ liệu kho. Vui lòng thử làm mới.'; }
});
async function refreshInventory() {
  try { await Promise.all([s.load(), history()]); }
  catch { historyError.value = 'Không tải được dữ liệu kho. Vui lòng thử lại.'; }
}
const id = ref('');
const delta = ref(0);
const reason = ref('');
const message = ref('');
const formError = ref('');
async function apply() {
  if (applying.value) return;
  const p = s.products.find((p) => p.id === id.value);
  const adjustmentReason = reason.value.trim();
  const nextStock = p ? p.stock + delta.value : Number.NaN;
  formError.value = '';
  message.value = '';
  if (!p) { formError.value = 'Vui lòng chọn sản phẩm cần điều chỉnh.'; return; }
  if (!Number.isSafeInteger(delta.value) || delta.value === 0 || !Number.isSafeInteger(nextStock) || nextStock < 0) {
    formError.value = 'Số lượng điều chỉnh phải là số nguyên khác 0 và không được làm tồn kho âm.';
    return;
  }
  if (!adjustmentReason) { formError.value = 'Vui lòng nhập lý do điều chỉnh tồn kho.'; return; }
  applying.value = true;
  try {
    await s.adjust(p.id, delta.value, adjustmentReason);
    message.value = 'Đã cập nhật tồn kho';
    delta.value = 0;
    reason.value = '';
  } catch (e) {
    formError.value = e instanceof Error ? e.message : `Cập nhật tồn kho "${p.name}" thất bại. Vui lòng thử lại.`;
    applying.value = false;
    return;
  }
  try {
    await Promise.all([history(), s.load()]);
  } catch {
    historyError.value = 'Đã cập nhật tồn kho nhưng chưa làm mới được toàn bộ dữ liệu. Vui lòng nhấn Làm mới.';
  } finally {
    applying.value = false;
  }
}
const shellActions=provideHeaderActions();
watchEffect(()=>shellActions.setActions([{type:'period-group',periods:[{label:'Hôm nay',value:'today'},{label:'7 ngày',value:'week'},{label:'Tháng này',value:'month'}],activeValue:quickPeriod.value,onChange:(v)=>{quickPeriod.value=v as typeof quickPeriod.value;}},{type:'button',label:historyBusy.value?'Đang tải…':'↻ Làm mới',variant:'filter',disabled:historyBusy.value,onClick:()=>{void refreshInventory();}}]));
</script>
<template>
  <div class="pos-workspace pos-simple-page pos-inventory-page">

    <PosError :message="historyError" tone="coral" />
    <PosSkeleton v-if="historyBusy" :lines="2" :blocks="1" />

    <section class="receipt-ticket pos-data-panel" aria-labelledby="inventory-adjust-title">
      <div class="panel-head">
        <div>
          <h2 id="inventory-adjust-title">[DIEU_CHINH_TON_KHO]</h2>
          <p>Nhập số dương để nhập kho, số âm để xuất kho</p>
        </div>
        <span class="tag-pos tag-pos--amber">CẬP NHẬT KHO</span>
      </div>
      <form class="pos-admin-form" @submit.prevent="apply" :aria-busy="applying">
        <PosError :message="formError" tone="coral" />
        <label class="pos-admin-field">
          <span>Sản phẩm</span>
          <select v-model="id" required :disabled="applying">
            <option value="">Chọn sản phẩm</option>
            <option v-for="p in s.products" :key="p.id" :value="p.id">
              {{ p.name }}
            </option>
          </select>
        </label>
        <label class="pos-admin-field">
          <span>Điều chỉnh (+ nhập, − xuất)</span>
          <input v-model.number="delta" type="number" step="1" required :disabled="applying" />
        </label>
        <label class="pos-admin-field pos-admin-field--wide">
          <span>Lý do điều chỉnh</span>
          <input v-model="reason" required maxlength="500" placeholder="Ví dụ: Nhập hàng từ nhà cung cấp" :disabled="applying" />
        </label>
        <div class="pos-admin-form-actions">
          <PosButton type="submit" tone="neon" :loading="applying">Cập nhật tồn kho</PosButton>
          <p v-if="message" class="pos-inline-status" role="status">{{ message }}</p>
        </div>
      </form>
    </section>

    <section class="receipt-ticket pos-data-panel">
      <div class="panel-head">
        <div>
          <h2>[TON_KHO_HIEN_TAI]</h2>
          <p>Danh sách tồn kho theo từng sản phẩm</p>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span class="tag-pos tag-pos--sky">{{ s.products.length }} SKU</span></div>
      </div>
      <div class="pos-table-wrap">
        <table class="pos-table">
          <thead>
            <tr>
              <th>Sản phẩm</th>
              <th>Tồn kho</th>
              <th>Cảnh báo</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in s.products" :key="p.id">
              <td>{{ p.name }}</td>
              <td class="mono">{{ p.stock }}</td>
              <td>
                <span
                  class="tag-pos"
                  :class="p.stock === 0 ? 'tag-pos--coral' : p.stock < p.target ? 'tag-pos--amber' : 'tag-pos--neon'"
                >
                  {{ p.stock === 0 ? 'Hết hàng' : p.stock < p.target ? 'Tồn thấp' : 'Bình thường' }}
                </span>
              </td>
            </tr>
            <tr v-if="s.products.length === 0">
              <td colspan="3" class="pos-empty-cell">Chưa có sản phẩm trong kho</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="receipt-ticket pos-data-panel">
      <div class="panel-head">
        <div>
          <h2>[LICH_SU_NHAP_XUAT]</h2>
          <p>100 giao dịch gần nhất được ghi nhận trên hệ thống</p>
        </div>
        <PosButton type="button" :disabled="historyBusy || applying" @click="history">
          {{ historyBusy ? 'Đang tải…' : 'Làm mới' }}
        </PosButton>
      </div>
      <div class="pos-table-wrap">
        <table class="pos-table">
          <thead>
            <tr>
              <th>Thời gian</th>
              <th>Sản phẩm</th>
              <th>Biến động</th>
              <th>Lý do</th>
              <th>Nhân viên</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in filteredMovements" :key="m.id">
              <td class="mono">{{ new Date(m.createdAt).toLocaleString('vi-VN') }}</td>
              <td>{{ s.products.find((p) => p.id === m.productId)?.name || m.productId }}</td>
              <td class="mono" :class="m.delta > 0 ? 'pos-stock-in' : 'pos-stock-out'">
                {{ m.delta > 0 ? '+' : '' }}{{ m.delta }}
              </td>
              <td>{{ m.reason }}</td>
              <td>{{ m.staffId }}</td>
            </tr>
            <tr v-if="filteredMovements.length === 0">
              <td colspan="5" class="pos-empty-cell">Chưa có giao dịch nhập xuất</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<style scoped>
.pos-error {
  background: rgba(255, 107, 87, 0.11);
  border-left: 4px solid var(--coral);
  border-radius: 8px;
  padding: 11px 14px;
  color: var(--coral);
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  font-weight: 700;
  margin: 0 0 14px;
}
.pos-skeleton {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 0;
}
.skeleton-line {
  height: 10px;
  border-radius: 5px;
  background: var(--surface-elev);
  border: 1px dashed var(--line-bright);
}
.skeleton-block {
  border-radius: 10px;
  background: var(--surface-elev);
  border: 1px dashed var(--line-bright);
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

