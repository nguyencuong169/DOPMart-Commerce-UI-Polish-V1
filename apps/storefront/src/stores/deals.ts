import { defineStore } from 'pinia';
import { reactive, computed, ref, watch } from 'vue';
import { products, loading, error, loadProducts } from './catalog';
import { normalizeVoucher, voucherStatus, type VoucherStatus } from '../utils/savedVouchers';
import * as customer from '../services/customer';

export { products, loading, error, loadProducts };
type WalletOffer = { code: string; status: VoucherStatus; endsAt: string | null; dailyLimitResetsAt?:string; ownUses?:number|null; saved?:boolean };
const verifiesWallet = __STOREFRONT_DESIGN__ !== 'v2';
export const dealsState = reactive({
  category: 'all',
  saved: [] as string[],
  offers: new Map<string, WalletOffer>(),
  walletLoading: false,
  walletError: '',
  walletBusy: false,
  mutationError: '',
});

// Saved codes keep their order. The account catalog supplies availability, never the final quote.
const now = ref(Date.now());
let expiryTimer: ReturnType<typeof setTimeout> | undefined;
function trackExpiry() {
  clearTimeout(expiryTimer);
  now.value = Date.now();
  const ends = [...dealsState.offers.values()].flatMap(o => [Date.parse(o.endsAt || ''), Date.parse(o.dailyLimitResetsAt||'')]).filter(t => t > now.value);
  if (ends.length) expiryTimer = setTimeout(trackExpiry, Math.min(2147483647, Math.min(...ends) - now.value + 1));
}
export function voucherIssue(code: string) {
  if (!verifiesWallet) return '';
  const offer = dealsState.offers.get(code);
  if (!offer) return dealsState.saved.includes(code) ? 'Không còn khả dụng' : '';
  if (offer.endsAt && Date.parse(offer.endsAt) <= now.value) return voucherStatus.expired;
  if (offer.status==='daily-limit' && offer.dailyLimitResetsAt && Date.parse(offer.dailyLimitResetsAt)<=now.value) return '';
  return offer.status === 'available' ? '' : voucherStatus[offer.status];
}
export const usableSavedCodes = computed(() => dealsState.saved.filter(code => !voucherIssue(code)));

export const walletCodes = computed(() => {
  const codes=[...new Set([...dealsState.saved,...[...dealsState.offers.values()].filter(o=>(o.ownUses??0)>0).map(o=>o.code)])];
  const groups={available:[] as string[],used:[] as string[],expired:[] as string[]};
  for(const code of codes){
    const offer=dealsState.offers.get(code), issue=voucherIssue(code);
    if(issue===voucherStatus.used || (!dealsState.saved.includes(code)&&(offer?.ownUses??0)>0))groups.used.push(code);
    else if(issue && issue!==voucherStatus['daily-limit'])groups.expired.push(code);
    else groups.available.push(code);
  }
  return groups;
});
let sessionEpoch = 0;
let requestSequence = 0;

export async function loadSavedVouchers() {
  if (!customer.connected.value) return false;
  const epoch = sessionEpoch;
  const sequence = ++requestSequence;
  dealsState.walletLoading = true;
  dealsState.walletError = '';
  try {
    const rows = await customer.request<{ promotionCode: string }[]>('/commerce/saved-vouchers');
    const catalog = verifiesWallet && (__STOREFRONT_DESIGN__ === "v1" || rows.length)
      ? await customer.request<{offers: WalletOffer[]}>('/commerce/voucher-catalog')
      : { offers: [] };
    if (epoch === sessionEpoch && sequence === requestSequence) {
      dealsState.offers = new Map(catalog.offers.map(offer => [offer.code, offer]));
      trackExpiry();
      dealsState.saved = rows.map(row => row.promotionCode);
      return true;
    }
    return false;
  } catch {
    if (epoch === sessionEpoch && sequence === requestSequence) {
      dealsState.walletError = 'Chưa tải được mã đã lưu.';
    }
    return false;
  } finally {
    if (epoch === sessionEpoch && sequence === requestSequence) dealsState.walletLoading = false;
  }
}

watch(customer.connected, connected => {
  sessionEpoch++;
  dealsState.saved = [];
  dealsState.offers.clear();
  clearTimeout(expiryTimer);
  dealsState.walletLoading = false;
  dealsState.walletBusy = false;
  dealsState.walletError = '';
  dealsState.mutationError = '';
  if (connected) void loadSavedVouchers();
}, { immediate: true, flush: 'sync' });

async function mutateSavedVoucher(raw: string, method: 'PUT' | 'DELETE') {
  const code = normalizeVoucher(raw);
  if (!customer.connected.value || dealsState.walletBusy || !code || code.length > 50) return false;
  const epoch = sessionEpoch;
  dealsState.walletBusy = true;
  dealsState.mutationError = '';
  try {
    await customer.request('/commerce/saved-vouchers/' + encodeURIComponent(code), method);
    if (epoch !== sessionEpoch) return false;
    dealsState.saved = method === 'DELETE'
      ? dealsState.saved.filter(value => value !== code)
      : [code, ...dealsState.saved.filter(value => value !== code)];
    await loadSavedVouchers();
    return epoch === sessionEpoch;
  } catch (error) {
    const status = (error as {status?: number})?.status;
    if(epoch===sessionEpoch)dealsState.mutationError=(error as {customerMessage?:string})?.customerMessage??"";
    // A timeout or dropped response can occur after the idempotent write committed.
    // Re-read the wallet, never automatically replay the mutation.
    if (__STOREFRONT_DESIGN__ === 'v1' && epoch === sessionEpoch && customer.connected.value &&
        (status === undefined || status >= 500)) {
      const confirmed = await loadSavedVouchers();
      if (confirmed && epoch === sessionEpoch)
        return method === 'PUT' ? dealsState.saved.includes(code) : !dealsState.saved.includes(code);
    }
    return false;
  } finally {
    if (epoch === sessionEpoch) dealsState.walletBusy = false;
  }
}
export const saveVoucher = (code: string) => mutateSavedVoucher(code, 'PUT');
export const removeSavedVoucher = (code: string) => mutateSavedVoucher(code, 'DELETE');

export const hotItems = computed(() => products.filter(p =>
  p.oldPrice != null && p.oldPrice > p.price &&
  (__STOREFRONT_DESIGN__ !== 'v1' || p.category !== 'combo') &&
  (dealsState.category === 'all' || p.category === dealsState.category),
));
export const useDealsStore = defineStore('deals', () => ({ dealsState, products, loading, error, hotItems, loadProducts }));
