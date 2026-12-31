import { defineStore } from 'pinia';
import { reactive, computed, ref, watch } from 'vue';
import { products, loading, error, loadProducts, listingDiscount, hasCatalogSnapshot } from './catalog';
import { normalizeVoucher, voucherStatus, type VoucherStatus } from '../utils/savedVouchers';
import * as customer from '../services/customer';
import { validPartnerVoucherSnapshot } from '../utils/promoSpotlight';

export { products, loading, error, loadProducts };
export const dealsOffline=ref(false);
export const dealsBrowsePurchaseReason=computed(()=>dealsOffline.value?'Mất kết nối mạng':
  error.value?'Chưa cập nhật được sản phẩm':loading.value||!hasCatalogSnapshot.value?'Đang cập nhật sản phẩm':'');

export type WalletOffer = { code: string; kind?:string|null; value?:number|null; minimum?:number|null; accountLimit?:number; status: VoucherStatus; endsAt: string | null; dailyLimitResetsAt?:string; dailyAccountLimited?:boolean; ownUses?:number|null; saved?:boolean };
export type PartnerOffer=WalletOffer & {id:string;partnerStoreId:string;issuerName:string;logoPath?:string|null;storeOpen:boolean;lastDiscount?:number};
const verifiesWallet = __STOREFRONT_DESIGN__ !== 'v2';
export const dealsState = reactive({
  category: 'all',
  saved: [] as string[],
  offers: new Map<string, WalletOffer>(),
  partnerOffers: [] as PartnerOffer[],
  partnerLoading:false,
  partnerError:"",
  walletLoading: false,
  walletError: '',
  walletBusy: false,
  mutationError: '',
  mutationUncertain: false,
});

// Saved codes keep their order. The account catalog supplies availability, never the final quote.
const now = ref(Date.now());
let expiryTimer: ReturnType<typeof setTimeout> | undefined;
function trackExpiry() {
  clearTimeout(expiryTimer);
  now.value = Date.now();
  const ends = [...dealsState.offers.values(),...dealsState.partnerOffers].flatMap(o => [Date.parse(o.endsAt || ''), Date.parse(o.dailyLimitResetsAt||'')]).filter(t => t > now.value);
  if (ends.length) expiryTimer = setTimeout(trackExpiry, Math.min(2147483647, Math.min(...ends) - now.value + 1));
}
export function partnerVoucherIssue(offer:PartnerOffer) {
  if(offer.endsAt&&Date.parse(offer.endsAt)<=now.value)return voucherStatus.expired;
  return offer.status==='available'?'':voucherStatus[offer.status];
}
export function availablePartnerVouchers(storeId?:string){
  return dealsState.partnerOffers.filter(p=>(!storeId||p.partnerStoreId===storeId)&&!partnerVoucherIssue(p))
    .sort((a,b)=>Number(!!b.saved)-Number(!!a.saved)||a.minimum!-b.minimum!||a.code.localeCompare(b.code));
}
export const partnerWalletCodes=computed(()=>{
  const groups={available:[] as PartnerOffer[],used:[] as PartnerOffer[],expired:[] as PartnerOffer[]};
  for(const offer of dealsState.partnerOffers){
    if(!offer.saved&&!(offer.ownUses??0))continue;
    const issue=partnerVoucherIssue(offer);
    if(issue===voucherStatus.used||(!offer.saved&&(offer.ownUses??0)>0))groups.used.push(offer);
    else if(issue)groups.expired.push(offer);
    else groups.available.push(offer);
  }
  return groups;
});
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
let partnerSeq=0;
let partnerPromise:Promise<boolean>|undefined;
let partnerTrailing:Promise<boolean>|undefined;
let partnerAbort:AbortController|undefined;
export function loadPartnerVouchers(force=false):Promise<boolean>{
  if(!verifiesWallet)return Promise.resolve(false);
  // A forced invalidation may need a fresh read after the current request,
  // but never overlap the two reads or create N copies on a click burst.
  if(__STOREFRONT_DESIGN__==='v1'&&partnerPromise){
    if(!force)return partnerTrailing??partnerPromise;
    if(!partnerTrailing){
      const epoch=sessionEpoch;
      const queued=partnerPromise.then(()=>{
        if(partnerTrailing===queued)partnerTrailing=undefined;
        return epoch===sessionEpoch?loadPartnerVouchers():false;
      });
      partnerTrailing=queued;
    }
    return partnerTrailing;
  }
  if(partnerPromise&&!force)return partnerPromise;
  const epoch=sessionEpoch,seq=++partnerSeq;
  dealsState.partnerLoading=true;
  dealsState.partnerError="";
  const controller=new AbortController();
  if(__STOREFRONT_DESIGN__==='v1')partnerAbort=controller;
  const request=customer.request<PartnerOffer[]>('/commerce/partner-voucher-catalog','GET',undefined,controller.signal).then(rows=>{
    if(epoch!==sessionEpoch||seq!==partnerSeq)return false;
    if(!Array.isArray(rows)||(__STOREFRONT_DESIGN__==='v1'&&!validPartnerVoucherSnapshot(rows)))throw Error("Invalid partner coupon catalog");
    dealsState.partnerOffers=rows;trackExpiry();return true;
  }).catch(()=>{
    if(epoch===sessionEpoch&&seq===partnerSeq)dealsState.partnerError="Chưa tải được voucher gian hàng.";
    return false;
  }).finally(()=>{
    if(seq===partnerSeq){dealsState.partnerLoading=false;partnerPromise=undefined;partnerAbort=undefined;}
  });
  partnerPromise=request;
  return request;
}

export async function loadSavedVouchers() {
  if (!customer.connected.value) return false;
  const epoch = sessionEpoch;
  const sequence = ++requestSequence;
  dealsState.walletLoading = true;
  const partnerLoad=loadPartnerVouchers();
  dealsState.walletError = '';
  try {
    const rows = await customer.request<{ promotionCode: string }[]>('/commerce/saved-vouchers');
    const catalog = verifiesWallet
      ? await customer.request<{offers: WalletOffer[]}>('/commerce/voucher-catalog')
      : { offers: [] };
    await partnerLoad;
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

// Broadcast invalidation only (no voucher code, account details or balance).
// Reads always come from the server of this tab's verified session.
const walletChangeKey='dopmart.voucher-wallet.changed.v1';
let refreshQueued=false;
let commerceWalletTimer: ReturnType<typeof setTimeout> | undefined;
function drainWalletRefresh(){
  if(!refreshQueued||!customer.connected.value||dealsState.walletBusy||dealsState.walletLoading)return;
  refreshQueued=false;
  // Invalidate any in-flight partner-only read that started before the event.
  void loadPartnerVouchers(true);
  void loadSavedVouchers();
}
export function refreshVoucherWallet(){
  if(!verifiesWallet||!customer.connected.value)return;
  refreshQueued=true;drainWalletRefresh();
}
function publishWalletChange(){
  if(!verifiesWallet||typeof window==='undefined')return;
  try{localStorage.setItem(walletChangeKey,Date.now()+':'+Math.random());}catch{/* Focus/reconnect still re-reads. */}
}
export function voucherWalletChanged(){
  if(!verifiesWallet||!customer.connected.value)return;
  publishWalletChange();refreshVoucherWallet();
}
if(verifiesWallet&&typeof window!=='undefined'){
  if(__STOREFRONT_DESIGN__==='v1') customer.subscribeCustomerCommerce(kind => {
    if((kind!=='customer-wallet'&&kind!=='customer-resync') || !/\/(account|deals|cart|checkout|group-order|partner-stores)(?:\/|$)/.test(window.location.pathname)) return;
    clearTimeout(commerceWalletTimer);
    commerceWalletTimer=setTimeout(refreshVoucherWallet,80);
  });
  window.addEventListener('storage',event=>{if(event.key===walletChangeKey)refreshVoucherWallet();});
  const refreshVisibleWallet=()=>{
    if(document.visibilityState!=='visible')return;
    // Deals already revalidates its public promotion catalogue on these events.
    if(/\/(account|cart|checkout|group-order|partner-stores)(?:\/|$)/.test(window.location.pathname))refreshVoucherWallet();
  };
  window.addEventListener('focus',refreshVisibleWallet);
  window.addEventListener('online',refreshVisibleWallet);
  document.addEventListener('visibilitychange',refreshVisibleWallet);
  watch(()=>[dealsState.walletBusy,dealsState.walletLoading],drainWalletRefresh,{flush:'post'});
}
watch(customer.connected, connected => {
  sessionEpoch++;
  clearTimeout(commerceWalletTimer);
  refreshQueued=false;
  dealsState.saved = [];
  dealsState.offers.clear();
  partnerSeq++;partnerAbort?.abort();partnerAbort=undefined;partnerPromise=undefined;partnerTrailing=undefined;dealsState.partnerOffers=[];dealsState.partnerLoading=false;dealsState.partnerError="";
  clearTimeout(expiryTimer);
  dealsState.walletLoading = false;
  dealsState.walletBusy = false;
  dealsState.walletError = '';
  dealsState.mutationError = '';
  dealsState.mutationUncertain = false;
  if (connected) void loadSavedVouchers();
}, { immediate: true, flush: 'sync' });

async function mutateSavedVoucher(raw: string, method: 'PUT' | 'DELETE') {
  const code = normalizeVoucher(raw);
  if (!customer.connected.value || dealsState.walletBusy || !code || code.length > 50) return false;
  const epoch = sessionEpoch;
  dealsState.walletBusy = true;
  dealsState.mutationError = '';
  dealsState.mutationUncertain = false;
  try {
    await customer.request('/commerce/saved-vouchers/' + encodeURIComponent(code), method);
    if (epoch !== sessionEpoch) return false;
    dealsState.saved = method === 'DELETE'
      ? dealsState.saved.filter(value => value !== code)
      : [code, ...dealsState.saved.filter(value => value !== code)];
    publishWalletChange();
    await loadSavedVouchers();
    return epoch === sessionEpoch;
  } catch (error) {
    const status = (error as {status?: number})?.status;
    if(epoch===sessionEpoch){dealsState.mutationError=(error as {customerMessage?:string})?.customerMessage??"";dealsState.mutationUncertain=status===undefined||status===408||status>=500;}
    // A timeout or dropped response can occur after the idempotent write committed.
    // Re-read the wallet, never automatically replay the mutation.
    if (verifiesWallet && epoch === sessionEpoch && customer.connected.value &&
        (status === undefined || status === 408 || status >= 500)) {
      const confirmed = await loadSavedVouchers();
      if (confirmed && epoch === sessionEpoch){
        const matched=method === 'PUT' ? dealsState.saved.includes(code) : !dealsState.saved.includes(code);
        if(matched){dealsState.mutationUncertain=false;publishWalletChange();}
        return matched;
      }
    }
    return false;
  } finally {
    if (epoch === sessionEpoch) dealsState.walletBusy = false;
  }
}
export const saveVoucher = (code: string) => mutateSavedVoucher(code, 'PUT');
export const removeSavedVoucher = (code: string) => mutateSavedVoucher(code, 'DELETE');

async function mutatePartnerVoucher(id:string,method:'PUT'|'DELETE'){
  if(!verifiesWallet||!customer.connected.value||dealsState.walletBusy||!id||id.startsWith('archived:'))return false;
  const epoch=sessionEpoch;
  dealsState.walletBusy=true;dealsState.mutationError="";dealsState.mutationUncertain=false;
  try{
    await customer.request('/commerce/saved-partner-vouchers/'+encodeURIComponent(id),method);
    if(epoch!==sessionEpoch)return false;
    const row=dealsState.partnerOffers.find(p=>p.id===id);
    if(row)row.saved=method==='PUT';
    publishWalletChange();
    await loadPartnerVouchers(true);
    return epoch===sessionEpoch;
  }catch(e){
    if(epoch!==sessionEpoch)return false;
    const detail=e as {status?:number;customerMessage?:string};
    dealsState.mutationError=detail.customerMessage??"";dealsState.mutationUncertain=detail.status===undefined||detail.status===408||detail.status>=500;
    if(detail.status===undefined||detail.status===408||detail.status>=500){
      if(await loadPartnerVouchers(true)&&epoch===sessionEpoch){
        const matched=Boolean(dealsState.partnerOffers.find(p=>p.id===id)?.saved)===(method==='PUT');
        if(matched){dealsState.mutationUncertain=false;publishWalletChange();}
        return matched;
      }
    }
    return false;
  }finally{if(epoch===sessionEpoch)dealsState.walletBusy=false;}
}
export const savePartnerVoucher=(id:string)=>mutatePartnerVoucher(id,'PUT');
export const removePartnerVoucher=(id:string)=>mutatePartnerVoucher(id,'DELETE');

export const hotItems = computed(() => products.filter(p =>
  listingDiscount(p) &&
  (__STOREFRONT_DESIGN__ !== 'v1' || p.category !== 'combo') &&
  (dealsState.category === 'all' || p.category === dealsState.category),
));
export const useDealsStore = defineStore('deals', () => ({ dealsState, products, loading, error, hotItems, loadProducts }));
