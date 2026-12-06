<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useAdmin } from '../store';
import { money } from '../domain';
import PosError from '../components/common/PosError.vue';
import PosSkeleton from '../components/common/PosSkeleton.vue';

const s = useAdmin();
const combos = computed(() => s.combos);
const comboCount = computed(() => combos.value.length);
const comboSets = computed(() => combos.value.reduce((n, c) => n + Math.max(0, c.availableSets), 0));
const comboSavings = computed(() => combos.value.reduce((n, c) => n + Math.max(0, c.totalDiscount ?? 0), 0));
let loaded = false;
async function load() {
  try {
    await s.loadCombos();
  } catch {
    // comboError already set by the store; shown via PosError v-if="s.comboError"
  } finally {
    loaded = true;
  }
}
onMounted(load);
</script>
<template>
  <PosError v-if="s.comboError" :message="s.comboError" tone="coral" />
  <PosSkeleton v-if="!loaded && !s.comboError" :lines="2" :blocks="1" />
  <div v-if="loaded && !s.comboError" class="pos-workspace">
    <div class="pos-head-row">
      <div>
        <h1>DOP&nbsp;Mart • Gói Combo</h1>
        <p>Đóng gói nhiều SKU thành gói Combo bán nhanh tại quầy • Tự phân bổ giá từng món trên Bill&nbsp;80mm</p>
      </div>
      <div class="pos-header-search">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <input type="text" class="pos-search" aria-label="Tìm tên combo, mã SKU thành phần…" placeholder="Tìm tên combo, mã SKU thành phần…">
        <span class="pos-kbd">/</span>
      </div>
      <div class="pos-head-actions">
        <div class="pos-period-group">
          <button type="button" class="pos-period-btn active" data-period="today">Hôm nay</button>
          <button type="button" class="pos-period-btn" data-period="week">7 ngày</button>
          <button type="button" class="pos-period-btn" data-period="month">Tháng 12</button>
        </div>
        <button type="button" class="pos-btn pos-btn--amber">+ Tạo Combo</button>
      </div>
    </div>

    <div class="pos-alert-bar pos-alert-bar--amber">
      <span><b>Logic Combo:</b> Suất khả dụng = <b>MIN(Tồn kho từng SKU / Số lượng trong gói)</b> • Tự khóa khi bất kỳ SKU thành phần nào hết hàng • Tiết kiệm hôm nay: <b>{{ money(comboSavings) }}</b></span>
      <button type="button" class="act-btn act-btn--go">Xem bill Combo mẫu</button>
    </div>

    <section class="pos-kpis" aria-label="Chỉ số gói Combo">
      <div class="receipt-ticket" style="cursor:default">
        <div class="kpi-code"><span>COM_01 // LIVE</span><span>POS_01</span></div>
        <div class="kpi-title">Gói Combo đang mở bán</div>
        <div class="kpi-num">{{ comboCount }} gói</div>
        <div class="kpi-foot"><span class="tag-pos tag-pos--neon">MỞ BÁN</span></div>
      </div>
      <div class="receipt-ticket receipt-ticket--amber" style="cursor:default">
        <div class="kpi-code"><span>COM_02 // SETS</span><span style="color:var(--amber);">SUẤT</span></div>
        <div class="kpi-title">Tổng suất Combo khả dụng</div>
        <div class="kpi-num">{{ comboSets }} suất</div>
        <div class="kpi-foot"><span class="tag-pos tag-pos--amber">TỪNG SKU</span></div>
      </div>
      <div class="receipt-ticket" style="cursor:default">
        <div class="kpi-code"><span>COM_03 // SAVED</span><span>80MM</span></div>
        <div class="kpi-title">Tiết kiệm qua Combo hôm nay</div>
        <div class="kpi-num">{{ money(comboSavings) }}</div>
        <div class="kpi-foot"><span class="tag-pos tag-pos--sky">PHÂN BỔ TỪNG MÓN</span></div>
      </div>
    </section>

    <section class="receipt-ticket receipt-ticket--amber receipt-ticket--fit">
      <div class="panel-head">
        <div>
          <h2>[DANH_SACH_GOI_COMBO_SAN_PHAM_POS]</h2>
          <p>Gộp nhiều SKU thành gói Combo • Phân bổ tiền giảm từng món • Khung giờ Available &amp; Tồn kho khả dụng</p>
        </div>
        <span class="tag-pos tag-pos--amber">{{ comboCount }} / {{ comboCount }} COMBO</span>
      </div>

      <div class="filter-toolbar">
        <div class="pos-mini-tabs">
          <button type="button" class="pos-mini-tab active">Tất cả (<span>{{ comboCount }}</span>)</button>
          <button type="button" class="pos-mini-tab">Còn hàng (<span>{{ comboSets }}</span>)</button>
          <button type="button" class="pos-mini-tab">Hết hàng (<span>0</span>)</button>
        </div>
        <select class="pos-filter-select" aria-label="Lọc gói Combo">
          <option value="all">Tất cả gói</option>
          <option value="available">Có suất sẵn sàng</option>
          <option value="out">Hết hàng / khóa bán</option>
        </select>
      </div>

      <div class="pos-table-wrap" style="overflow-x: auto">
        <table class="pos-table">
          <thead style="position: sticky; top: 0">
            <tr>
              <th>Mã Combo</th>
              <th>Tên gói &amp; Thành phần SKU</th>
              <th>Giá lẻ → Giá Combo</th>
              <th>Suất khả dụng</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in combos" :key="c.id">
              <td class="mono" style="color:var(--neon);font-weight:800;">{{ c.code }}</td>
              <td>
                <div style="font-weight:700;color:var(--text-ink);">{{ c.name }}</div>
                <div class="mono" style="font-size:var(--fs-2xs);color:var(--text-dim);">{{ c.itemsResolved?.map((i:any)=>i.name).join(' + ') || '—' }}</div>
              </td>
              <td>
                <div class="mono" style="font-weight:800;color:var(--text-ink);">{{ money(c.comboPrice) }}</div>
                <div v-if="c.totalRetail" class="mono" style="font-size:var(--fs-2xs);color:var(--text-dim);text-decoration:line-through;">{{ money(c.totalRetail) }}</div>
              </td>
              <td class="mono" style="font-weight:800;color:var(--text-ink);">{{ c.availableSets }} suất</td>
              <td>
                <span class="tag-pos" :class="c.isActive ? 'tag-pos--neon' : 'tag-pos--coral'">{{ c.isActive ? 'Còn hàng' : 'Hết hàng' }}</span>
              </td>
              <td>
                <div class="act-group">
                  <button type="button" class="act-btn act-btn--go">Xem chi tiết</button>
                  <button type="button" class="act-btn">Ứng dụng</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="mobile-cards-list pos-empty-state" v-if="comboCount === 0">
        <div class="m-order-card">
          <div class="m-order-top">
            <span class="mono" style="font-weight:800;color:var(--text-ink);">Chưa có combo</span>
            <span class="tag-pos tag-pos--sky">TRỐNG</span>
          </div>
          <div style="font-size:var(--fs-xs);color:var(--text-dim);">Tạo gói Combo đầu tiên từ danh mục sản phẩm.</div>
          <div class="m-order-foot">
            <span class="mono" style="font-weight:800;color:var(--neon);">0 suất</span>
            <button type="button" class="act-btn act-btn--go">+ Tạo Combo</button>
          </div>
        </div>
      </div>
      <div class="mobile-cards-list pos-empty-state" v-else>
        <div v-for="c in combos" :key="c.id" class="m-order-card">
          <div class="m-order-top">
            <span class="mono" style="font-weight:800;color:var(--text-ink);">{{ c.code }} • {{ c.name }}</span>
            <span class="tag-pos" :class="c.isActive ? 'tag-pos--neon' : 'tag-pos--coral'">{{ c.isActive ? 'Còn hàng' : 'Hết hàng' }}</span>
          </div>
          <div style="font-size:var(--fs-xs);color:var(--text-dim);">{{ c.itemsResolved?.length }} SKU • {{ money(c.comboPrice) }}</div>
          <div class="m-order-foot">
            <span class="mono" style="font-weight:800;color:var(--neon);">{{ c.availableSets }} suất • tiết kiệm {{ money(c.totalDiscount ?? 0) }} / gói</span>
            <button type="button" class="act-btn act-btn--go">Ứng dụng</button>
          </div>
        </div>
      </div>

      <div class="table-foot-summary">
        <span>Suất Combo khả dụng = MIN(Tồn kho từng SKU / Số lượng trong Combo) • Tự phân bổ giá từng món trên Bill&nbsp;80mm</span>
        <span style="color:var(--amber);">TIẾT KIỆM QUA COMBO: <b>{{ money(comboSavings) }}</b></span>
      </div>
    </section>
  </div>
</template>

<style scoped>
.muted {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--fs-xs);
  color: var(--text-dim);
  font-weight: 600;
}
.pos-empty-state {
  display: flex !important;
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
