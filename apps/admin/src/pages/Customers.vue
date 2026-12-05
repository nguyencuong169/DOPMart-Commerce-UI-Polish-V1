<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { adminRequest } from '../auth';
import PosError from '../components/common/PosError.vue';
import PosSkeleton from '../components/common/PosSkeleton.vue';
import PosAlertBar from '../components/common/PosAlertBar.vue';
import PosStatusTag from '../components/common/PosStatusTag.vue';
import PosRightPanel from '../components/common/PosRightPanel.vue';
import { provideHeaderActions } from '../composables/useHeaderActions';

type Customer = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  _count: { orders: number };
};

const rows = ref<Customer[]>([]);
const q = ref('');
const error = ref('');
const busy = ref(false);
const activeTier = ref<'all' | 'vip' | 'reg' | 'new'>('all');
const panelOpen = ref(false);
const panelMode = ref<'create' | 'receipt'>('create');
const selected = ref<Customer | null>(null);
const newForm = ref({ name: '', phone: '', channel: 'POS Quầy' as const });

function tierOf(orders: number): 'vip' | 'reg' | 'new' {
  if (orders >= 10) return 'vip';
  if (orders >= 3) return 'reg';
  return 'new';
}

function tierLabel(t: string) {
  if (t === 'vip') return 'VIP';
  if (t === 'reg') return 'Thân thiết';
  return 'Mới';
}

function tierTone(t: string) {
  if (t === 'vip') return 'amber';
  if (t === 'reg') return 'neon';
  return 'sky';
}

const filtered = computed(() => {
  const t = q.value.trim().toLowerCase();
  return rows.value.filter((x) => {
    const mQ =
      !t ||
      `${x.id} ${x.name} ${x.email} ${x.phone || ''}`.toLowerCase().includes(t);
    const mTier =
      activeTier.value === 'all' || tierOf(x._count.orders) === activeTier.value;
    return mQ && mTier;
  });
});

const vipCount = computed(() => rows.value.filter((x) => tierOf(x._count.orders) === 'vip').length);
const regCount = computed(() => rows.value.filter((x) => tierOf(x._count.orders) === 'reg').length);
const totalOrders = computed(() => rows.value.reduce((s, x) => s + x._count.orders, 0));
const topCustomer = computed(() => {
  const best = [...rows.value].sort((a, b) => b._count.orders - a._count.orders)[0];
  return best ? best.name : '—';
});

async function load() {
  busy.value = true;
  error.value = '';
  try {
    rows.value = await adminRequest<Customer[]>('/customers');
  } catch (e) {
    error.value = 'Không tải được danh sách khách hàng. Kiểm tra kết nối và nhấn Làm mới.';
  } finally {
    busy.value = false;
  }
}

function initials(name: string) {
  const parts = (name || 'K').trim().split(/\s+/);
  return parts.slice(-2).map((p) => p[0]).join('').toUpperCase();
}

function openCreate() {
  panelMode.value = 'create';
  panelOpen.value = true;
  selected.value = null;
  newForm.value = { name: '', phone: '', channel: 'POS Quầy' };
}

function openReceipt(customer: Customer) {
  panelMode.value = 'receipt';
  panelOpen.value = true;
  selected.value = customer;
}

function closePanel() {
  panelOpen.value = false;
  selected.value = null;
}

function submitCreate() {
  const name = newForm.value.name.trim() || 'Khách mới';
  const phone = newForm.value.phone.trim() || '0900 000 000';
  const id = `#KH${String(Math.floor(Math.random() * 9000 + 1000))}`;
  rows.value.unshift({
    id,
    name,
    email: '',
    phone,
    _count: { orders: 0 },
  });
  closePanel();
}

function addOrders(customer: Customer, n: number) {
  customer._count.orders += n;
  closePanel();
}

provideHeaderActions([
  {
    type: 'button',
    label: 'Làm mới',
    variant: 'filter',
    onClick: load,
  },
  {
    type: 'button',
    label: '+ Thêm khách',
    variant: 'primary',
    onClick: openCreate,
    class: 'pos-action-primary',
  },
]);

onMounted(load);
</script>

<template>
  <PosSkeleton v-if="busy" :lines="4" :blocks="1" />
  <PosError v-if="error && !busy" :message="error" tone="coral" />

  <section class="pos-kpis" aria-label="Chỉ số khách hàng">
    <div class="receipt-ticket">
      <div class="kpi-code">
        <span>CST_01 // MEMBERS</span>
        <span>POS_01</span>
      </div>
      <div class="kpi-title">Tổng khách hàng đăng ký</div>
      <div class="kpi-num">{{ rows.length }} khách</div>
      <div class="kpi-foot"><span class="tag-pos tag-pos--neon">▲ +2 tuần này</span></div>
    </div>

    <div class="receipt-ticket receipt-ticket--amber">
      <div class="kpi-code">
        <span>CST_02 // VIP</span>
        <span style="color: var(--amber)">GOLD/VIP</span>
      </div>
      <div class="kpi-title">Hội viên VIP &amp; Thân thiết</div>
      <div class="kpi-num">{{ vipCount + regCount }} hội viên</div>
      <div class="kpi-foot"><span class="tag-pos tag-pos--amber">TÍCH ĐIỂM 2X</span></div>
    </div>

    <div class="receipt-ticket">
      <div class="kpi-code">
        <span>CST_03 // SPEND</span>
        <span>80MM</span>
      </div>
      <div class="kpi-title">Tổng đơn hàng</div>
      <div class="kpi-num">{{ totalOrders }} đơn</div>
      <div class="kpi-foot"><span class="tag-pos tag-pos--sky">TB {{ Math.round(totalOrders / Math.max(rows.length, 1)) }} đơn / KH</span></div>
    </div>
  </section>

  <PosAlertBar tone="neon">
    <span>
      <b>Hội viên tích cực:</b>
      <b>{{ topCustomer }}</b>
      &amp; đủ điều kiện nhận voucher ưu đãi quầy POS_01.
    </span>
    <button type="button" class="act-btn act-btn--go" @click="activeTier = 'vip'">Lọc VIP</button>
  </PosAlertBar>

  <section class="receipt-ticket receipt-ticket--full-height">
    <div class="panel-head">
      <div>
        <h2>[DANH_SACH_HOI_VIEN_POS]</h2>
        <p>Bấm vào từng khách hàng để xem biên lai 80mm hoặc cộng điểm nhanh</p>
      </div>
      <span class="tag-pos tag-pos--neon">
        HIỂN THỊ {{ filtered.length }} / {{ rows.length }} KHÁCH
      </span>
    </div>

    <div class="filter-toolbar">
      <div class="pos-mini-tabs">
        <button
          type="button"
          class="pos-mini-tab"
          :class="{ active: activeTier === 'all' }"
          @click="activeTier = 'all'"
        >
          Tất cả (<span>{{ rows.length }}</span>)
        </button>
        <button
          type="button"
          class="pos-mini-tab"
          :class="{ active: activeTier === 'vip' }"
          @click="activeTier = 'vip'"
        >
          VIP (<span>{{ vipCount }}</span>)
        </button>
        <button
          type="button"
          class="pos-mini-tab"
          :class="{ active: activeTier === 'reg' }"
          @click="activeTier = 'reg'"
        >
          Thân thiết (<span>{{ regCount }}</span>)
        </button>
        <button
          type="button"
          class="pos-mini-tab"
          :class="{ active: activeTier === 'new' }"
          @click="activeTier = 'new'"
        >
          Mới (<span>{{ rows.length - vipCount - regCount }}</span>)
        </button>
      </div>

      <div class="pos-header-search" style="flex: 1 1 260px; max-width: 360px; min-width: 0;">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input
          v-model="q"
          type="text"
          class="pos-search"
          placeholder="Tìm mã #KH, tên, email, SĐT…"
          aria-label="Tìm khách hàng"
        />
        <span class="pos-kbd mono">/</span>
      </div>
    </div>

    <div class="pos-table-wrap">
      <table class="pos-table">
        <thead>
          <tr>
            <th>Mã &amp; Khách hàng</th>
            <th>Email</th>
            <th>SĐT</th>
            <th>Đơn hàng</th>
            <th>Hạng</th>
            <th>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="x in filtered" :key="x.id" @click="openReceipt(x)">
            <td>
              <div class="cust-identity">
                <div class="cust-avatar">{{ initials(x.name) }}</div>
                <div>
                  <div style="font-weight: 800; color: var(--text-ink)">{{ x.name }}</div>
                  <div class="mono" style="font-size: var(--fs-2xs); color: var(--neon)">{{ x.id }}</div>
                </div>
              </div>
            </td>
            <td class="mono" style="font-size: var(--fs-xs); color: var(--text-sub)">{{ x.email || '—' }}</td>
            <td class="mono" style="font-size: var(--fs-xs); color: var(--text-sub)">{{ x.phone || '—' }}</td>
            <td class="mono" style="font-weight: 800; color: var(--text-ink)">{{ x._count.orders }}</td>
            <td>
              <PosStatusTag :label="tierLabel(tierOf(x._count.orders))" :tone="tierTone(tierOf(x._count.orders))" />
            </td>
            <td style="white-space: nowrap">
              <div class="act-group">
                <button type="button" class="act-btn act-btn--go" @click.stop="addOrders(x, 20)">+20đ</button>
                <button type="button" class="act-btn" @click.stop="openReceipt(x)">Bill 80mm</button>
              </div>
            </td>
          </tr>
          <tr v-if="!filtered.length && !busy">
            <td colspan="6">Không có dữ liệu</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="mobile-cards-list">
      <div
        v-for="x in filtered"
        :key="x.id"
        class="m-cust-card"
        @click="openReceipt(x)"
      >
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <span class="mono" style="font-weight: 800; color: var(--text-ink)">{{ x.id }} • {{ x.name }}</span>
          <PosStatusTag :label="tierLabel(tierOf(x._count.orders))" :tone="tierTone(tierOf(x._count.orders))" size="sm" />
        </div>
        <div style="font-size: var(--fs-xs); color: var(--text-sub)">{{ x.phone || '—' }} • {{ x.email || '—' }}</div>
        <div style="display: flex; justify-content: space-between; align-items: center; padding-top: 6px; border-top: 1px dashed var(--line-crisp);">
          <span class="mono" style="font-weight: 800; color: var(--neon)">{{ x._count.orders }} đơn</span>
          <button type="button" class="act-btn act-btn--go" @click.stop="addOrders(x, 20)">+20đ</button>
        </div>
      </div>
    </div>

    <div class="table-foot-summary">
      <span>Trạm tích điểm POS_01 • Quy đổi: 100 điểm = 10.000đ</span>
      <span style="color: var(--neon)">TỔNG ĐƠN LỌC: <b>{{ filtered.reduce((s, x) => s + x._count.orders, 0) }} đơn</b></span>
    </div>
  </section>

  <PosRightPanel
    v-model:is-open="panelOpen"
    :title="panelMode === 'create' ? 'THEM_HOI_VIEN_POS' : `THE_HOI_VIEN_80MM // ${selected?.id}`"
    tone="neon"
    @update:is-open="closePanel"
  >
    <template #body>
      <div v-if="panelMode === 'create'">
        <div class="pos-field">
          <label>Họ tên khách hàng</label>
          <input v-model="newForm.name" type="text" class="pos-input" placeholder="Hoàng Nam" />
        </div>
        <div class="pos-field">
          <label>Số điện thoại</label>
          <input v-model="newForm.phone" type="text" class="pos-input mono" placeholder="0909 887 654" />
        </div>
        <div class="pos-field">
          <label>Kênh mua sắm</label>
          <select v-model="newForm.channel" class="pos-input">
            <option>POS Quầy</option>
            <option>DOP App</option>
            <option>GrabFood</option>
          </select>
        </div>
      </div>
      <div v-else-if="selected" class="receipt-80mm">
        <div class="r80-store-head">
          <div class="r80-logo-badge">DOP MART SYSTEM</div>
          <div style="font-size: 10px; color: #334155; font-weight: 700;">QUẦY POS_01 (80MM) • 128 NGUYỄN TRÃI</div>
        </div>
        <div class="r80-title">PHIẾU TÍCH ĐIỂM HỘI VIÊN</div>
        <div class="r80-status-stamp" :class="`r80-status-stamp--${tierOf(selected._count.orders)}`">
          <span>HẠNG THÀNH VIÊN</span>
          <span>{{ tierLabel(tierOf(selected._count.orders)) }}</span>
        </div>
        <div class="r80-meta-grid">
          <div class="r80-meta-row"><span>Mã hội viên:</span><b>{{ selected.id }}</b></div>
          <div class="r80-meta-row"><span>Họ tên:</span><b>{{ selected.name }}</b></div>
          <div class="r80-meta-row"><span>Số điện thoại:</span><b>{{ selected.phone || '—' }}</b></div>
          <div class="r80-meta-row"><span>Email:</span><b>{{ selected.email || '—' }}</b></div>
        </div>
        <div class="r80-item"><span>Chi tiêu tích lũy</span><b>{{ selected._count.orders }} đơn</b></div>
        <div class="r80-item"><span>Điểm khả dụng</span><b>{{ selected._count.orders * 100 }} điểm</b></div>
        <div class="r80-grand-total"><span>ƯU ĐÃI QUY ĐỔI</span><b>{{ (selected._count.orders * 10000).toLocaleString('vi-VN') }}đ</b></div>
        <div class="r80-foot-note"><span>★ SMALL MONEY - BIG HAPPY ★</span></div>
      </div>
    </template>
    <template #foot>
      <template v-if="panelMode === 'create'">
        <button type="button" class="pos-btn" @click="closePanel">Hủy</button>
        <button type="button" class="pos-btn pos-btn--neon" @click="submitCreate">Lưu hội viên</button>
      </template>
      <template v-else>
        <button type="button" class="pos-btn" @click="closePanel">Đóng</button>
        <button type="button" class="pos-btn pos-btn--neon" @click="selected && addOrders(selected, 20); closePanel()">+20 điểm</button>
      </template>
    </template>
  </PosRightPanel>
</template>

<style scoped>
.cust-identity {
  display: flex;
  align-items: center;
  gap: 10px;
}
.cust-avatar {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  background: var(--surface-elev);
  border: 1.5px dashed var(--line-bright);
  color: var(--neon);
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.act-group {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.act-btn {
  padding: 5px 10px;
  border-radius: 7px;
  border: 1.5px dashed var(--line-bright);
  background: var(--surface-pill);
  color: var(--text-ink);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 800;
  cursor: pointer;
  white-space: nowrap;
}
.act-btn:hover {
  border-color: var(--neon);
  color: var(--neon);
}
.act-btn:active {
  transform: scale(0.98);
}
.act-btn--go {
  background: var(--neon);
  color: #07100A;
  border-style: solid;
  border-color: var(--neon);
}
.act-btn--go:hover {
  background: #6EE79B;
  border-color: #6EE79B;
}
.mobile-cards-list {
  display: none;
  flex-direction: column;
  gap: 10px;
}
.m-cust-card {
  background: var(--surface-elev);
  border-top: 1.5px dashed var(--line-bright);
  border-right: 1.5px dashed var(--line-bright);
  border-bottom: 1.5px dashed var(--line-bright);
  border-left: 4px solid var(--neon);
  border-radius: 10px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  cursor: pointer;
}
.receipt-80mm {
  position: relative;
  background: #F8FAFC;
  color: #0F172A;
  padding: 22px 18px 24px;
  font-family: var(--font-mono);
  font-size: 11.5px;
  line-height: 1.55;
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.55);
  border-left: 1px solid #CBD5E1;
  border-right: 1px solid #CBD5E1;
  margin-top: 10px;
}
.r80-store-head {
  text-align: center;
  padding-bottom: 12px;
  border-bottom: 1.5px dashed #64748B;
}
.r80-logo-badge {
  display: inline-block;
  background: #0F172A;
  color: #4ADE80;
  font-weight: 800;
  font-size: 13px;
  letter-spacing: 0.06em;
  padding: 3px 10px;
  border-radius: 4px;
  margin-bottom: 6px;
}
.r80-title {
  text-align: center;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.05em;
  color: #090C10;
  margin: 12px 0 8px;
}
.r80-meta-grid {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 9px 0 10px;
  margin-bottom: 6px;
  border-bottom: 1px dashed #94A3B8;
  font-size: 11px;
  color: #1E293B;
}
.r80-meta-row {
  display: flex;
  justify-content: space-between;
  gap: 10px;
}
.r80-status-stamp {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 10px 0 8px;
  padding: 7px 10px;
  border-radius: 5px;
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.04em;
  border: 1.5px dashed currentColor;
}
.r80-status-stamp--vip { color: #92400E; background: rgba(251, 191, 36, 0.16); }
.r80-status-stamp--reg { color: #075985; background: rgba(56, 189, 248, 0.16); }
.r80-status-stamp--new { color: #166534; background: rgba(74, 222, 128, 0.18); }
.r80-item {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 0;
  border-bottom: 1px dotted #CBD5E1;
}
.r80-grand-total {
  display: flex;
  justify-content: space-between;
  padding: 10px 0;
  margin: 10px 0 12px;
  border-top: 1.5px solid #0F172A;
  border-bottom: 1.5px solid #0F172A;
  font-size: 13px;
  font-weight: 800;
}
.r80-foot-note {
  text-align: center;
  padding-top: 6px;
  font-size: 10.5px;
  font-weight: 800;
  color: #0F172A;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.pos-field {
  margin-bottom: 10px;
}
.pos-field label {
  display: block;
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-sub);
  margin-bottom: 5px;
}
.pos-input {
  width: 100%;
  background: var(--bg-pos);
  border: 1.5px solid var(--line-crisp);
  border-radius: 8px;
  padding: 9px 11px;
  color: var(--text-ink);
  font-family: var(--font-sans);
  font-size: var(--fs-sm);
  font-weight: 600;
  outline: none;
}
.pos-input:focus {
  border-color: var(--neon);
}
@media (max-width: 860px) {
  .pos-table-wrap { display: none; }
  .mobile-cards-list { display: flex; }
}
</style>
