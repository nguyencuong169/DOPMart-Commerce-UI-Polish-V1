<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { adminRequest } from '../auth';
import { useAdmin } from '../store';
import PosError from '../components/common/PosError.vue';
import PosSkeleton from '../components/common/PosSkeleton.vue';

const s = useAdmin();
const movements = ref<{
  id: string;
  productId: string;
  delta: number;
  reason: string;
  staffId: string;
  createdAt: string;
}[]>([]);
const historyError = ref('');
const historyBusy = ref(false);
async function history() {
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
onMounted(history);
const id = ref('');
const delta = ref(0);
const reason = ref('');
const message = ref('');
async function apply() {
  const p = s.products.find((p) => p.id === id.value);
  if (!p || !Number.isSafeInteger(delta.value) || delta.value === 0 || p.stock + delta.value < 0) {
    message.value = 'Số lượng hoặc sản phẩm không hợp lệ';
    return;
  }
  try {
    await s.adjust(p.id, delta.value, reason.value);
    message.value = 'Đã cập nhật tồn kho';
    delta.value = 0;
    await history();
  } catch (e) {
    message.value = `Cập nhật tồn kho "${p.name}" thất bại. Thử lại hoặc kiểm tra kết nối.`;
  }
}
</script>
<template>
  <div class="pos-workspace pos-simple-page pos-inventory-page">
    <div class="pos-head-row">
      <div>
        <h2 class="pos-section-title">Quản lý tồn kho</h2>
        <p class="pos-section-subtitle">Điều chỉnh số lượng và theo dõi lịch sử nhập xuất sản phẩm.</p>
      </div>
      <span class="tag-pos tag-pos--neon">KHO HÀNG</span>
    </div>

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
      <form class="pos-admin-form" @submit.prevent="apply">
        <label class="pos-admin-field">
          <span>Sản phẩm</span>
          <select v-model="id" required>
            <option value="">Chọn sản phẩm</option>
            <option v-for="p in s.products" :key="p.id" :value="p.id">
              {{ p.name }}
            </option>
          </select>
        </label>
        <label class="pos-admin-field">
          <span>Điều chỉnh (+ nhập, − xuất)</span>
          <input v-model.number="delta" type="number" step="1" required />
        </label>
        <label class="pos-admin-field pos-admin-field--wide">
          <span>Lý do điều chỉnh</span>
          <input v-model="reason" required placeholder="Ví dụ: Nhập hàng từ nhà cung cấp" />
        </label>
        <div class="pos-admin-form-actions">
          <button class="pos-action-primary" type="submit">Cập nhật tồn kho</button>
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
        <span class="tag-pos tag-pos--sky">{{ s.products.length }} SKU</span>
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
                <span class="tag-pos" :class="p.stock < 10 ? 'tag-pos--amber' : 'tag-pos--neon'">
                  {{ p.stock < 10 ? 'Tồn thấp' : 'Bình thường' }}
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

    <section v-if="!historyBusy && !historyError" class="receipt-ticket pos-data-panel">
      <div class="panel-head">
        <div>
          <h2>[LICH_SU_NHAP_XUAT]</h2>
          <p>100 giao dịch gần nhất được ghi nhận trên hệ thống</p>
        </div>
        <button class="pos-chip" type="button" @click="history" :disabled="historyBusy">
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
            <tr v-for="m in movements" :key="m.id">
              <td class="mono">{{ new Date(m.createdAt).toLocaleString('vi-VN') }}</td>
              <td>{{ s.products.find((p) => p.id === m.productId)?.name || m.productId }}</td>
              <td class="mono" :class="m.delta > 0 ? 'pos-stock-in' : 'pos-stock-out'">
                {{ m.delta > 0 ? '+' : '' }}{{ m.delta }}
              </td>
              <td>{{ m.reason }}</td>
              <td>{{ m.staffId }}</td>
            </tr>
            <tr v-if="movements.length === 0">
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


<style scoped>
/* Shared POS visual language for compact administration pages. */
.pos-simple-page { width: 100%; min-width: 0; gap: 16px; }
.pos-simple-page .pos-head-row { display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap; min-width:0; }
.pos-section-title { margin:0; color:var(--text-ink); font-size:var(--fs-lg); line-height:1.3; font-weight:800; }
.pos-section-subtitle { margin:5px 0 0; color:var(--text-dim); font-size:var(--fs-xs); line-height:1.5; }
.pos-data-panel { min-width:0; overflow:hidden; }
.pos-data-panel .panel-head { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; padding:16px 18px; border-bottom:1px dashed var(--line-bright); }
.pos-data-panel .panel-head h2 { margin:0; color:var(--text-ink); font-size:var(--fs-sm); font-weight:800; letter-spacing:.02em; }
.pos-data-panel .panel-head p { margin:5px 0 0; color:var(--text-dim); font-size:var(--fs-xs); line-height:1.45; }
.pos-simple-page .pos-table-wrap { width:100%; max-width:100%; max-height:min(58vh,560px); overflow:auto; overscroll-behavior:contain; scrollbar-width:auto; scrollbar-color:var(--line-bright) var(--surface-pos); }
.pos-simple-page .pos-table-wrap::-webkit-scrollbar { width:10px; height:10px; }
.pos-simple-page .pos-table-wrap::-webkit-scrollbar-thumb { background:var(--line-bright); border:2px solid var(--surface-pos); border-radius:8px; }
.pos-simple-page .pos-table { width:100%; min-width:560px; border-collapse:separate; border-spacing:0; }
.pos-simple-page .pos-table th { position:sticky; top:0; z-index:2; background:var(--surface-pos); color:var(--text-dim); font-size:var(--fs-2xs); font-weight:800; letter-spacing:.04em; text-align:left; white-space:nowrap; }
.pos-simple-page .pos-table th,.pos-simple-page .pos-table td { padding:12px 14px; border-bottom:1px solid var(--line-crisp); }
.pos-simple-page .pos-table td { color:var(--text-sub); font-size:var(--fs-xs); vertical-align:middle; }
.pos-simple-page .pos-table tbody tr:last-child td { border-bottom:0; }
.pos-simple-page .pos-table tbody tr:hover td { background:rgba(255,255,255,.025); }
.pos-empty-cell { padding:26px 16px!important; text-align:center; color:var(--text-dim)!important; }
.pos-admin-form { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; padding:18px; }
.pos-admin-form--categories { grid-template-columns:repeat(4,minmax(0,1fr)); }
.pos-admin-field { display:flex; flex-direction:column; gap:7px; min-width:0; color:var(--text-sub); font-size:var(--fs-xs); font-weight:700; }
.pos-admin-field > span { color:var(--text-dim); }
.pos-admin-field input,.pos-admin-field select { width:100%; min-width:0; min-height:40px; box-sizing:border-box; border:1px solid var(--line-bright); border-radius:8px; padding:9px 11px; background:var(--surface-pos); color:var(--text-ink); font:inherit; outline:none; }
.pos-admin-field input:focus,.pos-admin-field select:focus { border-color:var(--neon); box-shadow:0 0 0 2px var(--neon-soft); }
.pos-admin-field input:read-only { opacity:.7; cursor:not-allowed; }
.pos-admin-form-actions { display:flex; align-items:center; flex-wrap:wrap; gap:9px; grid-column:1/-1; min-width:0; }
.pos-admin-form-actions p { margin:0; color:var(--text-dim); font-size:var(--fs-xs); }
.pos-inline-status { color:var(--neon)!important; }
.pos-stock-in { color:var(--neon)!important; font-weight:800; }
.pos-stock-out { color:var(--coral)!important; font-weight:800; }
@media(max-width:860px) {
 .pos-simple-page { gap:14px; }
 .pos-data-panel .panel-head { padding:14px; }
 .pos-admin-form,.pos-admin-form--categories { grid-template-columns:repeat(2,minmax(0,1fr)); padding:14px; }
 .pos-simple-page .pos-table-wrap { max-height:54vh; }
}
@media(max-width:560px) {
 .pos-simple-page { gap:12px; }
 .pos-simple-page .pos-head-row { align-items:flex-start; }
 .pos-section-title { font-size:var(--fs-md); }
 .pos-data-panel .panel-head { padding:12px; }
 .pos-admin-form,.pos-admin-form--categories { grid-template-columns:minmax(0,1fr); padding:12px; gap:12px; }
 .pos-admin-form-actions { align-items:stretch; }
 .pos-admin-form-actions > button { flex:1 1 auto; }
 .pos-simple-page .pos-table-wrap { max-height:50vh; }
}
</style>