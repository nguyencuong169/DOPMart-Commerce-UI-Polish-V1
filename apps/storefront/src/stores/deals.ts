import { defineStore } from 'pinia';
import { reactive, computed, watch } from 'vue';
import { products, loading, error, loadProducts } from './catalog';
import { normalizeVoucher } from '../utils/savedVouchers';
import * as customer from '../services/customer';

export { products, loading, error, loadProducts };
export const dealsState = reactive({
  category: 'all',
  saved: [] as string[],
  status: new Map<string, string>(),
  walletLoading: false,
  walletError: '',
  walletBusy: false,
});

let sessionEpoch = 0;
let requestSequence = 0;

export async function loadSavedVouchers() {
  if (!customer.connected.value) return;
  const epoch = sessionEpoch;
  const sequence = ++requestSequence;
  dealsState.walletLoading = true;
  dealsState.walletError = '';
  try {
    const rows = await customer.request<{ promotionCode: string; status: string }[]>('/commerce/saved-vouchers');
    if (epoch === sessionEpoch && sequence === requestSequence) {
      dealsState.status = new Map(rows.map(row => [row.promotionCode, row.status]));
      dealsState.saved = rows.map(row => row.promotionCode);
    }
  } catch {
    if (epoch === sessionEpoch && sequence === requestSequence) {
      dealsState.walletError = 'Chưa tải được mã đã lưu.';
    }
  } finally {
    if (epoch === sessionEpoch && sequence === requestSequence) dealsState.walletLoading = false;
  }
}

watch(customer.connected, connected => {
  sessionEpoch++;
  dealsState.status.clear();
  dealsState.saved = [];
  dealsState.walletLoading = false;
  dealsState.walletBusy = false;
  dealsState.walletError = '';
  if (connected) void loadSavedVouchers();
}, { immediate: true, flush: 'sync' });

async function mutateSavedVoucher(raw: string, method: 'PUT' | 'DELETE') {
  const code = normalizeVoucher(raw);
  if (!customer.connected.value || dealsState.walletBusy || !code || code.length > 50) return false;
  const epoch = sessionEpoch;
  dealsState.walletBusy = true;
  try {
    await customer.request('/commerce/saved-vouchers/' + encodeURIComponent(code), method);
    if (epoch !== sessionEpoch) return false;
    dealsState.saved = method === 'DELETE'
      ? dealsState.saved.filter(value => value !== code)
      : [code, ...dealsState.saved.filter(value => value !== code)];
    await loadSavedVouchers();
    return epoch === sessionEpoch;
  } catch {
    return false;
  } finally {
    if (epoch === sessionEpoch) dealsState.walletBusy = false;
  }
}
export const saveVoucher = (code: string) => mutateSavedVoucher(code, 'PUT');
export const removeSavedVoucher = (code: string) => mutateSavedVoucher(code, 'DELETE');

export const hotItems = computed(() => products.filter(p =>
  p.oldPrice != null && p.oldPrice > p.price &&
  (dealsState.category === 'all' || p.category === dealsState.category),
));
export const useDealsStore = defineStore('deals', () => ({ dealsState, products, loading, error, hotItems, loadProducts }));
