<script setup lang="ts">
import DopResponsiveFormSheet from "../components/common/DopResponsiveFormSheet.vue";
import { usePrepaidCatalogue } from "../composables/usePrepaidCatalogue";
import { useVisibleRefresh } from "../composables/useVisibleRefresh";
import { useCheckoutConnectivity } from "../composables/useCheckoutConnectivity";
import DopAsyncButton from "../components/common/DopAsyncButton.vue";
import DopTextField from "../components/common/DopTextField.vue";
import DopTaskHeading from "../components/common/DopTaskHeading.vue";
import { useFieldValidation } from "../composables/useFieldValidation";
import V1ConfirmationDialog from '../components/common/V1ConfirmationDialog.vue';
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { ArrowRight, Check, ChevronDown, ClipboardList, Gift, Info, LockKeyhole, Sparkles, UserRound, WalletCards, Wallet, X } from "@lucide/vue";
import BreadcrumbTrail from "../components/common/BreadcrumbTrail.vue";
import GiftShareFields from "../components/prepaid/GiftShareFields.vue";
import { copyText } from "../../../clipboard-copy";
import * as customer from "../services/customer";
import { auth } from "../stores/auth";
import { formatMoney } from "../utils/formatMoney";
import { formatViDateTime } from "../utils/formatDate";
import EmptyState from "../components/common/EmptyState.vue";
import { createId } from "../utils/createId";
import { readPendingPrepaid, markPendingPrepaid, finishPendingPrepaid, readPendingClaim, markPendingClaim, finishPendingClaim, type PendingPrepaid } from "../utils/pendingPrepaid";
import {
  parsePrepaidGiftFragment, prepaidClaimAnchor, prepaidGiftPath, prepaidRoute, featuredV1GiftPlans, v1GiftHeroName, v1BreakName, isV1GiftConcept, type V1GiftConcept, v1GiftDenomination as v1Denomination,
  type PrepaidCard, type PrepaidEntry, type PrepaidPlan, type PrepaidPurchase, type PrepaidWallet,
} from "../utils/prepaidCards";
import { prepaidPageDestination } from '../utils/notificationDestination';
import { giftInput, giftStates, readPrepaidWallet, readPrepaidHistory, samePrepaidCard, prepaidCardFilter, type PrepaidCardFilter } from '../../../prepaid-commerce';

const V1GiftEmptyHairline = __STOREFRONT_DESIGN__ === 'v1' ? defineAsyncComponent(() => import('../components/prepaid/V1GiftEmptyHairline.vue')) : undefined;
const prepaidBreadcrumbParents = [{ label: 'Ưu đãi', to: '/deals' }];
const rosetteAngles = [0, 30, 60, 90, 120, 150];
const contentsStyle = { display: 'contents' };
const reserveRetryLabels = ['Đang tải…', 'Thử lại'];
const reserveProfileCheckLabels = ['Đang kiểm tra…', 'Kiểm tra lại tài khoản'];
const reservePurchaseRetryLabels = ['Đang kiểm tra…', 'Đang ghi nhận…', 'Thử lại yêu cầu'];
const reserveCopyRequestLabels = ['Đang sao chép…', 'Đã sao chép', 'Sao chép mã yêu cầu'];
const reservePurchaseLabels = ['Đang kiểm tra…', 'Đăng nhập để mua thẻ', 'Đang ghi nhận…', 'Tạo yêu cầu mua'];
const reservePurchaseMobileLabels = ['Đang kiểm tra…', 'Đang ghi nhận…', 'Đăng nhập để mua', 'Tạo yêu cầu'];
const reserveWalletCheckLabels = ['Đang kiểm tra…', 'Kiểm tra lại ví'];
const reserveClaimLabels = ['Đang nhận…', 'Nhận thẻ vào tài khoản này', 'Lưu mã và đăng nhập'];
const reserveRefreshLabels = ['Đang làm mới…', 'Làm mới'];
const reserveHistoryMoreLabels = ['Đang tải…', 'Xem giao dịch cũ hơn'];
const reserveCopyCodeLabels = ['Đang sao chép…', 'Đã sao chép', 'Sao chép mã'];

const recipient=ref(''),confirming=ref(''),managing=ref(false),manageError=ref(''),manageNotice=ref('')
async function manage(row:PrepaidPurchase){
  if(managing.value || networkLocked.value || (v1 && (walletError.value || walletBlockingRead.value || pendingExpired(row,Date.now()))))return
  if(v1 && confirming.value===row.id && loadingWallet.value)return
  manageError.value=''
  manageNotice.value=''
  if(confirming.value!==row.id){confirming.value=row.id;return}
  const revision=customer.sessionRevision()
  managing.value=true
  try{
    await customer.request('/commerce/prepaid/purchases/'+encodeURIComponent(row.id)+(row.claimCode?'/rotate':'/cancel'),'POST',row.claimCode?{code:row.claimCode}:{})
    if(!sameSession(revision))return
    visibleGift.value=''
    confirming.value=''
    await loadWallet()
  }catch{
    if(!sameSession(revision))return
    if(v1){
      const fresh=await loadWallet()
      if(!sameSession(revision))return
      const updated=fresh?.purchases.find(p=>p.id===row.id)
      if(updated && (row.claimCode ? !!updated.claimCode && updated.claimCode!==row.claimCode : updated.status==='CANCELLED')){
        visibleGift.value=''
        confirming.value=''
        manageNotice.value='Đã đối chiếu trạng thái yêu cầu với máy chủ.'
        return
      }
    }
    manageError.value='Chưa xác nhận được thay đổi. Tải lại để kiểm tra.'
  }
  finally{if(sameSession(revision))managing.value=false}
}
const v3 = __STOREFRONT_DESIGN__ === "v3";
const v2 = __STOREFRONT_DESIGN__ === "v2";
const v1 = !v2 && !v3;
const online = useCheckoutConnectivity(v1);
const reconnecting = ref(!online.value), reconnectRead = ref(false);
const networkLocked = computed(() => v1 && (!online.value || reconnecting.value));
const networkMessage = computed(() => online.value ? 'Đang kiểm tra lại gói thẻ và ví…' : 'Mất kết nối. Chưa thể thực hiện giao dịch.');
let networkEpoch = 0;
watch(online, value => { if (!value) { ++networkEpoch; reconnecting.value = true; } }, { flush: 'sync' });
const V1GiftShowcase = __STOREFRONT_DESIGN__ === "v1" ? defineAsyncComponent(()=>import("../components/prepaid/V1GiftShowcase.vue")) : undefined;
const V1GiftTicket = __STOREFRONT_DESIGN__ === "v1" ? defineAsyncComponent(()=>import("../components/prepaid/V1GiftTicket.vue")) : undefined;
const superVoucher = v3 || v2 || __STOREFRONT_DESIGN__ === "v1";
const route = useRoute(), router = useRouter();
const connected = customer.connected;
type GiftTask = "buy" | "claim" | "wallet";
const task = ref<GiftTask>(route.name === "prepaid-wallet" || route.query.view === "wallet" ? "wallet" : route.query.view === "claim" ? "claim" : "buy");
const tasks: { id: GiftTask; label: string }[] = [{id:"buy",label:"Mua thẻ"},{id:"claim",label:"Nhận quà"},{id:"wallet",label:"Ví thẻ"}];
const amountOpen = ref(false);
const amountTrigger = ref<HTMLButtonElement>();
const emailOpen = ref(false);
const recipientValidation = useFieldValidation(['recipient'] as const, () => {
  const value = recipient.value.trim();
  return value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? "Email người nhận chưa đúng định dạng." : "";
}, () => document.getElementById('prepaid-recipient-input'));
function setTask(next: GiftTask) {
  if (task.value === next || planChecking.value || purchaseBusy.value || claimBusy.value || managing.value) return;
  amountOpen.value=false;
  task.value = next;
  if (v1 && next === 'wallet' && route.name !== 'prepaid-wallet') void router.push({name:'prepaid-wallet'});
  else if (v1 && route.name === 'prepaid-wallet' && next !== 'wallet') void router.push({name:'prepaid',query:next==='claim'?{view:'claim'}:{}});
}
watch([()=>route.name,()=>route.query.view],()=>{
  if(!v1)return;
  amountOpen.value=false;
  if(route.name==='prepaid-wallet'||route.query.view==='wallet')task.value='wallet';
  else if(route.query.view==='claim')task.value='claim';
  else if(!route.hash&&!route.query.card&&!route.query.purchase)task.value='buy';
});
function showAmounts() {
  if (!showroomCompact.value || purchaseBusy.value || showcaseBusy.value) return;
  amountOpen.value=true;
}
function selectAmount(id: string) {
  if (purchaseBusy.value || showcaseBusy.value || !plansById.value.has(id)) return;
  selectOffer(id);
  amountOpen.value=false;
}
function restoreAmountFocus() {
  if(amountTrigger.value){amountTrigger.value.focus({preventScroll:true});return;}
  // A resize to desktop removes the auxiliary mobile picker; restore the
  // selection rail rather than trying to focus its hidden trigger.
  if(task.value==='buy'&&!showroomCompact.value)document.querySelector<HTMLElement>('#prepaid-view .prepaid-v1-hero-chips button[aria-pressed="true"]')?.focus({preventScroll:true});
}
async function toggleEmail() {
  recipientValidation.reset();
  if (emailOpen.value) {
    // Collapsing an assigned recipient must not silently keep a hidden email.
    recipient.value = "";
    emailOpen.value = false;
  } else {
    emailOpen.value = true;
    await recipientValidation.focus("recipient");
  }
}
const compactAmount = (value: number) => value % 1000000 === 0 ? value / 1000000 + " triệu" : value % 1000 === 0 ? value / 1000 + "k" : formatMoney(value);

const plans = ref<PrepaidPlan[]>([]), wallet = ref<PrepaidWallet | null>(null);
const plansById = computed(() => new Map(plans.value.map(plan => [plan.id, plan])));
const walletEntriesByCard = computed(() => {
  const byCard = new Map<string, PrepaidEntry[]>();
  for (const entry of wallet.value?.entries ?? []) {
    const list = byCard.get(entry.cardId);
    if (list) list.push(entry);
    else byCard.set(entry.cardId, [entry]);
  }
  return byCard;
});
const loadingPlans = ref(false), loadingWallet = ref(false);
const backgroundWalletRead = ref(false);
// A verified wallet stays interactive while a passive refresh is in flight.
// Initial, failed and explicit verification reads still block sensitive actions.
const walletBlockingRead = computed(() => loadingWallet.value && !backgroundWalletRead.value);
const walletClock=ref(Date.now());
let walletExpiryTimer:ReturnType<typeof setTimeout>|undefined;
const walletStale=computed(()=>v1 && (!!walletError.value || networkLocked.value));
function pendingExpired(row:PrepaidPurchase, now=walletClock.value){
  return v1 && row.status==='PENDING' && !!row.expiresAt && Date.parse(row.expiresAt)<=now;
}
function scheduleWalletExpiry(){
  clearTimeout(walletExpiryTimer);
  walletClock.value=Date.now();
  if(!v1 || !alive)return;
  const deadline=Math.min(...(wallet.value?.purchases??[]).filter(row=>row.status==='PENDING'&&row.expiresAt).map(row=>Date.parse(row.expiresAt!)).filter(t=>t>walletClock.value));
  if(Number.isFinite(deadline))walletExpiryTimer=setTimeout(()=>{
    scheduleWalletExpiry();
    if(!managing.value&&confirmingRequest.value&&pendingExpired(confirmingRequest.value))confirming.value='';
    requestLiveRefresh();
  },Math.min(2147483647,Math.max(1,deadline-walletClock.value)));
}
const walletReadOrigin=ref<'retry'|'refresh'|null>(null);
async function readWalletAction(origin:'retry'|'refresh'){
  if(loadingWallet.value||networkLocked.value)return;
  walletReadOrigin.value=origin;
  try{await loadWallet();}finally{walletReadOrigin.value=null;}
}
const planError = ref(""), walletError = ref("");
const choice = ref(typeof route.query.plan === "string" ? route.query.plan : "");
const mode = ref<"self" | "gift">(route.query.for === "gift" ? "gift" : "self");
const selectionNotice=ref("");
// 100k remains a valid historic/explicit plan, but is not promoted in the showroom.
const visiblePlans=computed(()=>v1?featuredV1GiftPlans(plans.value,choice.value):plans.value);
const currentPlan = computed(() => plansById.value.get(choice.value));
function selectOffer(id:string){
  if(!visiblePlans.value.some(p=>p.id===id)||purchaseBusy.value)return;
  choice.value=id;
  selectionNotice.value='';
}
watch(()=>route.query.plan,(plan,previous)=>{
  if(!v1||purchaseBusy.value)return;
  if(typeof plan!=='string'){
    if(typeof previous==='string'&&currentPlan.value?.faceValue===100000){choice.value=featuredV1GiftPlans(plans.value)[0]?.id??'';selectionNotice.value='';}
    return;
  }
  choice.value=plan;
  selectionNotice.value='';
  if(plans.value.length&&!plans.value.some(p=>p.id===plan)){
    choice.value='';selectionNotice.value='Gói thẻ trong liên kết không còn mở bán. Vui lòng chọn lại mệnh giá.';
  }
});
watch(()=>route.query.for,modeQuery=>{if(v1&&typeof modeQuery==='string'&&!purchaseBusy.value)mode.value=modeQuery==='gift'?'gift':'self';});
const showcaseBusy = ref(false), planChecking = ref(false);
const giftConcept = ref<V1GiftConcept>('break-club');
const requestedGiftConcept = ref<V1GiftConcept>('break-club');
const giftConceptCache = 'dopmart:v1:gift-concept';
if (v1) {
  try {
    const cached = localStorage.getItem(giftConceptCache);
    if (isV1GiftConcept(cached)) giftConcept.value = requestedGiftConcept.value = cached;
  } catch { /* Public appearance remains usable without storage. */ }
}
let giftConceptRead: AbortController | undefined;
async function refreshGiftConcept() {
  if (!v1 || giftConceptRead || document.visibilityState === 'hidden') return;
  const read = new AbortController();
  giftConceptRead = read;
  const timer = setTimeout(() => read.abort(), 3000);
  try {
    const response = await fetch(customer.apiUrl('/storefront/settings'), { signal: read.signal, cache: 'no-store' });
    if (!response.ok) return;
    const data = await response.json();
    if (read.signal.aborted || giftConceptRead !== read || !isV1GiftConcept(data?.giftConcept)) return;
    requestedGiftConcept.value = data.giftConcept;
    try { localStorage.setItem(giftConceptCache, data.giftConcept); } catch { /* Optional recovery cache. */ }
  } catch { /* A failed design read never blocks purchasing or overwrites the last verified theme. */ }
  finally { clearTimeout(timer); if (giftConceptRead === read) giftConceptRead = undefined; }
}
watch([requestedGiftConcept, showcaseBusy], ([concept, busy]) => {
  if (!busy) giftConcept.value = concept;
});
const purchaseBusy = ref(false), purchaseChecking=ref(false), purchaseError = ref("");
const pendingPurchase = ref<PendingPrepaid | null>(null);
const verifiedOwner = customer.checkoutOwner;
const recentRequestEl = ref<HTMLElement>();
const recentPurchaseId = ref(""), copyNotice = ref(""), copiedRequestId = ref(""), targetError = ref("");
const newPurchase = ref(false);
const copyFailed = ref(false);
const recentPurchase = computed(() => wallet.value?.purchases.find(row => row.id === recentPurchaseId.value)
  ?? wallet.value?.purchases.find(row => row.status === 'PENDING'));
const displayedRequest = computed(() => newPurchase.value ? undefined : recentPurchase.value);
// Keep the reviewed editor (and its CTA) mounted during the initial
// purchase write. The durable intent is still saved before issuing the
// request. Only an uncertain outcome/retry opens the recovery panel.
const initialPurchaseInFlight = computed(() => v1 && purchaseBusy.value && !purchaseChecking.value &&
  !!pendingPurchase.value && pendingPurchase.value.planId === currentPlan.value?.id);
const v1Editor = computed(() => v1 && (!pendingPurchase.value || initialPurchaseInFlight.value) && !displayedRequest.value && !(connected.value && (walletError.value || !customer.profileReady.value || !verifiedOwner.value || (loadingWallet.value && !wallet.value))) && !loadingPlans.value && !planError.value && visiblePlans.value.length > 0);
const showroom = computed(()=>v1 && task.value==='buy' && v1Editor.value);
const purchaseLabel = computed(() => planChecking.value ? 'Đang kiểm tra…' : purchaseBusy.value ? 'Đang ghi nhận…' : !connected.value ? 'Đăng nhập để mua thẻ' : 'Tạo yêu cầu mua');

const requestHistory = computed(() => (wallet.value?.purchases ?? []).filter(row => v1 || row.id !== displayedRequest.value?.id));
const confirmingRequest = computed(() => wallet.value?.purchases.find(row => row.id === confirming.value));
const shortReference = (value:string) => value.length > 8 ? '…' + value.slice(-8) : value;
const target = computed(() => prepaidPageDestination(route.fullPath));
let targetPending = false;
let refreshTimer: ReturnType<typeof setTimeout> | undefined;
let refreshQueued = false;
let stopEvents: (() => void) | undefined;

const openHistoryIds = new Set<string>();
const claimBusy = ref(false), claimError = ref(""), claimNotice = ref("");
const giftKey = "dop.prepaid.gift.v1";
const claimCode = ref("");
const pendingClaimId = ref<string | null>(null), pendingClaimMissing = ref(false);
const pendingClaimActive = computed(() => v1 && !!verifiedOwner.value && !!pendingClaimId.value &&
  task.value === 'claim' && (!claimCode.value.trim() || giftInput(claimCode.value)?.split('.')[0] === pendingClaimId.value));
const invalidClaimMessage = 'Mã nhận quà không hợp lệ. Mã yêu cầu hoặc mã đối soát không dùng để nhận thẻ. Hãy xin mã nhận quà hoặc liên kết từ người gửi.';
const claimValidation = useFieldValidation(['code'] as const, () => giftInput(claimCode.value) ? "" : invalidClaimMessage,
  () => document.getElementById('prepaid-claim-code'));
const profileChecking=ref(false);
async function retryProfile(){
  if(profileChecking.value || !connected.value || !online.value)return;
  profileChecking.value=true;
  try{await customer.refreshProfile();}finally{profileChecking.value=false;}
}
const copyBusyId=ref(""), copySuccessId=ref("");
let requestCopyTimer:ReturnType<typeof setTimeout>|undefined;
const giftValue = ref<number>();
const giftFullPriceOnly=ref(false);
const giftPreview = ref<'idle'|'checking'|'valid'|'invalid'|'error'>('idle');
const giftPreviewError = ref('');
const giftPreviewAllowsAction = computed(() => !v1 || !hasGiftLink.value || giftPreview.value==='valid');
let claimNoticeTimer: ReturnType<typeof setTimeout>|undefined;
let claimNoticeSnapshot: string|undefined;
const hasGiftLink = ref(false);
const claimHeading = ref<HTMLElement>();
const showUsed = ref(false), visibleGift = ref("");
const cardFilter=ref<PrepaidCardFilter>('active');
const walletFilters=[{id:'active',label:'Khả dụng'},{id:'suspended',label:'Tạm khóa'},{id:'closed',label:'Kết thúc'}] as const;
const historyReadAction=reactive<Record<string,"retry"|"more"|undefined>>(Object.create(null));
async function readHistoryAction(id:string,origin:"retry"|"more"){
  if(history[id]?.busy||walletStale.value)return;
  historyReadAction[id]=origin;
  try{await loadHistory(id);}finally{delete historyReadAction[id];}
}
type HistoryState={ entries: PrepaidEntry[]; page: number; entryCount: number; busy: boolean; error: boolean; invalidated?:boolean; snapshot?:string };
const history = reactive<Record<string, HistoryState>>(Object.create(null));
const filterCards = computed(() => (wallet.value?.cards ?? []).filter(card => v1?prepaidCardFilter(card)===cardFilter.value:(card.balance === 0) === showUsed.value));
const balance = computed(() => (wallet.value?.cards ?? []).reduce((sum, card) => sum + (card.status === "ACTIVE" ? card.balance : 0), 0));
const dateText = formatViDateTime;
const entryName: Record<PrepaidEntry["kind"], string> = { REVERSAL:"Đảo phát hành", ISSUE: "Kích hoạt thẻ", DEBIT: "Thanh toán", REFUND: "Hoàn số dư" };
const claimFormLabel = computed(() => connected.value ? "Nhận thẻ vào tài khoản này" : "Lưu mã và đăng nhập");
const hasClaimIntent = computed(() => route.hash === prepaidClaimAnchor || hasGiftLink.value);
const authPath = (destination: string, intent: string, register = false) => ({
  name: "login", query: { redirect: destination, intent, ...(register ? { mode: "register" } : {}) },
});
const claimLogin = computed(() => authPath(prepaidRoute + prepaidClaimAnchor, "prepaid-claim"));

let epoch = 0, claimEpoch = 0, alive = true, walletSession = -1;
const requestKeys = new Map<string, string>();
function sameSession(revision: number) { return alive && connected.value && revision === customer.sessionRevision(); }
function reconcilePurchase(fresh: PrepaidWallet) {
  if (!v1 || !verifiedOwner.value) return;
  const attempt = pendingPurchase.value;
  const row = attempt && fresh.purchases.find(p => p.requestKey === attempt.key);
  if (!attempt || !row) return;
  const action = JSON.stringify([attempt.planId, attempt.mode, attempt.recipientEmail]);
  if (requestKeys.get(action) === attempt.key) requestKeys.delete(action);
  finishPendingPrepaid(verifiedOwner.value, attempt.key);
  pendingPurchase.value = null;
  recentPurchaseId.value = row.id;
  newPurchase.value = false;
  purchaseError.value = '';
}
function clearClaimIntent(owner: string, purchaseId: string) {
  finishPendingClaim(owner, purchaseId);
  if (verifiedOwner.value === owner && pendingClaimId.value === purchaseId) { pendingClaimId.value = null; pendingClaimMissing.value = false; }
}
function reconcileClaim(fresh: PrepaidWallet, revision: number) {
  if (!pendingClaimActive.value || !sameSession(revision) || !customer.profileReady.value) return false;
  const purchaseId = pendingClaimId.value!;
  const card = fresh.cards.find(row => row.purchaseId === purchaseId);
  if (!card) { pendingClaimMissing.value = true; return false; }
  clearClaimIntent(verifiedOwner.value, purchaseId);
  finishClaim(card);
  return true;
}
function storeClaim(code: string) {
  try { sessionStorage.setItem(giftKey, code); } catch { /* manual input remains available */ }
}
function forgetClaim() {
  try { sessionStorage.removeItem(giftKey); } catch { /* inaccessible session storage */ }
}
function readClaim() {
  try { return sessionStorage.getItem(giftKey) ?? ""; } catch { return ""; }
}
let claimPreviewAbort: AbortController | null = null;
async function readGiftValue(code: string) {
  const current = ++claimEpoch;
  claimPreviewAbort?.abort();
  claimPreviewAbort = null;
  giftValue.value = undefined;
  giftFullPriceOnly.value=false;
  giftPreview.value = code ? 'checking' : 'idle';
  giftPreviewError.value='';
  if (!code) return;
  const controller = new AbortController();
  claimPreviewAbort = controller;
  try {
    const result = await customer.request<{ faceValue: number;fullPriceOnly?:boolean }>("/commerce/prepaid/claim-preview", "POST", { code }, controller.signal);
    if (!alive || current !== claimEpoch || controller.signal.aborted) return;
    if (!Number.isSafeInteger(result?.faceValue) || result.faceValue<=0) throw Error('Invalid gift preview');
    giftValue.value = result.faceValue;
    giftFullPriceOnly.value=result.fullPriceOnly===true;
    giftPreview.value='valid';
  } catch(error) {
    if(!alive||current!==claimEpoch||controller.signal.aborted)return;
    const status=(error as {status?:number})?.status;
    giftPreview.value=status===404||status===400?'invalid':'error';
    giftPreviewError.value=giftPreview.value==='invalid'
      ? 'Thẻ không còn nhận được, mã đã hết hạn hoặc không hợp lệ. Hãy xin người gửi liên kết mới.'
      : 'Chưa kiểm tra được thẻ. Vui lòng thử lại khi có kết nối.';
  }
  finally { if (claimPreviewAbort === controller) claimPreviewAbort = null; }
}
watch(() => route.hash, hash => {
  const incoming = parsePrepaidGiftFragment(hash);
  if (incoming) {
    storeClaim(incoming);
    hasGiftLink.value = true;
    claimCode.value = incoming;
    void readGiftValue(incoming);
    void router.replace({ path: prepaidRoute, hash: prepaidClaimAnchor });
  } else if (hash === prepaidClaimAnchor && !claimCode.value) {
    claimCode.value = readClaim();
    if (claimCode.value) {
      hasGiftLink.value = true;
      void readGiftValue(claimCode.value);
    }
  }
}, { immediate: true });
watch(hasClaimIntent, state => {
  if (state) { if (v1) task.value = "claim"; void nextTick(() => (v1 ? document.getElementById("prepaid-claim-title") : claimHeading.value)?.focus()); }
}, { immediate: true, flush: "post" });

let plansRequest: Promise<boolean>|undefined;
const catalogue=usePrepaidCatalogue(()=>{if(!networkLocked.value&&!purchaseBusy.value&&task.value==='buy')void loadPlans(true);},v1);
function loadPlans(silent = false): Promise<boolean> {
  if(plansRequest)return plansRequest;
  plansRequest=readPlans(silent).finally(()=>{plansRequest=undefined;});
  return plansRequest;
}
async function readPlans(silent:boolean):Promise<boolean> {
  if (!silent || !plans.value.length) loadingPlans.value = true;
  try {
    const fresh = await catalogue.read();
    if (!alive) return false;
    planError.value = "";
    const prior = currentPlan.value;
    plans.value = fresh;
    const next = plans.value.find(plan=>plan.id===choice.value);
    if (!v1) {
      if (!next) choice.value=plans.value[0]?.id??"";
    } else if ((choice.value && !next) || (prior && next && (prior.price!==next.price || prior.faceValue!==next.faceValue))) {
      choice.value="";
      selectionNotice.value=next ? "Giá trị hoặc giá mua vừa thay đổi. Vui lòng chọn lại thẻ." : "Gói thẻ đã chọn không còn mở bán. Vui lòng chọn lại mệnh giá.";
    } else if (!choice.value && !selectionNotice.value) {
      choice.value=visiblePlans.value[0]?.id??"";
    }
    return true;
  } catch {
    if (alive) planError.value = "Chưa tải được các gói thẻ. Vui lòng thử lại.";
    return false;
  } finally {
    if (alive) loadingPlans.value = false;
  }
}
async function loadWallet(onFailureCleared = false, background = false) {
  if (!connected.value) return null;
  const requestEpoch = ++epoch, revision = customer.sessionRevision();
  if (!v1) walletError.value = "";
  backgroundWalletRead.value = v1 && background && !!wallet.value && !walletStale.value;
  loadingWallet.value = true;
  try {
    const response = await customer.request<PrepaidWallet>("/commerce/prepaid");
    const fresh = v1 ? readPrepaidWallet(response) : response;
    if (alive && requestEpoch === epoch && (!v1 || sameSession(revision))) {
      const before = wallet.value;
      walletError.value = "";
      wallet.value = fresh;
      walletSession = revision;
      scheduleWalletExpiry();
      if(v1&&claimNotice.value){
        const fingerprint=JSON.stringify(fresh.cards.map(card=>[card.id,card.balance,card.status]).sort());
        if(claimNoticeSnapshot!==undefined&&claimNoticeSnapshot!==fingerprint){
          clearTimeout(claimNoticeTimer);claimNotice.value='';
        }
        claimNoticeSnapshot=fingerprint;
      }
      if(v1&&confirming.value&&!managing.value){
        const prior=before?.purchases.find(row=>row.id===confirming.value);
        const current=fresh.purchases.find(row=>row.id===confirming.value);
        if(prior&&(!current||current.claimCode!==prior.claimCode||current.status!==prior.status)){
          confirming.value="";manageError.value="";
          manageNotice.value="Yêu cầu hoặc liên kết vừa thay đổi trên thiết bị khác. Kiểm tra lại trước khi thao tác.";
        }
      }
      reconcilePurchase(fresh);
      if (!recentPurchaseId.value && !newPurchase.value) recentPurchaseId.value = fresh.purchases.find(row => row.status === 'PENDING')?.id ?? '';
      for (const id of Object.keys(history)) {
        const oldCard = before?.cards.find(card => card.id === id), card = fresh.cards.find(card => card.id === id);
        const newest = (data: PrepaidWallet | null) => data?.entries.find(entry => entry.cardId === id)?.id;
        if (!card || !oldCard || (v1 ? !samePrepaidCard(oldCard,card) : card.balance !== oldCard.balance || card.status !== oldCard.status) || newest(before) !== newest(fresh)) {
          delete history[id];
          if (card && openHistoryIds.has(id)) void loadHistory(id);
        }
      }
      if (visibleGift.value && !fresh.purchases.some(row => row.id === visibleGift.value && row.claimCode)) visibleGift.value = '';
      if (v1 && !claimBusy.value) reconcileClaim(fresh, revision);
      if (targetPending) await focusTarget();
      return fresh;
    }
    return null;
  } catch {
    if (alive && requestEpoch === epoch) {
      walletError.value = "Chưa tải được thẻ và giao dịch. Vui lòng thử lại.";
      if (onFailureCleared) wallet.value = null;
    }
    return null;
  } finally {
    if (alive && requestEpoch === epoch) {
      loadingWallet.value = false;
      backgroundWalletRead.value = false;
      if (refreshQueued) { refreshQueued = false; requestLiveRefresh(); }
    }
  }
}
function requestLiveRefresh() {
  if (!alive || !connected.value || networkLocked.value || document.visibilityState === 'hidden') return;
  if (loadingWallet.value || purchaseBusy.value || claimBusy.value || managing.value) {
    refreshQueued = true;
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(requestLiveRefresh, 300);
    return;
  }
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    if (!alive || !connected.value || networkLocked.value) return;
    // A refresh queued before a mutation started must not supersede its reconciliation read.
    if (v1 && (loadingWallet.value || purchaseBusy.value || claimBusy.value || managing.value)) {
      refreshQueued = true;
      requestLiveRefresh();
      return;
    }
    refreshQueued = false;
    void loadWallet(false, true);
  }, 150);
}
async function focusTarget() {
  const destination = target.value;
  if (!destination || !wallet.value) { targetPending = false; return; }
  targetPending = false;
  targetError.value = '';
  const { kind, id } = destination;
  if (kind === 'card') {
    const card = wallet.value.cards.find(row => row.id === id);
    if (!card) { targetError.value = 'Không tìm thấy thẻ trong tài khoản của bạn.'; return; }
    showUsed.value = card.balance === 0;
    if(v1)cardFilter.value=prepaidCardFilter(card);
    if (v1) task.value = "wallet";
  } else {
    if (!wallet.value.purchases.some(row => row.id === id)) {
      targetError.value = 'Không tìm thấy yêu cầu trong tài khoản của bạn.'; return;
    }
    recentPurchaseId.value = id;
    newPurchase.value = false;
    if (v1) task.value = route.name==='prepaid-wallet'?'wallet':'buy';
  }
  await nextTick();
  const el = document.getElementById('prepaid-' + kind + '-' + id);
  if (!el || !alive) return;
  if (kind === 'card') {
    const details = el.querySelector('details');
    if (details) details.open = true;
    void loadHistory(id);
  }
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'center' });
}
function followTarget() {
  targetPending = !!target.value;
  targetError.value = '';
  if (v1 && target.value) task.value = target.value.kind === 'card' || route.name==='prepaid-wallet' ? 'wallet' : 'buy';
  if (connected.value) requestLiveRefresh();
}
watch(() => route.fullPath, followTarget, { immediate: true });
watch(connected, value => {
  stopEvents?.(); stopEvents = undefined;
  if (value) {
    // The route's immediate watcher may have queued the same initial read.
    // The initial authoritative load already resolves that route target.
    if(v1){clearTimeout(refreshTimer);refreshQueued=false;}
    void loadWallet(true);
    const stopInbox=customer.subscribeCustomerNotifications(requestLiveRefresh);
    const stopCommerce=v1?customer.subscribeCustomerCommerce(kind=>{
      if(kind==='customer-prepaid'||kind==='customer-wallet'||kind==='customer-resync')requestLiveRefresh();
    }):undefined;
    stopEvents=()=>{stopInbox();stopCommerce?.();};
  }
  else {
    ++epoch;
    requestKeys.clear();
    pendingPurchase.value = null;
    pendingClaimId.value = null; walletSession = -1;
    purchaseBusy.value = false;purchaseChecking.value=false;
    claimBusy.value = false;
    managing.value = false;
    confirming.value = "";
    manageError.value = "";
    manageNotice.value = "";
    claimError.value = "";
    claimValidation.reset();
    loadingWallet.value = false;
    backgroundWalletRead.value = false;
    wallet.value = null;
    clearTimeout(walletExpiryTimer);cardFilter.value='active';
    for (const id of Object.keys(history)) delete history[id];
    walletError.value = "";
    visibleGift.value = "";
    recentPurchaseId.value = "";
    newPurchase.value = false;
    copyNotice.value = "";
    copyFailed.value = false;copySuccessId.value="";
    clearTimeout(requestCopyTimer);
    openHistoryIds.clear();
    purchaseError.value = "";
    claimNotice.value = "";
    recipient.value = "";
    recipientValidation.reset();
    emailOpen.value = false;
  }
}, { immediate: true });
if (v1) watch(verifiedOwner, owner => {
  pendingPurchase.value = readPendingPrepaid(owner);
  if (wallet.value && owner) reconcilePurchase(wallet.value);
}, { immediate: true, flush: "sync" });
if (v1) {
  watch(verifiedOwner, owner => { pendingClaimId.value = readPendingClaim(owner); pendingClaimMissing.value = false; }, { immediate: true, flush: 'sync' });
  watch([verifiedOwner, customer.profileReady], () => {
    if (!claimBusy.value && wallet.value && !walletError.value && walletSession === customer.sessionRevision())
      reconcileClaim(wallet.value, walletSession);
  }, { immediate: true, flush: 'post' });
}
void loadPlans();
watch([online, reconnecting, reconnectRead, purchaseBusy, claimBusy, managing, loadingWallet], async () => {
  if (!v1 || !alive || !online.value || !reconnecting.value || reconnectRead.value ||
      purchaseBusy.value || claimBusy.value || managing.value || loadingWallet.value) return;
  const revision = networkEpoch;
  reconnectRead.value = true;
  try {
    await Promise.all([
      loadPlans(true),
      connected.value ? loadWallet() : Promise.resolve(null),
      hasGiftLink.value && claimCode.value ? readGiftValue(claimCode.value) : Promise.resolve(),
    ]);
  } finally {
    if (alive && online.value && networkEpoch === revision) {
      reconnecting.value = false;
      if(!walletError.value)for(const id of openHistoryIds)if(!history[id]?.page)void loadHistory(id);
    }
    reconnectRead.value = false;
  }
}, { flush: 'post' });
function resumePrepaid() {
  scheduleWalletExpiry();
  // Focusing the page while its initial read is pending needs no second GET.
  // Genuine commerce events still queue through requestLiveRefresh.
  if(!v1 || !loadingWallet.value || wallet.value)requestLiveRefresh();
  void refreshGiftConcept();
}
const mobileQuery = window.matchMedia("(max-width: 48rem)");
const showroomCompact=ref(mobileQuery.matches);
let giftFocusFrame = 0;
function revealGiftFocus(event: FocusEvent) {
  if (!v1 || !window.matchMedia('(max-width: 767px)').matches) return;
  const target = event.target;
  if (!(target instanceof HTMLElement) || target.closest('dialog,[role="dialog"],.prepaid-v1-summary')) return;
  cancelAnimationFrame(giftFocusFrame);
  giftFocusFrame = requestAnimationFrame(() => {
    giftFocusFrame = 0;
    if (document.activeElement !== target || !target.isConnected) return;
    const rail = document.querySelector<HTMLElement>('#prepaid-view .prepaid-v1-summary');
    const dock = document.querySelector<HTMLElement>('.mobile-bnav');
    const header = document.querySelector<HTMLElement>('.site-header');
    const fixedTop = (el: HTMLElement | null) => el && getComputedStyle(el).position === 'fixed' && el.getBoundingClientRect().height > 0
      ? el.getBoundingClientRect().top : window.innerHeight;
    const bottom = Math.min(fixedTop(rail), fixedTop(dock)) - 8;
    const top = (header && header.getBoundingClientRect().top <= 0 ? header.getBoundingClientRect().bottom : 0) + 8;
    const control = target.closest<HTMLElement>('.prepaid-v1-option') ?? target;
    const rect = control.getBoundingClientRect();
    if (rect.bottom > bottom && rect.height <= bottom - top) window.scrollBy({ top: rect.bottom - bottom, behavior: 'instant' });
    else if (rect.top < top) window.scrollBy({ top: rect.top - top, behavior: 'instant' });
  });
}
function closeDesktopAmount() { showroomCompact.value=mobileQuery.matches; if (!mobileQuery.matches) amountOpen.value=false; }
useVisibleRefresh(resumePrepaid, {
  online: v1,
  intervalMs: 30_000,
  onInterval: resumePrepaid,
});
onMounted(() => {
  void refreshGiftConcept();
  mobileQuery.addEventListener("change", closeDesktopAmount);
  window.addEventListener('dop:prepaid-notification-open', followTarget);
});
onBeforeUnmount(() => {
  giftConceptRead?.abort(); giftConceptRead = undefined;
  cancelAnimationFrame(giftFocusFrame);
  clearTimeout(requestCopyTimer);
  mobileQuery.removeEventListener("change", closeDesktopAmount);
  alive = false; clearTimeout(walletExpiryTimer); clearTimeout(claimNoticeTimer); ++epoch; ++claimEpoch; claimPreviewAbort?.abort(); claimPreviewAbort = null;
  stopEvents?.(); clearTimeout(refreshTimer);
  window.removeEventListener('dop:prepaid-notification-open', followTarget);
});

function isDenominationLabel(plan: PrepaidPlan) {
  const normalize = (text: string) => text.toLowerCase().replace(/[\s.]/gu, "").replace(/₫/gu, "đ");
  const amount = normalize(formatMoney(plan.faceValue));
  return [amount, "thẻ" + amount, "thẻtrảtrước" + amount].includes(normalize(plan.name));
}
function getMessage(error: unknown, fallback: string) {
  const e = error as { customerMessage?: unknown };
  return typeof e?.customerMessage === "string" ? e.customerMessage : fallback;
}
async function buyCard() {
  const plan = currentPlan.value;
  const connectivityRevision = networkEpoch;
  if (!plan || purchaseBusy.value || networkLocked.value || (v1 && (showcaseBusy.value||planChecking.value))) return;
  if (v1 && connected.value && mode.value === "gift" && emailOpen.value) {
    if (!await recipientValidation.validateAll(["recipient"])) return;
    // Validation can yield while the user taps again or changes the selection.
    if (connectivityRevision !== networkEpoch || networkLocked.value || purchaseBusy.value || planChecking.value || showcaseBusy.value || pendingPurchase.value || currentPlan.value?.id !== plan.id) return;
  }
  if(v1){
    const requestedMode=mode.value, requestedRecipient=recipient.value, revision=customer.sessionRevision();
    planChecking.value=true;
    let verified=false;
    try{verified=await loadPlans(true);}finally{planChecking.value=false;}
    if(!alive||connectivityRevision!==networkEpoch||networkLocked.value||task.value!=='buy'||!verified||revision!==customer.sessionRevision()||currentPlan.value?.id!==plan.id||
      currentPlan.value.price!==plan.price||currentPlan.value.faceValue!==plan.faceValue||
      mode.value!==requestedMode||recipient.value!==requestedRecipient||showcaseBusy.value)return;
  }
  if (!connected.value) {
    const query = new URLSearchParams({ plan: plan.id, for: mode.value });
    await router.push(authPath(prepaidRoute + "?" + query, "prepaid-purchase"));
    return;
  }
  if (v1 && (!verifiedOwner.value || !customer.profileReady.value || !wallet.value || walletError.value || pendingPurchase.value)) return;
  const value = mode.value, recipientEmail=value==='gift'?recipient.value.trim().toLowerCase():'';
  const action = JSON.stringify([plan.id,value,recipientEmail]);
  const key = requestKeys.get(action) ?? createId();
  requestKeys.set(action, key);
  const attempt: PendingPrepaid = {planId:plan.id,mode:value,recipientEmail,key};
  if (v1) {
    markPendingPrepaid(verifiedOwner.value, attempt);
    pendingPurchase.value = attempt;
  }
  await sendPurchase(attempt, action);
}
async function retryPurchase() {
  const attempt = pendingPurchase.value;
  if (!v1 || !attempt || !verifiedOwner.value || !customer.profileReady.value || purchaseBusy.value || networkLocked.value || !wallet.value || walletError.value) return;
  const revision = customer.sessionRevision(), connectivityRevision = networkEpoch;
  purchaseBusy.value = true;
  purchaseChecking.value = true;
  try {
    // A background GET must not disable the button between pointer-down
    // and click. This explicit retry owns a newer authoritative read.
    const fresh = await loadWallet();
    if (!fresh || !sameSession(revision) || networkLocked.value || connectivityRevision !== networkEpoch ||
        pendingPurchase.value?.key !== attempt.key) return;
    // If readback already found the exact request, reconcilePurchase cleared
    // the intent above; otherwise the explicit retry uses the same key.
    await sendPurchase(attempt, JSON.stringify([attempt.planId,attempt.mode,attempt.recipientEmail]),true);
  } finally {
    if (sameSession(revision)) { purchaseBusy.value = false; purchaseChecking.value = false; }
  }
}
async function sendPurchase(attempt: PendingPrepaid, action: string, checking=false) {
  const revision = customer.sessionRevision(), owner = verifiedOwner.value;
  purchaseBusy.value = true;purchaseChecking.value=checking;
  copyNotice.value = "";
  purchaseError.value = "";
  try {
    const purchased = await customer.request<PrepaidPurchase>("/commerce/prepaid/purchases", "POST", {
      planId: attempt.planId, mode: attempt.mode, key: attempt.key, ...(attempt.recipientEmail ? {recipientEmail:attempt.recipientEmail} : {}),
    });
    if (!sameSession(revision)) return;
    requestKeys.delete(action);
    if (v1) {
      finishPendingPrepaid(owner, attempt.key);
      pendingPurchase.value = null;
    }
    recentPurchaseId.value = purchased.id;
    newPurchase.value = false;
    if (!wallet.value) wallet.value = { cards: [], purchases: [purchased], entries: [] };
    else wallet.value = { ...wallet.value, purchases: [purchased, ...wallet.value.purchases.filter(row => row.id !== purchased.id)] };
    await loadWallet();
    await nextTick();
    if (sameSession(revision) && recentRequestEl.value) {
      recentRequestEl.value.focus({ preventScroll: true });
      recentRequestEl.value.scrollIntoView({ block: 'center' });
    }
  } catch (error) {
    if (!sameSession(revision)) return;
    if (v1) {
      const fresh = await loadWallet();
      if (!sameSession(revision)) return;
      if (fresh?.purchases.some(row => row.requestKey === attempt.key)) return;
      const status = (error as {status?:number})?.status;
      // A definitive rejection and a successful wallet read let the user change the selection.
      if (fresh && (status === 400 || status === 404 || status === 409)) {
        finishPendingPrepaid(owner, attempt.key);
        pendingPurchase.value = null;
        requestKeys.delete(action);
        if (status !== 400) void loadPlans();
      }
    }
    purchaseError.value = getMessage(error, "Chưa xác nhận được yêu cầu mua thẻ. Hãy thử lại với cùng lựa chọn.");
  } finally {
    if (sameSession(revision)) {purchaseBusy.value = false;purchaseChecking.value=false;}
  }
}
function historyRows(id: string) {
  return history[id]?.page ? history[id].entries : walletEntriesByCard.value.get(id) ?? [];
}
async function loadHistory(id: string) {
  if (!connected.value || (v1 && walletStale.value) || !wallet.value?.cards.some(card => card.id === id)) return;
  history[id] ??= { entries: [], page: 0, entryCount: 0, busy: false, error: false };
  const state = history[id];
  if (state.busy || state.page > 0 && state.entries.length >= state.entryCount && !state.invalidated) return;
  const revision=customer.sessionRevision(), connectivityRevision=networkEpoch, startingCard=wallet.value.cards.find(card=>card.id===id)!;
  if(v1 && state.invalidated){
    // A changed snapshot cannot extend a prior offset. Explicit retry begins
    // with an authoritative wallet read, then loads the new first page.
    state.busy=true;
    let fresh:PrepaidWallet|null=null;
    try{fresh=await loadWallet();}finally{state.busy=false;}
    if(!fresh||!sameSession(revision)||walletStale.value||history[id]!==state)return;
    delete history[id];
    await loadHistory(id);
    return;
  }
  const page=state.page+1;
  const snapshot=v1 ? state.snapshot ?? startingCard.ledgerVersion : undefined;
  state.busy = true;
  state.error = false;
  try {
    const url="/commerce/prepaid/cards/" + encodeURIComponent(id) + "?page=" + page + (snapshot?"&snapshot="+encodeURIComponent(snapshot):"");
    const raw = await customer.request<unknown>(url);
    if (!alive || !connected.value || history[id] !== state || (v1 && !sameSession(revision))) return;
    if(v1 && (connectivityRevision!==networkEpoch || walletStale.value)){state.error=true;return;}
    const response = v1 ? readPrepaidHistory(raw,id,page) : raw as {entries:PrepaidEntry[];pagination:{page:number;entryCount:number}};
    const priorIds = new Set(state.entries.map(entry => entry.id));
    if(v1 && 'card' in response){
      const verified=response as ReturnType<typeof readPrepaidHistory>;
      const current=wallet.value?.cards.find(card=>card.id===id);
      if(!current || !samePrepaidCard(current,verified.card) ||
        (state.page>0 && (state.entryCount!==verified.pagination.entryCount || state.snapshot!==verified.pagination.snapshot || verified.entries.some(e=>priorIds.has(e.id))))){
        state.invalidated=true;state.error=true;
        requestLiveRefresh();
        return;
      }
      state.snapshot=verified.pagination.snapshot;
    }
    state.entries.push(...response.entries.filter(entry => !priorIds.has(entry.id)));
    state.page = response.pagination.page;
    state.entryCount = response.pagination.entryCount;
  } catch(error) {
    if (alive && connected.value && history[id] === state && (!v1||sameSession(revision))) {
      state.error = true;
      if(v1 && (error as {status?:number})?.status===409){state.invalidated=true;requestLiveRefresh();}
    }
  } finally {
    state.busy = false;
  }
}
function inspectHistory(id: string, event: Event) {
  if ((event.currentTarget as HTMLDetailsElement).open) {
    openHistoryIds.add(id);
    if (!history[id]?.page) void loadHistory(id);
  } else openHistoryIds.delete(id);
}
function purchaseStatus(purchase: PrepaidPurchase) {
  if (giftStates[purchase.status]) return giftStates[purchase.status];
  if (pendingExpired(purchase)) return "Đã qua hạn · chờ đối chiếu";
  if (purchase.status === "PENDING") return "Chờ xác nhận thanh toán";
  if (purchase.mode === "self") return "Thẻ đã vào tài khoản của bạn";
  return purchase.claimed ? "Người nhận đã lưu thẻ" : "Đã xác nhận · Chờ nhận thẻ";
}
function finishClaim(card?: PrepaidCard) {
  forgetClaim();
  claimError.value = "";
  claimCode.value = "";
  claimValidation.reset();
  hasGiftLink.value = false;
  giftValue.value = undefined;
  giftFullPriceOnly.value=false;
  giftPreview.value='idle';giftPreviewError.value='';claimPreviewAbort?.abort();
  ++claimEpoch;
  showUsed.value = card ? card.balance === 0 : false;
  claimNoticeSnapshot=undefined;
  claimNotice.value = "Thẻ đã được lưu vào tài khoản của bạn.";
  clearTimeout(claimNoticeTimer);
  claimNoticeTimer=setTimeout(()=>{claimNotice.value='';},8000);
  if (v1) {
    task.value = "wallet";
    // Use the existing canonical card deep link so focus and ledger recovery
    // work exactly like a prepaid notification.
    void router.replace(card ? {name:"prepaid",query:{card:card.id}} : {name:"prepaid-wallet"});
  }
}
async function claimCard() {
  const connectivityRevision = networkEpoch;
  if(claimBusy.value||networkLocked.value||!giftPreviewAllowsAction.value)return;
  claimError.value = "";
  claimNotice.value = "";
  if (v1 && !hasGiftLink.value && !await claimValidation.validateAll(["code"])) return;
  const code = giftInput(claimCode.value);
  if(!code){claimError.value=invalidClaimMessage;return}
  if (claimBusy.value || connectivityRevision !== networkEpoch || networkLocked.value) return;
  if (!connected.value) {
    if(v1&&!hasGiftLink.value){
      claimBusy.value=true;
      try{await readGiftValue(code);}finally{claimBusy.value=false;}
      if(!alive||connectivityRevision!==networkEpoch||networkLocked.value||giftInput(claimCode.value)!==code||giftPreview.value!=='valid'){
        claimError.value=giftPreviewError.value;return;
      }
    }
    storeClaim(code);
    await router.push(claimLogin.value);
    return;
  }
  if (v1 && (!verifiedOwner.value || !customer.profileReady.value)) return;
  const revision = customer.sessionRevision(), owner = verifiedOwner.value, purchaseId = code.split('.')[0]!;
  claimBusy.value = true;
  try {
    if (v1) {
      // Persist only the non-secret intent and make manual claim navigation
      // reloadable. An old account or network epoch must never resume a click.
      if (!hasGiftLink.value && route.query.view !== 'claim') {
        await router.replace({name:'prepaid',query:{...route.query,view:'claim'}});
      }
      const fresh = await loadWallet();
      if (!sameSession(revision) || owner !== verifiedOwner.value || connectivityRevision !== networkEpoch ||
          networkLocked.value || task.value !== 'claim' || giftInput(claimCode.value) !== code) return;
      if (!fresh) {
        claimError.value = 'Chưa kiểm tra được ví thẻ. Vui lòng thử lại khi có kết nối.';
        return;
      }
      if (reconcileClaim(fresh, revision)) return;
      // An existing card is not evidence a new (possibly invalid) code was
      // accepted. Only track a new claim after the exact wallet confirms absence.
      if (!fresh.cards.some(card => card.purchaseId === purchaseId)) {
        markPendingClaim(owner, purchaseId);
        pendingClaimId.value = purchaseId; pendingClaimMissing.value = false;
      }
    }
    await customer.request("/commerce/prepaid/claim", "POST", { code });
    if (!sameSession(revision)) return;
    if (v1) clearClaimIntent(owner, purchaseId);
    finishClaim();
    await loadWallet();
  } catch (error) {
    if (!sameSession(revision)) return;
    const status = (error as { status?: number })?.status;
    if (v1 && pendingClaimId.value === purchaseId && owner === verifiedOwner.value) {
      if (status === undefined || status >= 500) {
        const fresh = await loadWallet();
        if (!sameSession(revision)) return;
        if (fresh && reconcileClaim(fresh, revision)) return;
        // Keep the exact pending intent for subsequent authoritative reads.
        // No reconnect, timer or reload issues a claim POST.
        return;
      }
      clearClaimIntent(owner, purchaseId);
    }
    claimError.value = getMessage(error, v1 ? "Chưa xác nhận được việc nhận thẻ. Kiểm tra mã hoặc thử lại." : "Chưa nhận được thẻ. Kiểm tra mã hoặc thử lại.");
  } finally {
    if (sameSession(revision)) claimBusy.value = false;
  }
}
function cancelGift() {
  if (v1 && pendingClaimActive.value) clearClaimIntent(verifiedOwner.value, pendingClaimId.value!);
  forgetClaim();
  hasGiftLink.value = false;
  claimCode.value = "";
  claimValidation.reset();
  giftValue.value = undefined;
  giftFullPriceOnly.value=false;
  giftPreview.value='idle';giftPreviewError.value='';claimPreviewAbort?.abort();
  ++claimEpoch;
  claimError.value = "";
  void router.replace(v1?{name:"prepaid",query:{view:"claim"}}:prepaidRoute);
}
async function copyRequest(id: string, event: MouseEvent) {
  if(v1 && (copyBusyId.value || !connected.value || walletStale.value || walletBlockingRead.value ||
    !wallet.value?.purchases.some(row=>row.id===id && row.status==='PENDING' && !pendingExpired(row,Date.now()))))return;
  const session=customer.sessionRevision();
  copyNotice.value = '';
  copyFailed.value = false;
  copiedRequestId.value = id;
  copyBusyId.value=id;
  try{
    const copied = await copyText(id, event.currentTarget as HTMLElement | null);
    if(v1 && (!sameSession(session) || !wallet.value?.purchases.some(row=>row.id===id && row.status==='PENDING' && !pendingExpired(row,Date.now())) || walletStale.value))return;
    if (copied) {
      copyNotice.value = 'Đã sao chép mã yêu cầu.';
      copySuccessId.value=id;
      clearTimeout(requestCopyTimer);
      requestCopyTimer=setTimeout(()=>{copySuccessId.value='';},1800);
    }else { copyFailed.value = true; copyNotice.value = 'Chọn mã đầy đủ bên dưới để sao chép.'; }
  }finally{copyBusyId.value='';}
}
function beginNewPurchase() {
  newPurchase.value = true;
  if (v1) task.value = 'buy';
  confirming.value = '';
  copyNotice.value = '';
  copyFailed.value = false;
  visibleGift.value = '';
  void nextTick(() => document.getElementById('prepaid-plans-title')?.focus());
}
function revealGift(id: string) {
  if (networkLocked.value || (v1 && (walletError.value || walletBlockingRead.value))) return;
  if (visibleGift.value === id) { visibleGift.value = ''; return; }
  const purchase = wallet.value?.purchases.find(row => row.id === id);
  if (!purchase?.claimCode || purchase.claimed || purchase.status !== 'CONFIRMED') return;
  visibleGift.value = id;
}
const giftPreviewPlan = computed(() => giftValue.value != null ? { name: 'DOP Gift', faceValue: giftValue.value } : undefined);
function shareLink(code: string) {
  const path = prepaidGiftPath(code);
  return path ? new URL(router.resolve(path).href, window.location.origin).href : "";
}
</script>

<template>
  <main id="prepaid-view" class="purchase-page prepaid-page" :data-v1-task="v1 ? task : undefined" :data-prepaid-design="v3 ? 'v3' : v2 ? 'v2' : 'v1'" :data-v1-showroom="showroom || undefined" :data-gift-concept="v1 ? giftConcept : undefined" aria-labelledby="prepaid-title" @focusin="revealGiftFocus">
    <div class="container prepaid-shell">
      <BreadcrumbTrail v-if="!v3 && !v2" :parents="prepaidBreadcrumbParents" current="Thẻ trả trước" />
      <header class="prepaid-hero">
        <div>
          <p v-if="!v1 || task!=='wallet'" class="prepaid-kicker"><Sparkles v-if="!v1 && superVoucher" :size="16" aria-hidden="true" /> {{ v1 ? "DOP MART · GIFT CARD" : superVoucher ? "DOP MART · SUPER VOUCHER" : "DOP MART · THẺ TRẢ TRƯỚC" }}</p>
          <DopTaskHeading v-if="v1" level="h1" id="prepaid-title" :icon="task==='wallet'?Wallet:Gift" :title="task==='wallet'?'Quản lý thẻ trả trước':!showroomCompact?'Tặng niềm vui, dùng mỗi ngày.':'Tặng niềm vui'" />
          <h1 v-else id="prepaid-title">{{ v3 ? "Tặng chút vui." : v2 ? "Tặng niềm vui." : "Thẻ trả trước DOP Mart" }}</h1>
          <p v-if="v1" :class="{'prepaid-v1-wallet-intro':task==='wallet'}">{{ task==='wallet'?'Theo dõi số dư, thẻ đã mua và lịch sử giao dịch.':'Mua một lần, dùng dần.' }}<span v-if="task!=='wallet'" class="prepaid-v1-hero-long"> Gửi một chút niềm vui đến đồng nghiệp.</span></p>
          <p v-else>{{ superVoucher ? "Mua cho mình hoặc tặng đồng nghiệp. Dùng số dư để mua hàng tại DOP Mart." : "Tặng đồng nghiệp hoặc giữ số dư để mua món của DOP Mart. Thẻ tách riêng khỏi mã giảm giá." }}</p>
        </div>
        <div v-if="v3" class="prepaid-gift-illustration" aria-hidden="true">
          <span class="prepaid-ribbon"></span>
          <span class="prepaid-ribbon prepaid-ribbon--echo"></span>
          <span class="prepaid-gift-emblem">
            <Gift :size="45" :stroke-width="1.7" /><b>DOP <em>Gift</em></b>
          </span>
          <Sparkles :size="30" class="prepaid-gift-star" />
          <Sparkles :size="19" class="prepaid-gift-star prepaid-gift-star--small" />
        </div>
        <div v-if="v1" id="prepaid-v1-showroom-nav" class="prepaid-v1-showroom-nav">
          <nav class="prepaid-v1-task-tabs" aria-label="Tác vụ thẻ trả trước">
            <button v-for="item in tasks" :key="item.id" type="button" :aria-pressed="task === item.id"  :disabled="planChecking || purchaseBusy || claimBusy || managing" @click="setTask(item.id)"><WalletCards v-if="item.id === 'buy'" :size="18" aria-hidden="true" /><Gift v-else-if="item.id === 'claim'" :size="18" aria-hidden="true" /><Wallet v-else :size="18" aria-hidden="true" /><span>{{ item.label }}</span></button>
          </nav>
        </div>
        <RouterLink v-if="!v1" :to="{ name: 'account', query: { tab: 'vouchers' } }" class="purchase-text-link prepaid-back">Ví voucher <ArrowRight :size="17" aria-hidden="true" /></RouterLink>
      </header>

      <div :class="v1 ? 'prepaid-v1-task-frame' : undefined" :style="v1 ? undefined : contentsStyle">
      <p v-if="networkLocked" class="dop-offline-banner" :data-tone="online ? 'info' : 'warning'" role="status">{{ networkMessage }}</p>
      <div class="prepaid-workspace" :data-v1-editor="v1Editor || undefined">
        <section v-if="!v1 || task === 'buy'" class="prepaid-panel prepaid-shop" aria-labelledby="prepaid-plans-title">
          <p class="prepaid-kicker"><WalletCards :size="16" aria-hidden="true" /> {{ displayedRequest ? "YÊU CẦU MUA" : "CHỌN THẺ" }}</p>
          <div v-if="v1Editor" class="prepaid-v1-step-head" :class="{'prepaid-v1-showroom-heading':showroom}">
            <div><DopTaskHeading id="prepaid-plans-title" tabindex="-1" :icon="WalletCards" title="Chọn mệnh giá" /><p>Chọn số dư muốn sử dụng hoặc tặng đồng nghiệp.</p></div>
            <span class="prepaid-v1-plan-count">{{ visiblePlans.length }} mệnh giá</span>
          </div>
          <DopTaskHeading v-else-if="v1" id="prepaid-plans-title" tabindex="-1" :icon="displayedRequest ? ClipboardList : WalletCards" :title="displayedRequest ? 'Thẻ ' + formatMoney(displayedRequest.faceValue) : 'Chọn mệnh giá'" />
          <h2 v-else id="prepaid-plans-title" tabindex="-1">{{ displayedRequest ? 'Thẻ ' + formatMoney(displayedRequest.faceValue) : superVoucher ? "Chọn mệnh giá" : "Mua thẻ trả trước" }}</h2>
          <div v-if="v1 && connected && walletError" class="prepaid-error" role="alert">
            {{ walletError }}
            <DopAsyncButton class="purchase-text-link" variant="ghost" icon="refresh" :label="walletReadOrigin==='retry'?'Đang tải…':'Thử lại'" :reserve-labels="reserveRetryLabels" :phase="walletReadOrigin==='retry'?'checking':'retry'" :disabled="loadingWallet||networkLocked" @click="readWalletAction('retry')"/>
          </div>
          <div v-if="v1 && connected && (!customer.profileReady.value || !verifiedOwner)" class="prepaid-error" role="status">
            Chưa xác nhận được tài khoản mua thẻ.
            <DopAsyncButton class="purchase-text-link" variant="ghost" icon="refresh" :label="profileChecking?'Đang kiểm tra…':'Kiểm tra lại tài khoản'" :reserve-labels="reserveProfileCheckLabels" :phase="profileChecking?'checking':'retry'" :disabled="!online" @click="retryProfile"/>
          </div>
          <div v-else-if="v1 && pendingPurchase && !walletError && !initialPurchaseInFlight" class="prepaid-notice" :data-tone="purchaseBusy?'info':'warning'" role="status">
            <strong>{{purchaseBusy?'Yêu cầu mua thẻ':'Yêu cầu mua thẻ chưa được xác nhận.'}}</strong>
            <p>{{ plansById.get(pendingPurchase.planId)?.name || 'Gói đã chọn' }} · {{ pendingPurchase.mode === 'gift' ? 'Gửi tặng' : 'Mua cho mình' }}<span v-if="pendingPurchase.recipientEmail"> · {{ pendingPurchase.recipientEmail }}</span></p>
            <p v-if="!purchaseBusy">Thử lại đúng yêu cầu để tránh tạo thêm yêu cầu mua.</p>
            <DopAsyncButton class="purchase-btn purchase-btn-primary" :label="purchaseBusy?(purchaseChecking?'Đang kiểm tra…':'Đang ghi nhận…'):'Thử lại yêu cầu'" :reserve-labels="reservePurchaseRetryLabels" :phase="purchaseBusy?(purchaseChecking?'checking':'pending'):'recovery'" :disabled="purchaseBusy||!wallet||networkLocked" @click="retryPurchase"/>
          </div>
          <p v-else-if="connected && loadingWallet && !wallet" role="status">Đang kiểm tra yêu cầu…</p>
          <div v-else-if="displayedRequest && (!v1 || !walletError)" :id="'prepaid-purchase-' + displayedRequest.id" ref="recentRequestEl" tabindex="-1" class="prepaid-notice prepaid-request-card" :data-status="v1?displayedRequest.status:undefined">
            <div v-if="V1GiftTicket" class="prepaid-v1-request-summary">
              <span class="prepaid-v1-owned-art prepaid-v1-request-art" :data-denomination="v1Denomination(displayedRequest.faceValue)" aria-hidden="true"><component :is="V1GiftTicket" :plan="displayedRequest" :concept="giftConcept" compact front-only/></span>
              <div>
                <strong class="prepaid-request-state" role="status">{{ purchaseStatus(displayedRequest) }}</strong>
                <div v-if="displayedRequest.status==='PENDING'" class="prepaid-request-amount"><small>Thanh toán tại quầy</small><strong>{{ formatMoney(displayedRequest.price) }}</strong></div>
                <p v-else class="prepaid-muted">Mệnh giá {{formatMoney(displayedRequest.faceValue)}}</p>
              </div>
            </div>
            <strong v-else class="prepaid-request-state" role="status">{{ purchaseStatus(displayedRequest) }}</strong>
            <template v-if="displayedRequest.status === 'PENDING'">
              <div v-if="!V1GiftTicket" class="prepaid-request-amount"><small>Thanh toán tại quầy</small><strong>{{ formatMoney(displayedRequest.price) }}</strong></div>
              <p class="prepaid-request-code"><span>Mã yêu cầu</span> <b>#{{ shortReference(displayedRequest.id) }}</b></p>
              <DopAsyncButton v-if="v1" class="purchase-btn purchase-btn-outline" variant="outline" icon="copy" aria-label="Sao chép mã yêu cầu"
                :label="copyBusyId===displayedRequest.id?'Đang sao chép…':copySuccessId===displayedRequest.id?'Đã sao chép':'Sao chép mã yêu cầu'"
                :reserve-labels="reserveCopyRequestLabels" :phase="copyBusyId===displayedRequest.id?'pending':copySuccessId===displayedRequest.id?'success':'idle'" :disabled="walletStale||walletBlockingRead||!!copyBusyId||pendingExpired(displayedRequest)" @click="copyRequest(displayedRequest.id,$event)"/>
              <button v-else type="button" class="purchase-btn purchase-btn-primary" @click="copyRequest(displayedRequest.id, $event)">Sao chép mã yêu cầu</button>
              <p v-if="copyNotice && copiedRequestId === displayedRequest.id && (!v1 || (!walletStale && !pendingExpired(displayedRequest)))" role="status">{{ copyNotice }}</p>
              <code v-if="copyFailed && copiedRequestId === displayedRequest.id && (!v1 || (!walletStale && !pendingExpired(displayedRequest)))" class="prepaid-request-code">{{ displayedRequest.id }}</code>
              <small v-if="displayedRequest.expiresAt">Hạn thanh toán: {{ dateText(displayedRequest.expiresAt) }}</small>
              <small>{{ pendingExpired(displayedRequest) ? 'Đã qua hạn. Không thanh toán cho đến khi ví được đối chiếu.' : 'Xuất trình mã đầy đủ tại quầy để đối soát. Không dùng mã này để nhận quà. Chỉ cấp thẻ khi đã nhận tiền.' }}</small>
            </template>
            <template v-else-if="displayedRequest.claimCode && !displayedRequest.claimed">
              <p>{{ formatMoney(displayedRequest.faceValue) }} · Thẻ đã sẵn sàng gửi tặng.</p>
              <button type="button" class="purchase-btn purchase-btn-primary" :disabled="v1 && (walletStale || walletBlockingRead)" :aria-expanded="visibleGift === displayedRequest.id" :aria-controls="'prepaid-gift-'+displayedRequest.id" @click="revealGift(displayedRequest.id)">{{ visibleGift === displayedRequest.id ? 'Ẩn thông tin nhận quà' : 'Gửi quà' }}</button>
              <GiftShareFields v-if="visibleGift === displayedRequest.id && (!v1 || !walletStale)" :id="'prepaid-gift-'+displayedRequest.id" :code="displayedRequest.claimCode" :link="shareLink(displayedRequest.claimCode)" :expires-at="displayedRequest.linkExpiresAt" :busy="managing || networkLocked || (v1 && walletBlockingRead)" />
            </template>
            <div v-if="displayedRequest.status === 'PENDING' || displayedRequest.claimCode" class="prepaid-request-meta">
              <small v-if="displayedRequest.designated">Chỉ người nhận chỉ định mới nhận được.</small>
              <small v-if="displayedRequest.linkExpiresAt">Hạn mã và liên kết: {{ dateText(displayedRequest.linkExpiresAt) }}</small>
              <button type="button" class="purchase-text-link" :disabled="managing || networkLocked || (v1 && (walletBlockingRead || !!walletError || pendingExpired(displayedRequest)))" @click="manage(displayedRequest)">{{ !v1 && confirming === displayedRequest.id ? (displayedRequest.claimCode ? 'Xác nhận vô hiệu link cũ và cấp lại' : 'Xác nhận hủy yêu cầu') : (displayedRequest.claimCode ? 'Đổi liên kết' : 'Hủy yêu cầu') }}</button>
              <button type="button" v-if="!v1 && confirming === displayedRequest.id" class="purchase-text-link" :disabled="managing" @click="confirming=''">Quay lại</button>
              <p v-if="!v1 && confirming === displayedRequest.id && manageError" role="alert">{{ manageError }}</p>
            </div>
            <button type="button" class="purchase-btn purchase-btn-outline prepaid-another" :disabled="managing || purchaseBusy" @click="beginNewPurchase">Tạo yêu cầu khác</button>
          </div>
          <p v-else-if="loadingPlans&&(!v1||!planError)" role="status">Đang tải các gói thẻ…</p>
          <p v-else-if="planError" class="prepaid-error" role="alert">{{ planError }} <DopAsyncButton v-if="v1" class="purchase-text-link" variant="ghost" icon="refresh" :label="loadingPlans?'Đang tải…':'Thử lại'" :reserve-labels="reserveRetryLabels" :phase="loadingPlans?'checking':'retry'" @click="loadPlans()"/><button v-else type="button" class="purchase-text-link" @click="loadPlans()">Thử lại</button></p>
          <p v-else-if="!(v1?visiblePlans:plans).length" class="prepaid-muted">Chưa có gói thẻ đang bán.</p>
          <p v-else-if="v1 && connected && walletError" class="prepaid-muted">Kiểm tra lại ví thẻ trước khi tạo yêu cầu.</p>
          <form v-else-if="v1" class="prepaid-v1-form prepaid-v1-showcase-layout" :data-denomination="currentPlan?v1Denomination(currentPlan.faceValue):'neutral'" novalidate @submit.prevent="buyCard">
            <div class="prepaid-v1-showcase-column">
              <component v-if="V1GiftShowcase" :is="V1GiftShowcase" :plans="visiblePlans" :concept="giftConcept" :model-value="choice" :disabled="purchaseBusy||planChecking" @update:model-value="selectOffer" @exchange-busy="showcaseBusy=$event"/>
              <p v-if="selectionNotice" class="prepaid-error" role="alert">{{selectionNotice}}</p>
            <div v-if="showroomCompact && visiblePlans.length>4" class="prepaid-v1-change-amount" data-hero-extra-picker>
              <span>{{ visiblePlans.length }} mệnh giá</span>
              <button ref="amountTrigger" type="button" class="purchase-text-link" :disabled="purchaseBusy||showcaseBusy" aria-haspopup="dialog" @click="showAmounts">Đổi mệnh giá <ChevronDown :size="14" aria-hidden="true" /></button>
            </div>
            <DopResponsiveFormSheet :open="amountOpen" :enabled="true" modal-placement="bottom" title-id="prepaid-v1-dialog-title" initial-focus='[aria-pressed="true"]' class="prepaid-v1-amount-dialog" :busy="purchaseBusy" @cancel="amountOpen=false" @closed="restoreAmountFocus">
              <div class="prepaid-v1-amount-sheet">
                <div class="prepaid-v1-sheet-grip" aria-hidden="true"></div>
                <div class="prepaid-v1-sheet-head"><DopTaskHeading id="prepaid-v1-dialog-title" :icon="WalletCards" title="Chọn mệnh giá" /><button type="button" class="purchase-text-link" aria-label="Đóng" @click="amountOpen=false"><X :size="20" aria-hidden="true" /></button></div>
                <p class="prepaid-muted">Chạm thẻ để chọn · giá mua đã gồm ưu đãi</p>
                <div class="prepaid-v1-sheet-options">
                  <button v-for="plan in visiblePlans" :key="plan.id" type="button" class="prepaid-v1-sheet-choice" :data-denomination="v1Denomination(plan.faceValue)" :aria-pressed="choice===plan.id" :aria-label="plan.name + ' · Giá mua ' + formatMoney(plan.price)" @click="selectAmount(plan.id)">
                    <span class="prepaid-v1-sheet-swatch" aria-hidden="true"><small>DOP MART</small>{{ compactAmount(plan.faceValue) }}</span>
                    <span class="prepaid-v1-sheet-value"><strong>{{ formatMoney(plan.faceValue) }} <Check v-if="choice===plan.id" :size="14" aria-hidden="true" /></strong><small>{{ isDenominationLabel(plan) ? 'Mệnh giá' : plan.name }}</small></span>
                    <span class="prepaid-v1-sheet-price"><b>{{ formatMoney(plan.price) }}</b><small v-if="plan.faceValue>plan.price">Tiết kiệm {{ formatMoney(plan.faceValue-plan.price) }}</small><small v-else>Đúng mệnh giá</small></span>
                  </button>
                </div>
              </div>
            </DopResponsiveFormSheet>
            </div>
            <div class="prepaid-v1-lower">
              <div v-if="currentPlan" class="prepaid-v1-offer-head" aria-live="polite">
                <small>DOP Gift · {{ (giftConcept === 'break-club' ? v1BreakName(currentPlan.faceValue) : v1GiftHeroName(currentPlan.faceValue)) || compactAmount(currentPlan.faceValue).toUpperCase() }}</small>
                <div><strong>{{formatMoney(currentPlan.price)}}</strong><s v-if="currentPlan.price<currentPlan.faceValue">{{formatMoney(currentPlan.faceValue)}}</s><span v-if="currentPlan.price<currentPlan.faceValue">Tiết kiệm {{formatMoney(currentPlan.faceValue-currentPlan.price)}}</span></div>
                <p class="prepaid-muted">Số dư khi phát hành: <b>{{formatMoney(currentPlan.faceValue)}}</b></p>
              </div>
              <section class="prepaid-v1-recipient" aria-labelledby="prepaid-v1-recipient-heading">
                <div class="prepaid-v1-step-head">
                  <div><DopTaskHeading id="prepaid-v1-recipient-heading" :icon="UserRound" title="Dùng thẻ cho ai?" /><p>Chọn cách nhận và sử dụng thẻ.</p></div>
                </div>
                <fieldset class="prepaid-mode" :disabled="purchaseBusy">
                  <legend class="sr-only">Dùng thẻ cho ai?</legend>
                  <label class="prepaid-v1-option">
                    <input v-model="mode" type="radio" name="prepaid-mode" value="self" aria-label="Mua cho mình" aria-describedby="prepaid-v1-self-desc" />
                    <span class="prepaid-v1-choice-icon" aria-hidden="true"><UserRound :size="20" /></span>
                    <span class="prepaid-v1-choice-copy"><b>Mua cho mình</b><small id="prepaid-v1-self-desc">Thêm thẻ vào ví của bạn</small></span>
                    <span class="prepaid-v1-mode-ring" aria-hidden="true"></span>
                  </label>
                  <label class="prepaid-v1-option">
                    <input v-model="mode" type="radio" name="prepaid-mode" value="gift" aria-label="Gửi tặng" aria-describedby="prepaid-v1-gift-desc" />
                    <span class="prepaid-v1-choice-icon" aria-hidden="true"><Gift :size="20" /></span>
                    <span class="prepaid-v1-choice-copy"><b>Gửi tặng</b><small id="prepaid-v1-gift-desc">Gửi liên kết để người nhận lưu thẻ</small></span>
                    <span class="prepaid-v1-mode-ring" aria-hidden="true"></span>
                  </label>
                </fieldset>
                <template v-if="mode==='gift' && connected">
                  <div class="prepaid-v1-recipient-compact"><strong>Gửi bằng mã hoặc liên kết</strong><button type="button" class="purchase-text-link" :disabled="purchaseBusy" :aria-expanded="emailOpen" aria-controls="prepaid-v1-recipient-email" @click="toggleEmail">{{ emailOpen ? 'Bỏ chỉ định' : 'Chỉ định email →' }}</button></div>
                  <div v-if="emailOpen" id="prepaid-v1-recipient-email" class="prepaid-recipient">
                    <DopTextField id="prepaid-recipient-input" label="Email tài khoản nhận (không bắt buộc)" v-model="recipient"
                      :error="recipientValidation.errors.recipient" error-id="prepaid-recipient-error" hint-id="prepaid-recipient-hint"
                      hint="Để trống nếu tặng bằng liên kết. Người mua không thể tự nhận. Bạn cần tự gửi link." preserve-hint-on-error
                      :state="purchaseBusy?'pending':'idle'" type="email" :maxlength="254" :disabled="purchaseBusy" autocomplete="email"
                      @blur="recipientValidation.blur('recipient')" @change="recipientValidation.change('recipient')" />
                  </div>
                  <p class="prepaid-v1-recipient-note">Chỉ phát hành sau khi đối soát tiền.</p>
                </template>
                <p v-else class="prepaid-v1-recipient-note"><Info :size="17" aria-hidden="true" /> <span>{{ mode === 'gift' ? 'Sau khi đăng nhập, bạn có thể chỉ định người nhận hoặc gửi liên kết quà tặng.' : 'Thẻ được lưu vào ví sau khi DOP Mart xác nhận đã nhận tiền.' }}</span></p>
              </section>
              <p v-if="currentPlan && currentPlan.faceValue>currentPlan.price" class="purchase-note prepaid-v1-showroom-terms"><Check :size="15" aria-hidden="true"/><span><b>Quyền lợi chung:</b> Dùng cho món lẻ nguyên giá DOP Mart. Không dùng cho combo, món giảm giá hoặc gian hàng liên kết.</span></p><p v-else-if="currentPlan" class="purchase-note prepaid-v1-showroom-terms"><Check :size="15" aria-hidden="true"/><span><b>Quyền lợi chung:</b> Dùng dần số dư tại DOP Mart, không dùng cho gian hàng liên kết hoặc phí giao hàng.</span></p>
              <aside class="prepaid-v1-summary" aria-label="Tóm tắt thẻ đã chọn">
                <div class="prepaid-v1-summary-head"><DopTaskHeading level="h3" :icon="ClipboardList" title="Tóm tắt thẻ đã chọn" /><span>{{ mode === 'gift' ? 'Gửi tặng' : 'Mua cho mình' }}</span></div>
                <div v-if="currentPlan" class="prepaid-v1-summary-values" aria-live="polite">
                  <p><span>Giá trị thẻ</span><b>{{ formatMoney(currentPlan.faceValue) }}</b></p>
                  <p v-if="currentPlan.faceValue > currentPlan.price"><span>Tiết kiệm</span><b class="prepaid-v1-summary-saving">{{ formatMoney(currentPlan.faceValue - currentPlan.price) }}</b></p>

                  <p class="prepaid-v1-summary-total"><span>Thanh toán tại quầy</span><b>{{ formatMoney(currentPlan.price) }}</b></p>
                </div>
                <p v-else class="prepaid-muted">Chọn một mệnh giá để tiếp tục.</p>
                <DopAsyncButton class="purchase-btn purchase-btn-primary" type="submit" @pointerdown.prevent
                  :label="purchaseLabel" :mobile-label="planChecking?'Đang kiểm tra…':purchaseBusy?'Đang ghi nhận…':!connected?'Đăng nhập để mua':'Tạo yêu cầu'"
                  :reserve-labels="reservePurchaseLabels" :reserve-mobile-labels="reservePurchaseMobileLabels" :phase="planChecking?'checking':purchaseBusy?'pending':'idle'" :disabled="purchaseBusy||planChecking||showcaseBusy||networkLocked||!currentPlan"/>
                <p class="prepaid-v1-summary-note"><LockKeyhole :size="12" aria-hidden="true" /> Chỉ phát hành thẻ sau khi DOP Mart xác nhận đã nhận tiền.</p>
              </aside>
            </div>
            <div class="prepaid-v1-benefits" aria-label="Quyền lợi chung của thẻ">
              <div><WalletCards :size="19" aria-hidden="true"/><span><b>Mua ít hơn, dùng nhiều hơn</b><small>Giá mua theo gói, số dư đúng mệnh giá.</small></span></div>
              <div><Wallet :size="19" aria-hidden="true"/><span><b>Dùng dần, không cần dùng hết ngay</b><small>Trừ số dư theo từng đơn đủ điều kiện.</small></span></div>
              <div><Gift :size="19" aria-hidden="true"/><span><b>Gửi tặng đồng nghiệp</b><small>Chia sẻ mã hoặc liên kết sau khi phát hành.</small></span></div>
            </div>
          </form>
          <form v-else @submit.prevent="buyCard">
            <fieldset class="prepaid-plans" :disabled="purchaseBusy">
              <legend class="sr-only">Chọn mệnh giá thẻ</legend>
              <label v-for="(plan, index) in plans" :key="plan.id" class="prepaid-ticket" :data-current="plan.id === choice" :data-spectrum="superVoucher ? index % 4 : undefined">
                <input v-model="choice" type="radio" name="prepaid-plan" :value="plan.id" />
                <span v-if="superVoucher" class="prepaid-ticket-art" aria-hidden="true">
                  <svg class="prepaid-rosette" viewBox="0 0 108 108" fill="none" stroke="currentColor" focusable="false">
                    <circle cx="54" cy="54" r="45" stroke-width=".65" stroke-dasharray="1 2" />
                    <ellipse v-for="a in rosetteAngles" :key="a" cx="54" cy="54" rx="18" ry="41" stroke-width=".62" :transform="'rotate(' + a + ' 54 54)'" />
                    <path d="M54 40v28m-14-14h28m-24-10 20 20m0-20L44 64" stroke-width=".85"/>
                    <circle cx="54" cy="54" r="6" stroke-width=".7" />
                  </svg>
                  <Sparkles :size="20" /><Sparkles :size="13" />
                </span>
                <span v-if="superVoucher" class="prepaid-ticket-edition" aria-hidden="true"><Gift :size="14" /> DOP MART</span>
                <span class="prepaid-ticket-label" :class="{ 'sr-only': superVoucher && isDenominationLabel(plan) }">{{ plan.name }}</span>
                <strong>{{ formatMoney(plan.faceValue) }}</strong>
                <span class="prepaid-ticket-price">Giá mua <b>{{ formatMoney(plan.price) }}</b></span>
                <small v-if="plan.faceValue > plan.price">Tiết kiệm {{ formatMoney(plan.faceValue - plan.price) }}</small>
              </label>
            </fieldset>
            <fieldset class="prepaid-mode" :disabled="purchaseBusy">
              <legend>Dùng thẻ cho ai?</legend>
              <label><input v-model="mode" type="radio" name="prepaid-mode" value="self" /> Mua cho mình</label>
              <label><input v-model="mode" type="radio" name="prepaid-mode" value="gift" /> Gửi tặng</label>
            </fieldset>
<DopTextField v-if="v1 && mode==='gift' && connected" id="prepaid-recipient-email" class="prepaid-recipient" label="Email tài khoản nhận (không bắt buộc)"
              v-model="recipient" type="email" :maxlength="254" autocomplete="email"
              hint="Để trống nếu tặng bằng liên kết. Người mua không thể tự nhận. Bạn cần tự gửi link."
              :state="purchaseBusy ? 'pending' : 'idle'" :disabled="purchaseBusy"
              @blur="recipient = recipient.trim()" />
            <label v-else-if="mode==='gift' && connected" class="prepaid-recipient">Email tài khoản nhận (không bắt buộc)
              <input type="email" maxlength="254" class="checkout-input" v-model.trim="recipient" :disabled="purchaseBusy" />
              <small>Để trống nếu tặng bằng liên kết. Người mua không thể tự nhận. Bạn cần tự gửi link.</small>
            </label>
            <button class="purchase-btn purchase-btn-primary" type="submit" :disabled="purchaseBusy || !currentPlan">
              {{ purchaseBusy ? "Đang ghi nhận…" : !connected ? "Đăng nhập để mua thẻ" : currentPlan ? "Tạo yêu cầu mua · " + formatMoney(currentPlan.price) : "Tạo yêu cầu mua" }}
            </button>
            <p class="prepaid-muted prepaid-small">Chưa thu tiền khi tạo yêu cầu. Thẻ chỉ dùng được sau khi DOP Mart xác nhận đã nhận tiền.</p>
          </form>
          <p v-if="v1 && manageNotice" class="prepaid-notice" role="status">{{ manageNotice }}</p>
          <p v-if="purchaseError" class="prepaid-error" role="alert">{{ purchaseError }}</p>
          <p v-if="v1 && targetError && target?.kind === 'purchase'" class="prepaid-error" role="alert">{{ targetError }}</p>
        </section>
        <section v-if="!v1 || task === 'claim'" class="prepaid-panel prepaid-claim" id="nhan-the" :data-claim-first="hasClaimIntent || undefined" aria-labelledby="prepaid-claim-title">
          <div v-if="v1" class="prepaid-v1-claim-head">
            <div><DopTaskHeading id="prepaid-claim-title" tabindex="-1" :icon="Gift" :title="hasGiftLink && giftPreview==='valid' ? 'Một thẻ gửi tặng bạn' : 'Bạn được tặng thẻ?'" /><p>{{ hasClaimIntent ? "Kiểm tra thông tin trước khi nhận thẻ." : "Nhập mã hoặc liên kết từ người gửi." }}</p></div>
          </div>
          <template v-else>
            <p class="prepaid-kicker"><Gift :size="16" aria-hidden="true" /> QUÀ TẶNG</p>
            <h2 ref="claimHeading" id="prepaid-claim-title" tabindex="-1">{{ hasGiftLink && (!v1 || giftPreview==='valid') ? "Một thẻ gửi tặng bạn" : "Nhận thẻ" }}</h2>
          </template>
          <aside v-if="v1 && connected" class="prepaid-v1-claim-account">
            <div class="prepaid-v1-account-heading"><DopTaskHeading level="h3" :icon="UserRound" title="Tài khoản nhận" /></div>
            <template v-if="customer.profileReady.value"><b>{{ auth.profile.name || 'Tài khoản DOP Mart' }}</b><span>{{ auth.profile.email }}</span></template>
            <template v-else><span>Chưa xác nhận được tài khoản nhận.</span><DopAsyncButton class="purchase-text-link" variant="ghost" icon="refresh" :label="profileChecking?'Đang kiểm tra…':'Kiểm tra lại tài khoản'" :reserve-labels="reserveProfileCheckLabels" :phase="profileChecking?'checking':'retry'" :disabled="!online" @click="retryProfile"/></template>
            <small><LockKeyhole :size="14" aria-hidden="true"/> Thẻ sẽ vào ví của tài khoản này.</small>
          </aside>
          <div v-if="pendingClaimActive && !claimBusy" class="prepaid-notice" data-tone="warning" role="status">
            <p>{{ pendingClaimMissing && giftPreview==='invalid' && !walletError && !networkLocked
              ? 'Chưa thấy thẻ trong ví của tài khoản này. Mã không còn khả dụng; kiểm tra lại ví hoặc dùng mã khác.'
              : 'Chưa xác nhận được việc nhận thẻ. Kiểm tra lại ví trước khi gửi lại.' }}</p>
            <DopAsyncButton class="purchase-text-link" variant="ghost" icon="refresh"
              :label="loadingWallet?'Đang kiểm tra…':'Kiểm tra lại ví'" :reserve-labels="reserveWalletCheckLabels"
              :phase="loadingWallet?'checking':'retry'" :disabled="networkLocked||loadingWallet" @click="readWalletAction('retry')"/>
          </div>
          <p v-if="v1 && hasGiftLink && giftPreview==='checking' && !pendingClaimActive" class="prepaid-muted" role="status">Đang kiểm tra thẻ…</p>
          <p v-if="v1 && hasGiftLink && giftPreviewError && !pendingClaimActive" class="prepaid-error" role="alert">{{ giftPreviewError }} <button v-if="giftPreview==='error'" type="button" class="purchase-text-link" @click="readGiftValue(claimCode)">Thử lại</button></p>
          <p v-if="giftValue != null" class="prepaid-gift-value" :data-denomination="v1 ? v1Denomination(giftValue) : undefined"><span v-if="v1" class="prepaid-v1-gift-mark"><component v-if="V1GiftTicket && giftPreviewPlan" :is="V1GiftTicket" :plan="giftPreviewPlan" :concept="giftConcept" compact front-only/></span><span v-if="v1">Mệnh giá</span><template v-else>Mệnh giá </template> <strong>{{ formatMoney(giftValue) }}</strong></p>
          <p v-if="v1 && giftValue!=null && giftFullPriceOnly" class="purchase-note">Chỉ dùng cho món lẻ nguyên giá DOP Mart.</p>
          <p v-if="giftPreviewAllowsAction" :class="['prepaid-muted', { 'sr-only': v1 && !hasClaimIntent }]">{{ connected ? "Mỗi thẻ chỉ được nhận một lần. Sau khi nhận, thẻ thuộc tài khoản đang đăng nhập." : "Đăng nhập hoặc tạo tài khoản để nhận thẻ. Bạn sẽ quay lại đúng thẻ này." }}</p>
          <form v-if="(connected || !hasGiftLink) && giftPreviewAllowsAction" class="prepaid-claim-form" :novalidate="v1" @submit.prevent="claimCard">
            <DopTextField v-if="v1&&!hasGiftLink" id="prepaid-claim-code" label="Mã nhận quà hoặc liên kết" v-model="claimCode"
              :error="claimValidation.errors.code || claimError" error-id="prepaid-claim-error" hint-id="prepaid-claim-help"
              hint="Không nhập mã yêu cầu hoặc mã đối soát thanh toán." :state="claimBusy?'pending':'idle'" :placeholder="!hasClaimIntent?'Dán mã hoặc liên kết':undefined"
              required :minlength="6" :maxlength="2048" autocomplete="off" autocapitalize="off" :spellcheck="false" :disabled="claimBusy"
              @blur="claimValidation.blur('code')" @change="claimError=''; claimValidation.change('code')" />
            <template v-else-if="!hasGiftLink">
              <label for="prepaid-claim-code">Mã nhận quà hoặc liên kết</label>
              <input id="prepaid-claim-code" v-model.trim="claimCode" class="checkout-input" :placeholder="v1 && !hasClaimIntent ? 'Dán mã hoặc liên kết' : undefined" required minlength="6" maxlength="2048" autocomplete="off" autocapitalize="off" spellcheck="false" :disabled="claimBusy" :aria-invalid="!!claimError" :aria-describedby="claimError ? 'prepaid-claim-help prepaid-claim-error' : 'prepaid-claim-help'" />
            </template>
            <small v-if="!v1&&!hasGiftLink" id="prepaid-claim-help" class="prepaid-claim-help">Không nhập mã yêu cầu hoặc mã đối soát thanh toán.</small>
            <DopAsyncButton v-if="v1" class="purchase-btn purchase-btn-primary" type="submit" @pointerdown.prevent :label="claimBusy?'Đang nhận…':claimFormLabel" :reserve-labels="reserveClaimLabels" :phase="claimBusy?'pending':'idle'"
              :disabled="claimBusy||networkLocked||!claimCode.trim()||(pendingClaimActive && !!walletError)||(connected&&(!customer.profileReady.value||!verifiedOwner))"/>
            <button v-else class="purchase-btn purchase-btn-primary" type="submit" :disabled="claimBusy || !claimCode || (v1 && connected && (!customer.profileReady.value || !verifiedOwner))">{{ claimBusy ? "Đang nhận…" : claimFormLabel }}</button>
          </form>
          <nav v-if="!connected && hasGiftLink && giftPreviewAllowsAction" class="prepaid-actions" aria-label="Đăng nhập để nhận thẻ">
            <RouterLink v-if="v1" class="purchase-btn purchase-btn-outline" :to="claimLogin">Đã có tài khoản? Đăng nhập</RouterLink>
            <RouterLink class="purchase-btn purchase-btn-primary" :to="authPath(prepaidRoute + prepaidClaimAnchor, 'prepaid-claim', true)">Tạo tài khoản để nhận thẻ</RouterLink>
            <RouterLink v-if="!v1" class="purchase-btn purchase-btn-outline" :to="claimLogin">Đã có tài khoản? Đăng nhập</RouterLink>
          </nav>
          <button v-if="hasGiftLink" type="button" class="purchase-text-link prepaid-back" :disabled="claimBusy" @click="cancelGift">Dùng mã khác</button>
          <p v-if="claimError&&(!v1||hasGiftLink)&&!pendingClaimActive" id="prepaid-claim-error" class="prepaid-error" role="alert">{{ claimError }}</p>
          <p v-if="claimNotice" class="prepaid-notice" role="status">{{ claimNotice }}</p>
        </section>
      </div>

      <p v-if="target && !connected" class="prepaid-notice"><RouterLink :to="authPath(route.fullPath, 'prepaid-wallet')">Đăng nhập để xem thẻ hoặc yêu cầu mua</RouterLink></p>
      <section v-if="v1 ? task === 'wallet' : connected" class="prepaid-panel prepaid-wallet" aria-labelledby="prepaid-wallet-title" :aria-busy="v1 ? walletBlockingRead : loadingWallet">
        <header class="prepaid-wallet-head">
          <div><p v-if="!v1" class="prepaid-kicker">VÍ VOUCHER / THẺ TRẢ TRƯỚC</p><DopTaskHeading v-if="v1" id="prepaid-wallet-title" :icon="Wallet" title="Thẻ của tôi" /><h2 v-else id="prepaid-wallet-title">Thẻ của tôi</h2></div>
          <RouterLink v-if="v1" to="/prepaid" class="purchase-btn prepaid-v1-wallet-buy" :class="connected ? 'purchase-btn-primary' : 'purchase-btn-outline'">{{ connected ? 'Mua thêm thẻ' : 'Mua thẻ' }} <ArrowRight :size="16" aria-hidden="true"/></RouterLink>
          <div v-if="wallet" class="prepaid-wallet-balance" :data-stale="v1 && walletStale ? true : undefined"><span>{{ walletStale ? "Số dư lần tải gần nhất" : "Số dư khả dụng" }}</span><strong>{{ formatMoney(balance) }}</strong></div>
          <DopAsyncButton v-if="connected&&v1" class="purchase-text-link prepaid-wallet-refresh" variant="ghost" icon="refresh" mobile-icon-only aria-label="Làm mới"
             :label="walletReadOrigin==='refresh'?'Đang làm mới…':'Làm mới'" :reserve-labels="reserveRefreshLabels" :phase="walletReadOrigin==='refresh'?'checking':'idle'" :disabled="loadingWallet||purchaseBusy||claimBusy||managing||networkLocked" @click="readWalletAction('refresh')"/>
          <button v-else-if="connected" type="button" class="purchase-text-link prepaid-wallet-refresh" :disabled="loadingWallet || purchaseBusy || claimBusy" @click="loadWallet(false)">Làm mới</button>
        </header>
        <p v-if="v1 && manageNotice" class="prepaid-notice" role="status">{{ manageNotice }}</p>
        <p v-if="v1 && claimNotice" class="prepaid-notice" role="status">{{ claimNotice }}</p>
        <component
          v-if="v1 && !connected && V1GiftEmptyHairline"
          :is="V1GiftEmptyHairline"
          variant="signed-out"
          title="Đăng nhập để mở ví thẻ DOP Gift"
          description="Theo dõi số dư khả dụng, lịch sử trừ tiền và các yêu cầu mua thẻ của bạn."
        >
          <template #action>
            <RouterLink class="purchase-btn purchase-btn-primary prepaid-wallet-login" :to="authPath('/account/prepaid', 'prepaid-wallet')">Đăng nhập</RouterLink>
          </template>
        </component>
        <p v-if="loadingWallet && !wallet" role="status">Đang tải thẻ…</p>
        <p v-if="walletError" class="prepaid-error" role="alert">{{ walletError }}</p>
        <p v-if="targetError" class="prepaid-error" role="alert">{{ targetError }}</p>
        <template v-if="wallet">
          <div :class="v1 ? 'prepaid-v1-wallet-grid' : undefined" :style="v1 ? undefined : contentsStyle">
          <div :class="v1 ? 'prepaid-v1-wallet-column' : undefined" :style="v1 ? undefined : contentsStyle">
          <DopTaskHeading v-if="v1" level="h3" :icon="WalletCards" title="Thẻ đang sở hữu" />
          <div class="prepaid-filters" role="group" aria-label="Lọc thẻ">
            <template v-if="v1"><button v-for="filter in walletFilters" :key="filter.id" type="button" :aria-pressed="cardFilter===filter.id" @click="cardFilter=filter.id">{{filter.label}}</button></template>
            <template v-else><button type="button" :aria-pressed="!showUsed" @click="showUsed = false">Đang dùng</button>
            <button type="button" :aria-pressed="showUsed" @click="showUsed = true">Đã dùng hết</button></template>
          </div>
          <component
            v-if="v1 && !filterCards.length && V1GiftEmptyHairline"
            :is="V1GiftEmptyHairline"
            variant="cards"
            :title="cardFilter==='suspended'?'Chưa có thẻ tạm khóa':cardFilter==='closed'?'Chưa có thẻ đã kết thúc':'Chưa có thẻ quà tặng đang dùng'"
            :description="cardFilter==='suspended'?'Thẻ tạm khóa không thể dùng để thanh toán.':cardFilter==='closed'?'Thẻ đã dùng hết hoặc đảo phát hành sẽ hiển thị tại đây.':'Chọn một mệnh giá DOP Gift để dùng dần tại quầy hoặc gửi tặng đồng nghiệp.'"
            :action-label="cardFilter==='active' ? 'Chọn mệnh giá DOP Gift' : undefined"
            @action="setTask('buy')"
          />
          <p v-else-if="!filterCards.length" class="prepaid-muted">{{ showUsed ? "Chưa có thẻ đã dùng hết." : "Bạn chưa có thẻ đang dùng." }}</p>
          <ul v-else class="prepaid-records">
            <li v-for="card in filterCards" :id="'prepaid-card-' + card.id" :key="card.id" :data-denomination="v1 ? v1Denomination(card.faceValue) : undefined" :data-status="v1 ? card.status : undefined" tabindex="-1">
              <details @toggle="inspectHistory(card.id, $event)">
                <summary>
                  <span v-if="V1GiftTicket" class="prepaid-v1-owned-art" :data-denomination="v1Denomination(card.faceValue)" aria-hidden="true"><component :is="V1GiftTicket" :plan="card" :concept="giftConcept" compact front-only/></span>
                  <span :class="v1 ? 'prepaid-v1-owned-copy' : undefined"><strong>{{ card.name }}</strong><small v-if="v1 && card.fullPriceOnly">Chỉ món lẻ nguyên giá</small><small>{{ v1 ? '••' : ' · •' }}{{ card.id.slice(-4) }} <span v-if="v1" class="prepaid-v1-card-state">{{ giftStates[card.status] || (card.status === 'ACTIVE' ? 'Đang dùng' : card.status === 'USED' ? 'Đã dùng hết' : 'Chưa nhận') }}</span><template v-else>{{ giftStates[card.status] }}</template></small></span>
                  <span v-if="v1" class="prepaid-v1-owned-amount"><small>Số dư</small><strong class="prepaid-v1-owned-balance">{{ formatMoney(card.balance) }}</strong></span><strong v-else>{{ formatMoney(card.balance) }}</strong><ChevronDown v-if="v1" class="prepaid-v1-ledger-chevron" :size="16" aria-hidden="true"/>
                </summary>
                <p class="prepaid-muted prepaid-ledger-face">Mệnh giá {{ formatMoney(card.faceValue) }}<span v-if="v1"> · Lịch sử giao dịch</span></p>
                <ul class="prepaid-history" aria-label="Lịch sử thẻ">
                  <li v-for="entry in historyRows(card.id)" :key="entry.id" :data-kind="v1 ? entry.kind : undefined">
                    <div class="prepaid-history-copy"><strong>{{ entryName[entry.kind] }}</strong>
                      <small><RouterLink v-if="entry.orderId" :to="{ path: '/orders', query: { order: entry.orderId } }" :aria-label="'Xem đơn ' + entry.orderId">#{{ entry.orderId.slice(-8) }}</RouterLink><span v-if="entry.orderId"> · </span><time :datetime="entry.createdAt">{{ dateText(entry.createdAt) }}</time></small></div>
                    <div class="prepaid-history-amount"><strong>{{ entry.amount < 0 ? '−' : '+' }}{{ formatMoney(Math.abs(entry.amount)) }}</strong><small v-if="entry.balanceAfter != null">Còn {{ formatMoney(entry.balanceAfter) }}</small></div>
                  </li>
                </ul>
                <template v-if="v1">
                  <p v-if="history[card.id]?.busy&&!history[card.id].page&&!historyReadAction[card.id]" role="status">Đang tải lịch sử thẻ…</p>
                  <p v-if="history[card.id]?.error||historyReadAction[card.id]==='retry'" class="prepaid-error" :role="history[card.id]?.error?'alert':'status'">{{history[card.id]?.error?(history[card.id].invalidated?'Lịch sử vừa thay đổi. Kiểm tra lại ví.':'Chưa tải đủ lịch sử.'):''}}
                    <DopAsyncButton class="purchase-text-link" variant="ghost" :label="historyReadAction[card.id]==='retry'?'Đang tải…':'Thử lại'" :reserve-labels="reserveRetryLabels" :phase="historyReadAction[card.id]==='retry'?'checking':'retry'" icon="refresh" :disabled="walletStale" @click="readHistoryAction(card.id,'retry')"/>
                  </p>
                  <DopAsyncButton v-else-if="history[card.id]?.page&&history[card.id].entries.length<history[card.id].entryCount"
                    class="purchase-text-link" variant="ghost" icon="none" :label="history[card.id].busy?'Đang tải…':'Xem giao dịch cũ hơn'"
                    :reserve-labels="reserveHistoryMoreLabels" :phase="history[card.id].busy?'checking':'idle'" :disabled="walletStale" @click="readHistoryAction(card.id,'more')"/>
                </template>
                <template v-else>
                  <p v-if="history[card.id]?.busy" role="status">Đang tải lịch sử thẻ…</p>
                <p v-else-if="history[card.id]?.error" class="prepaid-error" role="alert">
                  Chưa tải đủ lịch sử. <button class="purchase-text-link" type="button" @click="loadHistory(card.id)">Thử lại</button>
                </p>
                <button v-else-if="history[card.id]?.page && history[card.id].entries.length < history[card.id].entryCount"
                  class="purchase-text-link" type="button" @click="loadHistory(card.id)">Xem giao dịch cũ hơn</button>
                </template>
              </details>
            </li>
          </ul>
          </div>
          <div :class="v1 ? 'prepaid-v1-wallet-column' : undefined" :style="v1 ? undefined : contentsStyle">
          <DopTaskHeading v-if="v1" level="h3" id="prepaid-requests-title" :icon="ClipboardList" title="Yêu cầu mua thẻ" /><h3 v-else-if="requestHistory.length || !displayedRequest" id="prepaid-requests-title">Yêu cầu mua thẻ</h3>
          <EmptyState v-if="v1 && !requestHistory.length" compact icon="voucher" message="Chưa có yêu cầu mua." />
          <p v-else-if="!requestHistory.length && !displayedRequest" class="prepaid-muted">Chưa có yêu cầu mua.</p>
          <ul v-else-if="requestHistory.length" class="prepaid-records prepaid-requests" aria-labelledby="prepaid-requests-title">
            <li v-for="purchase in requestHistory" :id="'prepaid-purchase-' + purchase.id" :key="purchase.id" :data-status="v1 ? purchase.status : undefined" tabindex="-1">
              <div class="prepaid-request-row"><div><strong>{{ purchase.name }}</strong> · {{ purchase.mode === "gift" ? "Gửi tặng" : "Mua cho mình" }}<small :class="v1 ? 'prepaid-v1-request-status' : undefined">{{ purchaseStatus(purchase) }}</small></div><b>{{ formatMoney(purchase.price) }}</b></div>
              <p class="prepaid-muted prepaid-request-code">Mã yêu cầu <code :title="purchase.id">#{{ shortReference(purchase.id) }}</code></p>
              <DopAsyncButton v-if="purchase.status==='PENDING'&&v1" class="purchase-btn purchase-btn-outline prepaid-v1-request-copy" variant="outline" icon="copy" :aria-label="'Sao chép mã ' + purchase.id"
                :label="copyBusyId===purchase.id?'Đang sao chép…':copySuccessId===purchase.id?'Đã sao chép':'Sao chép mã'"
                :reserve-labels="reserveCopyCodeLabels" :phase="copyBusyId===purchase.id?'pending':copySuccessId===purchase.id?'success':'idle'" :disabled="walletStale||walletBlockingRead||!!copyBusyId||pendingExpired(purchase)" @click="copyRequest(purchase.id,$event)"/>
              <button v-else-if="purchase.status === 'PENDING'" type="button" class="purchase-text-link" :aria-label="'Sao chép mã ' + purchase.id" @click="copyRequest(purchase.id, $event)">Sao chép mã</button>
              <p v-if="copyNotice && copiedRequestId === purchase.id && purchase.status === 'PENDING' && (!v1 || (!walletStale && !pendingExpired(purchase)))" class="prepaid-muted" role="status">{{ copyNotice }}</p>
              <code v-if="copyFailed && copiedRequestId === purchase.id && (!v1 || (!walletStale && !pendingExpired(purchase)))" class="prepaid-request-code">{{ purchase.id }}</code>
              <p v-if="purchase.status === 'PENDING'" class="prepaid-muted">{{ pendingExpired(purchase) ? "Đã qua hạn. Không thanh toán cho đến khi ví được đối chiếu." : v1 ? "Đưa mã tại quầy. Chỉ phát hành khi đã xác nhận nhận tiền." : "Đưa mã yêu cầu này tại quầy DOP Mart để thanh toán. Thẻ chỉ được cấp sau khi DOP xác nhận đã nhận tiền." }}</p>
<div v-if="purchase.status==='PENDING'||purchase.claimCode" class="prepaid-request-meta">
              <small v-if="purchase.linkExpiresAt">Hạn mã và liên kết: {{ dateText(purchase.linkExpiresAt) }}. Hết hạn? Chọn Đổi liên kết.</small>
              <small v-if="purchase.designated">Chỉ tài khoản được chỉ định mới nhận được.</small>
              <small v-if="purchase.status==='PENDING' && purchase.expiresAt">Thanh toán trước {{ dateText(purchase.expiresAt) }}</small>
              <button type="button" class="purchase-text-link" :class="v1 ? (purchase.claimCode ? 'prepaid-v1-request-rotate' : 'prepaid-v1-request-cancel') : undefined" :disabled="managing || networkLocked || (v1 && (walletBlockingRead || !!walletError || pendingExpired(purchase)))" @click="manage(purchase)">{{ !v1 && confirming===purchase.id ? (purchase.claimCode?'Xác nhận vô hiệu link cũ và cấp lại':'Xác nhận hủy yêu cầu') : (purchase.claimCode?'Đổi liên kết':'Hủy yêu cầu') }}</button>
              <button type="button" v-if="!v1 && confirming===purchase.id" class="purchase-text-link" :disabled="managing" @click="confirming=''">Quay lại</button>
              <p v-if="!v1 && confirming===purchase.id && manageError" role="alert">{{ manageError }}</p>
            </div>
              <template v-if="purchase.status === 'CONFIRMED' && purchase.mode === 'gift' && !purchase.claimed && purchase.claimCode">
                <button class="purchase-btn purchase-btn-outline" type="button" :disabled="v1 && (walletStale || walletBlockingRead)" :aria-expanded="visibleGift === purchase.id" :aria-controls="'prepaid-gift-'+purchase.id" @click="revealGift(purchase.id)">{{ visibleGift === purchase.id ? "Ẩn thông tin nhận quà" : "Gửi quà" }}</button>
                <GiftShareFields v-if="visibleGift === purchase.id && (!v1 || !walletStale)" :id="'prepaid-gift-'+purchase.id" :code="purchase.claimCode" :link="shareLink(purchase.claimCode)" :expires-at="purchase.linkExpiresAt" :busy="managing || networkLocked || (v1 && walletBlockingRead)" />
              </template>
            </li>
          </ul>
          </div>
          </div>
        </template>
        <RouterLink v-if="v1" :to="{name:'account',query:{tab:'vouchers'}}" class="purchase-text-link prepaid-v1-wallet-link">Mở ví voucher <ArrowRight :size="15" aria-hidden="true" /></RouterLink>
      </section>
      </div>
    </div>
    <V1ConfirmationDialog v-if="v1" :open="!!confirmingRequest"
      :title="confirmingRequest?.claimCode ? 'Đổi liên kết nhận quà?' : 'Hủy yêu cầu mua thẻ?'"
      :message="confirmingRequest?.claimCode ? 'Mã và liên kết cũ sẽ mất hiệu lực. Bạn cần gửi mã hoặc liên kết mới cho người nhận.' : 'Yêu cầu đang chờ thanh toán sẽ bị hủy. Bạn có thể tạo yêu cầu mua thẻ mới nếu muốn.'"
      :confirm-label="confirmingRequest?.claimCode ? 'Xác nhận vô hiệu link cũ và cấp lại' : 'Xác nhận hủy yêu cầu'"
      :busy="managing" :can-confirm="!networkLocked && !loadingWallet && !walletError && !!confirmingRequest && !pendingExpired(confirmingRequest)" :status="loadingWallet && !managing ? 'Đang kiểm tra trạng thái yêu cầu…' : ''" :error="manageError || walletError || (networkLocked ? networkMessage : '')"
      @confirm="confirmingRequest && manage(confirmingRequest)" @cancel="confirming=''" />
  </main>
</template>
