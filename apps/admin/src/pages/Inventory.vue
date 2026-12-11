<script setup lang="ts">
import { watchEffect } from "vue";
import { provideHeaderActions } from "../composables/useHeaderActions";
import { inPeriod, type PeriodKey } from '../composables/periodFilter';


import { ref, onMounted, computed } from 'vue';
import { adminRequest } from '../auth';
import { useAdmin } from '../store';
import PosAlertBar from '../components/common/PosAlertBar.vue';
import PosError from '../components/common/PosError.vue';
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
async function apply() {
  if (applying.value) return;
  const p = s.products.find((p) => p.id === id.value);
  if (!p || !Number.isSafeInteger(delta.value) || delta.value === 0 || p.stock + delta.value < 0) {
    message.value = 'Số lượng hoặc sản phẩm không hợp lệ';
    return;
  }
  applying.value = true;
  try {
    await s.adjust(p.id, delta.value, reason.value);
    message.value = 'Đã cập nhật tồn kho';
    delta.value = 0;
    await history();
  } catch (e) {
    message.value = `Cập nhật tồn kho "${p.name}" thất bại. Thử lại hoặc kiểm tra kết nối.`;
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

    <PosAlertBar
      tone="amber"
      message="Lưu ý giá vốn: Để nhập lô hàng mới có đơn giá và tự động cập nhật giá bán 115%, hãy lập Phiếu nhập kho. Tăng tồn thủ công (+) tại đây sẽ đánh dấu SKU là thiếu giá vốn."
    />

    <section class="receipt-ticket pos-data-panel" aria-labelledby="inventory-adjust-title">
      <div class="panel-head">
        <div>
          <h2 id="inventory-adjust-title">[DIEU_CHINH_TON_KHO]</h2>
          <p>Nhập số dương để nhập kho, số âm để xuất kho</p>
        </div>
        <span class="tag-pos tag-pos--amber">CẬP NHẬT KHO</span>
      </div>
      <form class="pos-admin-form" @submit.prevent="apply" :aria-busy="applying">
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
          <input v-model="reason" required placeholder="Ví dụ: Nhập hàng từ nhà cung cấp" :disabled="applying" />
        </label>
        <div class="pos-admin-form-actions">
          <button class="pos-btn pos-btn--neon" type="submit" :disabled="applying">{{ applying ? "Đang cập nhật…" : "Cập nhật tồn kho" }}</button>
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
              <th>Tồn vật lý</th>
              <th>Đang giữ đơn</th>
              <th>Khả dụng</th>
              <th>Cảnh báo</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in s.products" :key="p.id">
              <td>{{ p.name }}</td>
              <td class="mono">{{ p.stock }}</td>
              <td class="mono">{{ p.reservedQuantity ?? 0 }}</td>
              <td class="mono">{{ p.availableStock ?? p.stock }}</td>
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
              <td colspan="5" class="pos-empty-cell">Chưa có sản phẩm trong kho</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="pos-mobile-list" aria-label="Tồn kho hiện tại">
        <div v-if="s.products.length === 0" class="pos-mobile-empty">Chưa có sản phẩm trong kho</div>
        <div
          v-for="p in s.products"
          :key="`m-stock-${p.id}`"
          class="pos-mobile-card"
          :class="p.stock === 0 ? 'pos-mobile-card--coral' : p.stock < p.target ? 'pos-mobile-card--amber' : ''"
        >
          <div class="pos-mobile-card-head">
            <div class="pos-mobile-card-title">{{ p.name }}</div>
            <span
              class="tag-pos"
              :class="p.stock === 0 ? 'tag-pos--coral' : p.stock < p.target ? 'tag-pos--amber' : 'tag-pos--neon'"
            >
              {{ p.stock === 0 ? 'Hết hàng' : p.stock < p.target ? 'Tồn thấp' : 'Bình thường' }}
            </span>
          </div>
          <div class="pos-mobile-card-meta">
            <div class="pos-mobile-card-kv">
              <span>Tồn hiện tại</span>
              <b class="mono">{{ p.stock }} {{ p.unit }}</b>
            </div>
            <div class="pos-mobile-card-kv">
              <span>Định mức</span>
              <b class="mono">{{ p.target }} {{ p.unit }}</b>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="receipt-ticket pos-data-panel">
      <div class="panel-head">
        <div>
          <h2>[LICH_SU_NHAP_XUAT]</h2>
          <p>100 giao dịch gần nhất được ghi nhận trên hệ thống</p>
        </div>
        <button class="pos-btn" type="button" @click="history" :disabled="historyBusy || applying">
          {{ historyBusy ? 'Đang tải…' : 'Làm mới' }}
        </button>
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
      <div class="pos-mobile-list" aria-label="Lịch sử nhập xuất">
        <div v-if="filteredMovements.length === 0" class="pos-mobile-empty">Chưa có giao dịch nhập xuất</div>
        <div
          v-for="m in filteredMovements"
          :key="`m-mov-${m.id}`"
          class="pos-mobile-card"
          :class="m.delta > 0 ? '' : 'pos-mobile-card--coral'"
        >
          <div class="pos-mobile-card-head">
            <div>
              <div class="pos-mobile-card-title">{{ s.products.find((p) => p.id === m.productId)?.name || m.productId }}</div>
              <div class="pos-mobile-card-sub mono">{{ new Date(m.createdAt).toLocaleString('vi-VN') }}</div>
            </div>
            <span class="tag-pos mono" :class="m.delta > 0 ? 'tag-pos--neon' : 'tag-pos--coral'">
              {{ m.delta > 0 ? '+' : '' }}{{ m.delta }}
            </span>
          </div>
          <div class="pos-mobile-card-meta">
            <div class="pos-mobile-card-kv">
              <span>Lý do</span>
              <b>{{ m.reason || '—' }}</b>
            </div>
            <div class="pos-mobile-card-kv">
              <span>Nhân viên</span>
              <b class="mono">{{ m.staffId || '—' }}</b>
            </div>
          </div>
        </div>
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

