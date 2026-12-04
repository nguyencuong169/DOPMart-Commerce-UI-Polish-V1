<script setup lang="ts">
import { ref, onMounted } from "vue";
import { adminRequest } from "../auth";
import AdminShell from "../components/common/AdminShell.vue";
type Order = {
  id: string;
  status: string;
  total: number;
  recipient: string;
  address: string;
  phone: string;
  items: {
    id: string;
    productId: string;
    quantity: number;
    unitPrice: number;
  }[];
};
const rows = ref<Order[]>([]),
  error = ref(""),
  busy = ref(false),
  detail = ref("");
const panelOpen = ref(false);
const selectedOrder = ref<Order | null>(null);
const activeStatus = ref("all");
const next: Record<string, string[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["shipping", "cancelled"],
  shipping: ["completed"],
};
const statusLabels: Record<string, { label: string; variant: string }> = {
  pending: { label: "Chờ duyệt", variant: "amber" },
  confirmed: { label: "Xác nhận", variant: "sky" },
  shipping: { label: "Đang giao", variant: "sky" },
  cancelled: { label: "Đã hủy", variant: "coral" },
  completed: { label: "Đã giao", variant: "neon" },
};
async function load() {
  busy.value = true;
  error.value = "";
  try {
    rows.value = await adminRequest<Order[]>("/orders");
  } catch (e) {
    error.value = "Không tải được danh sách đơn hàng. Kiểm tra kết nối và nhấn Làm mới.";
  } finally {
    busy.value = false;
  }
}
async function change(id: string, status: string) {
  if (busy.value) return;
  if (status === "cancelled" && !confirm("Hủy đơn và hoàn tồn kho?")) return;
  busy.value = true;
  error.value = "";
  try {
    await adminRequest("/orders/" + encodeURIComponent(id), "PATCH", {
      status,
    });
    await load();
  } catch (e) {
    error.value = `Cập nhật trạng thái đơn hàng thất bại. Thử lại hoặc liên hệ quản trị viên.`;
  } finally {
    busy.value = false;
  }
}
function openOrder(order: Order) {
  selectedOrder.value = order;
  panelOpen.value = true;
}
function closePanel() {
  panelOpen.value = false;
  selectedOrder.value = null;
}
function filteredOrders() {
  const list = rows.value.filter(o => activeStatus.value === "all" || o.status === activeStatus.value);
  return list;
}
function approveAllPending() {
  let n = 0;
    rows.value.forEach(o => { if (o.status === "pending") { o.status = "confirmed"; n++; } });
  load();
}
let toastTimer: ReturnType<typeof setTimeout> | null = null;
function showToast(msg: string) {
  const el = document.getElementById("posToast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
}
onMounted(load);
</script>
<template>
  <AdminShell
    :nav-items="[
      { key: '/', label: 'Tổng quan', to: '/' },
      {
        key: '/products',
        label: 'Sản phẩm & Kho',
        to: '/products',
      },
      { key: '/orders', label: 'Đơn hàng', to: '/orders' },
      { key: '/customers', label: 'Khách hàng', to: '/customers' },
      { key: '/reports', label: 'Báo cáo', to: '/reports' },
    ]"
    search-placeholder="Tìm mã #DM, khách hàng, sản phẩm, kênh…"
    terminal-code="POS_01 // 80MM"
    cashier-name="Cường"
    cashier-role="ADMIN_01"
  >
    <template #topbar-actions>
      <div class="pos-period-group" id="periodGroup">
        <button type="button" class="pos-period-btn active" data-period="today">Hôm&nbsp;nay</button>
        <button type="button" class="pos-period-btn" data-period="week">7&nbsp;ngày</button>
      </div>
      <button type="button" class="pos-btn" @click="load">Làm&nbsp;mới</button>
      <button type="button" class="pos-btn pos-btn--neon" @click="openOrder({ id: '', status: 'pending', total: 0, recipient: '', address: '', phone: '', items: [] })">+ Tạo đơn POS</button>
    </template>

    <div v-if="busy" class="pos-skeleton">
          <div class="skeleton-line" style="width: 48%;"></div>
          <div class="skeleton-line" style="width: 32%;"></div>
          <div class="skeleton-line" style="width: 60%;"></div>
          <div class="skeleton-block" style="height: 88px;"></div>
          <div class="skeleton-block" style="height: 120px;"></div>
        </div>
        <div v-if="error && !busy" class="pos-alert-bar pos-alert-bar--coral">
          <span><b>Lỗi:</b> {{ error }}</span>
        </div>
        <div v-else-if="filteredOrders().some(o => o.status === 'pending')" class="pos-alert-bar pos-alert-bar--amber">
          <span><b>Cần xử lý ngay:</b> {{ filteredOrders().filter(o => o.status === 'pending').length }} đơn chờ duyệt</span>
          <button type="button" class="act-btn act-btn--go" @click="approveAllPending">Lọc chờ duyệt</button>
        </div>
        <section class="pos-kpis" aria-label="Chỉ số đơn hàng">
          <div class="receipt-ticket">
            <div class="kpi-code"><span>ORD_01 // TOTAL</span><span>LIVE</span></div>
            <div class="kpi-title">Tổng đơn hôm nay</div>
            <div class="kpi-num">{{ filteredOrders().length }} đơn</div>
          </div>
          <div class="receipt-ticket receipt-ticket--amber">
            <div class="kpi-code"><span>ORD_02 // QUEUE</span><span>ACTION</span></div>
            <div class="kpi-title">Chờ duyệt &amp; đang giao</div>
            <div class="kpi-num">{{ filteredOrders().filter(o => o.status === 'pending' || o.status === 'confirmed' || o.status === 'shipping').length }} đơn</div>
          </div>
          <div class="receipt-ticket receipt-ticket--neon">
            <div class="kpi-code"><span>ORD_03 // SETTLED</span><span>80MM</span></div>
            <div class="kpi-title">Doanh thu hoàn tất</div>
            <div class="kpi-num">{{ filteredOrders().filter(o => o.status === 'completed').reduce((s, o) => s + o.total, 0).toLocaleString("vi-VN") }}₫</div>
          </div>
        </section>
        <section class="receipt-ticket receipt-ticket--fit" id="ordersSection">
          <div class="panel-head">
            <div>
              <h2>[DANH_SACH_HOA_DON_POS]</h2>
              <p>Bấm vào đơn hàng để mở biên lai 80mm hoặc chỉnh sửa</p>
            </div>
            <span class="tag-pos tag-pos--neon" id="visibleCountBadge">{{ filteredOrders().length }} / {{ rows.length }} ĐƠN</span>
          </div>
          <div class="filter-toolbar">
            <div class="pos-mini-tabs" id="statusTabs">
              <button type="button" class="pos-mini-tab" :class="{ active: activeStatus === 'all' }" data-status="all" @click="activeStatus = 'all'">Tất cả ({{ rows.length }})</button>
              <button type="button" class="pos-mini-tab" :class="{ active: activeStatus === 'pending' }" data-status="pending" @click="activeStatus = 'pending'">Chờ duyệt ({{ rows.filter(o => o.status === 'pending').length }})</button>
              <button type="button" class="pos-mini-tab" :class="{ active: activeStatus === 'shipping' }" data-status="shipping" @click="activeStatus = 'shipping'">Đang giao ({{ rows.filter(o => o.status === 'shipping').length }})</button>
              <button type="button" class="pos-mini-tab" :class="{ active: activeStatus === 'completed' }" data-status="completed" @click="activeStatus = 'completed'">Đã giao ({{ rows.filter(o => o.status === 'completed').length }})</button>
            </div>
          </div>
          <div class="pos-table-wrap" style="overflow-x: auto">
            <table class="pos-table">
              <thead>
                <tr>
                  <th>Mã đơn</th>
                  <th>Khách hàng</th>
                  <th>Sản phẩm</th>
                  <th>Tổng tiền</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="o in filteredOrders()" :key="o.id" @click="openOrder(o)" class="receipt-ticket--clickable">
                  <td class="mono" style="font-weight:800;color:var(--text-ink);">{{ o.id }}</td>
                  <td style="font-weight:700;color:var(--text-ink);">{{ o.recipient }}</td>
                  <td>{{ o.items.map(i => i.productId).join(", ") }}</td>
                  <td class="mono" style="font-weight:800;color:var(--text-ink);">{{ o.total.toLocaleString("vi-VN") }}₫</td>
                  <td>
                    <span class="tag-pos" :class="`tag-pos--${statusLabels[o.status]?.variant || 'coral'}`">{{ statusLabels[o.status]?.label || o.status }}</span>
                  </td>
                  <td @click.stop>
                    <div class="act-group">
                      <button v-if="o.status === 'pending'" type="button" class="act-btn act-btn--go" @click="change(o.id, 'confirmed')">Duyệt</button>
                      <button type="button" class="act-btn" @click="openOrder(o)">Bill 80mm</button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="table-foot-summary">
            <span>Ca trực POS_01 • Admin: Cường</span>
            <span style="color:var(--neon);">TỔNG GIÁ TRỊ LỌC: <b>{{ filteredOrders().reduce((s, o) => s + o.total, 0).toLocaleString("vi-VN") }}₫</b></span>
          </div>
        </section>
      </AdminShell>

      <div class="pos-drawer-backdrop" id="posDrawer" :class="{ open: panelOpen }" @click.self="closePanel">
        <aside class="pos-right-panel" role="dialog" aria-modal="true" aria-labelledby="panelTitle">
          <div class="pos-panel-head">
            <h3 id="panelTitle">{{ selectedOrder ? 'BIEN_LAI_80MM // ' + selectedOrder.id : '' }}</h3>
            <button type="button" class="act-btn" @click="closePanel">✕</button>
          </div>
          <div class="pos-panel-body" v-if="selectedOrder">
            <div class="receipt-80mm">
              <div class="r80-store-head">
                <div class="r80-logo-badge">DOP&nbsp;MART&nbsp;SYSTEM</div>
                <div style="font-size:10px;color:#334155;font-weight:700;">QUẦY POS_01 • 128 NGUYỄN TRÃI</div>
              </div>
              <div class="r80-title">PHIẾU THANH TOÁN BÁN LẺ</div>
              <div class="r80-status-stamp" :class="`r80-status-stamp--${statusLabels[selectedOrder.status]?.variant || 'coral'}`">
                <span>TRẠNG THÁI BILL</span>
                <span>{{ statusLabels[selectedOrder.status]?.label || selectedOrder.status }}</span>
              </div>
              <div class="r80-meta-grid">
                <div class="r80-meta-row"><span>Số hóa đơn:</span><b>{{ selectedOrder.id }}</b></div>
                <div class="r80-meta-row"><span>Khách hàng:</span><b>{{ selectedOrder.recipient }}</b></div>
                <div class="r80-meta-row"><span>Tổng tiền:</span><b>{{ selectedOrder.total.toLocaleString("vi-VN") }}₫</b></div>
              </div>
              <div v-for="i in selectedOrder.items" class="r80-item" :key="i.id">
                <span>{{ i.productId }} (×{{ i.quantity }})</span>
                <b>{{ (i.unitPrice * i.quantity).toLocaleString("vi-VN") }}₫</b>
              </div>
              <div class="r80-grand-total">
                <span>TỔNG CỘNG</span>
                <span>{{ selectedOrder.total.toLocaleString("vi-VN") }}₫</span>
              </div>
            </div>
          </div>
          <div class="pos-panel-foot">
            <button type="button" class="pos-btn" @click="closePanel">Đóng</button>
            <button type="button" class="pos-btn pos-btn--neon" @click="closePanel">In bill 80mm</button>
          </div>
        </aside>
      </div>
      <div class="pos-toast" id="posToast">POS_ORDERS_READY</div>
    </template>

<style scoped>
/* Orders row hover enhancement */
.receipt-ticket--clickable:hover,
.receipt-ticket--clickable:focus-visible {
  transform: translateY(-2px);
  border-top-color: var(--line-neon-hover);
  border-right-color: var(--line-neon-hover);
  border-bottom-color: var(--line-neon-hover);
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

.pos-alert-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 9px;
  font-size: var(--fs-xs);
  font-weight: 600;
  line-height: 1.45;
}
.pos-alert-bar--coral {
  background: rgba(255, 107, 87, 0.11);
  border-top: 1.5px dashed var(--line-coral);
  border-right: 1.5px dashed var(--line-coral);
  border-bottom: 1.5px dashed var(--line-coral);
  border-left: 4px solid var(--coral);
  color: var(--text-sub);
}
.pos-alert-bar--amber {
  background: rgba(255, 196, 68, 0.11);
  border-top: 1.5px dashed var(--line-amber);
  border-right: 1.5px dashed var(--line-amber);
  border-bottom: 1.5px dashed var(--line-amber);
  border-left: 4px solid var(--amber);
  color: var(--text-sub);
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.08s !important;
    animation-delay: 0s !important;
    transition-duration: 0.08s !important;
    transition-delay: 0s !important;
  }
}

.pos-table th {
  position: sticky;
  top: 0;
  z-index: 1;
  background-color: var(--surface-pos);
}

.pos-toast {
  transition: opacity 0.2s ease, transform 0.2s ease;
}
</style>