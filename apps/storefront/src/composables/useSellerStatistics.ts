import { onScopeDispose, ref, watch } from 'vue';
import type { SellerRequest } from './useSellerConsole';

export const sellerReportPeriods = [
  { id: 'today', label: 'Hôm nay' },
  { id: 'week', label: '7 ngày' },
  { id: 'month', label: 'Tháng này' },
] as const;
type Period = (typeof sellerReportPeriods)[number]['id'];
type Breakdown = { name: string | null; multiplier: number; quantity: number };
type Report = {
  period: Period; from: string; to: string; page: number; pageSize: number; totalProducts: number;
  totals: { completedOrders: number; baseUnits: number; netMerchandiseRevenue: number };
  products: { productId: string; name: string; baseUnits: number; units: Breakdown[] }[];
};

export const sellerCount = new Intl.NumberFormat('vi-VN').format;
export function sellerReportUnit(unit: Breakdown) {
  const label = unit.name || (unit.multiplier === 1 ? 'đơn vị lẻ' : 'quy cách');
  return sellerCount(unit.quantity) + ' ' + label + (unit.multiplier === 1 ? '' : ' × ' + sellerCount(unit.multiplier) + ' đơn vị lẻ');
}

export function useSellerStatistics(request: SellerRequest, enabled: () => boolean, expire?: () => void) {
  const period = ref<Period>('today'), report = ref<Report | null>(null);
  const busy = ref(false), error = ref('');
  const timeFmt = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short' });
  let revision = 0, requestedPage = 1;
  onScopeDispose(() => { revision++; });
  async function load(page = requestedPage) {
    if (!enabled()) return;
    requestedPage = page;
    const current = ++revision;
    busy.value = true;
    error.value = '';
    try {
      const result = await request<Report>('/seller/statistics?' + new URLSearchParams({ period: period.value, page: String(page) }));
      if (current === revision) { report.value = result; requestedPage = result.page; }
    } catch (e) {
      if (current === revision) {
        if (typeof e === 'object' && e !== null && 'status' in e && e.status === 401) expire?.();
        error.value = 'Không tải được thống kê. Vui lòng thử lại.';
      }
    } finally { if (current === revision) busy.value = false; }
  }
  watch([enabled, period], ([show]) => {
    revision++;
    requestedPage = 1;
    report.value = null;
    error.value = '';
    busy.value = false;
    if (show) void load();
  }, { immediate: true });
  function rangeLabel(from: string, to: string) {
    return timeFmt.format(new Date(from)) + ' – ' + timeFmt.format(new Date(Date.parse(to) - 1));
  }
  return { period, report, busy, error, load, rangeLabel };
}
