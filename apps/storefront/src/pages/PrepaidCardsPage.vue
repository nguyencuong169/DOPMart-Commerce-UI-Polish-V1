<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { ArrowRight, Gift, Sparkles, WalletCards } from "@lucide/vue";
import BreadcrumbTrail from "../components/common/BreadcrumbTrail.vue";
import * as customer from "../services/customer";
import { formatMoney } from "../utils/formatMoney";
import { createId } from "../utils/createId";
import {
  parsePrepaidGiftFragment, prepaidClaimAnchor, prepaidGiftPath, prepaidRoute,
  type PrepaidEntry, type PrepaidPlan, type PrepaidPurchase, type PrepaidWallet,
} from "../utils/prepaidCards";

import {giftInput,giftStates} from '../../../prepaid-commerce'

const recipient=ref(''),confirming=ref(''),managing=ref(false),manageError=ref('')
async function manage(row:PrepaidPurchase){
  if(managing.value)return
  manageError.value=''
  if(confirming.value!==row.id){confirming.value=row.id;return}
  managing.value=true
  try{
    await customer.request('/commerce/prepaid/purchases/'+encodeURIComponent(row.id)+(row.claimCode?'/rotate':'/cancel'),'POST',row.claimCode?{code:row.claimCode}:{})
    visibleGift.value=''
    confirming.value=''
    await loadWallet()
  }catch{manageError.value='Chưa xác nhận được thay đổi. Tải lại để kiểm tra.'}
  finally{managing.value=false}
}
const v3 = __STOREFRONT_DESIGN__ === "v3";
const v2 = __STOREFRONT_DESIGN__ === "v2";
const superVoucher = v3 || v2 || __STOREFRONT_DESIGN__ === "v1";
const route = useRoute(), router = useRouter();
const connected = customer.connected;
const plans = ref<PrepaidPlan[]>([]), wallet = ref<PrepaidWallet | null>(null);
const loadingPlans = ref(false), loadingWallet = ref(false);
const planError = ref(""), walletError = ref("");
const choice = ref(typeof route.query.plan === "string" ? route.query.plan : "");
const mode = ref<"self" | "gift">(route.query.for === "gift" ? "gift" : "self");
const currentPlan = computed(() => plans.value.find(plan => plan.id === choice.value));
const purchaseBusy = ref(false), purchaseNotice = ref(""), purchaseError = ref("");
const claimBusy = ref(false), claimError = ref(""), claimNotice = ref("");
const giftKey = "dop.prepaid.gift.v1";
const claimCode = ref("");
const giftValue = ref<number>();
const hasGiftLink = ref(false);
const claimHeading = ref<HTMLElement>();
const showUsed = ref(false), visibleGift = ref("");
const giftCopied = ref("");
const history = reactive<Record<string, { entries: PrepaidEntry[]; page: number; entryCount: number; busy: boolean; error: boolean }>>(Object.create(null));
const filterCards = computed(() => (wallet.value?.cards ?? []).filter(card => (card.balance === 0) === showUsed.value));
const balance = computed(() => (wallet.value?.cards ?? []).reduce((sum, card) => sum + (card.status === "ACTIVE" ? card.balance : 0), 0));
const dateFormat = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });
const dateText = (value: string) => Number.isNaN(Date.parse(value)) ? "" : dateFormat.format(new Date(value));
const entryName: Record<PrepaidEntry["kind"], string> = { REVERSAL:"Đảo phát hành", ISSUE: "Kích hoạt thẻ", DEBIT: "Thanh toán đơn hàng", REFUND: "Hoàn số dư" };
const claimFormLabel = computed(() => connected.value ? "Nhận thẻ vào tài khoản này" : "Lưu mã và đăng nhập");
const hasClaimIntent = computed(() => route.hash === prepaidClaimAnchor || hasGiftLink.value);
const authPath = (destination: string, intent: string, register = false) => ({
  name: "login", query: { redirect: destination, intent, ...(register ? { mode: "register" } : {}) },
});
const claimLogin = computed(() => authPath(prepaidRoute + prepaidClaimAnchor, "prepaid-claim"));

let epoch = 0, claimEpoch = 0, alive = true;
const requestKeys = new Map<string, string>();
function storeClaim(code: string) {
  try { sessionStorage.setItem(giftKey, code); } catch { /* manual input remains available */ }
}
function forgetClaim() {
  try { sessionStorage.removeItem(giftKey); } catch { /* inaccessible session storage */ }
}
function readClaim() {
  try { return sessionStorage.getItem(giftKey) ?? ""; } catch { return ""; }
}
async function readGiftValue(code: string) {
  const current = ++claimEpoch;
  giftValue.value = undefined;
  if (!code) return;
  try {
    const result = await customer.request<{ faceValue: number }>("/commerce/prepaid/claim-preview", "POST", { code });
    if (alive && current === claimEpoch && Number.isSafeInteger(result?.faceValue)) giftValue.value = result.faceValue;
  } catch { /* do not clear a code on transport error; claim shows explicit errors */ }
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
  if (state) void nextTick(() => claimHeading.value?.focus());
}, { immediate: true, flush: "post" });

async function loadPlans() {
  loadingPlans.value = true;
  planError.value = "";
  try {
    const fresh = await customer.request<PrepaidPlan[]>("/commerce/prepaid/plans");
    if (!alive) return;
    plans.value = fresh.filter(plan => plan.active);
    if (!plans.value.some(plan => plan.id === choice.value)) choice.value = plans.value[0]?.id ?? "";
  } catch {
    if (alive) planError.value = "Chưa tải được các gói thẻ. Vui lòng thử lại.";
  } finally {
    if (alive) loadingPlans.value = false;
  }
}
async function loadWallet(onFailureCleared = false) {
  if (!connected.value) return;
  const requestEpoch = ++epoch;
  walletError.value = "";
  loadingWallet.value = true;
  try {
    const fresh = await customer.request<PrepaidWallet>("/commerce/prepaid");
    if (alive && requestEpoch === epoch) {
      wallet.value = fresh;
      for (const id of Object.keys(history)) delete history[id];
    }
  } catch {
    if (alive && requestEpoch === epoch) {
      walletError.value = "Chưa tải được thẻ và giao dịch. Vui lòng thử lại.";
      if (onFailureCleared) wallet.value = null;
    }
  } finally {
    if (alive && requestEpoch === epoch) loadingWallet.value = false;
  }
}
watch(connected, value => {
  if (value) void loadWallet(true);
  else {
    ++epoch;
    requestKeys.clear();
    loadingWallet.value = false;
    wallet.value = null;
    for (const id of Object.keys(history)) delete history[id];
    walletError.value = "";
    visibleGift.value = "";
    giftCopied.value = "";
    purchaseNotice.value = "";
    purchaseError.value = "";
    claimNotice.value = "";
  }
}, { immediate: true });
void loadPlans();
onBeforeUnmount(() => { alive = false; ++epoch; ++claimEpoch; });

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
  if (!plan || purchaseBusy.value) return;
  if (!connected.value) {
    const query = new URLSearchParams({ plan: plan.id, for: mode.value });
    await router.push(authPath(prepaidRoute + "?" + query, "prepaid-purchase"));
    return;
  }
  const value = mode.value, recipientEmail=value==='gift'?recipient.value.toLowerCase():'';
  const action = JSON.stringify([plan.id,value,recipientEmail]);
  const key = requestKeys.get(action) ?? createId();
  requestKeys.set(action, key);
  purchaseBusy.value = true;
  purchaseNotice.value = "";
  purchaseError.value = "";
  try {
    const purchased = await customer.request<PrepaidPurchase>("/commerce/prepaid/purchases", "POST", { planId: plan.id, mode: value, key, ...(recipientEmail?{recipientEmail}:{}) });
    if (!alive || !connected.value) return;
    requestKeys.delete(action);
    purchaseNotice.value = purchaseStatus(purchased);
    if (wallet.value && !wallet.value.purchases.some(row => row.id === purchased.id)) {
      wallet.value = { ...wallet.value, purchases: [purchased, ...wallet.value.purchases] };
    }
    await loadWallet();
  } catch (error) {
    if (alive && connected.value) purchaseError.value = getMessage(error, "Chưa xác nhận được yêu cầu mua thẻ. Hãy thử lại với cùng lựa chọn.");
  } finally {
    if (alive) purchaseBusy.value = false;
  }
}
function historyRows(id: string) {
  return history[id]?.page ? history[id].entries : wallet.value?.entries.filter(entry => entry.cardId === id) ?? [];
}
async function loadHistory(id: string) {
  if (!connected.value || !wallet.value?.cards.some(card => card.id === id)) return;
  history[id] ??= { entries: [], page: 0, entryCount: 0, busy: false, error: false };
  const state = history[id];
  if (state.busy || state.page > 0 && state.entries.length >= state.entryCount) return;
  state.busy = true;
  state.error = false;
  try {
    const response = await customer.request<{ entries: PrepaidEntry[]; pagination: { page: number; entryCount: number } }>(
      "/commerce/prepaid/cards/" + encodeURIComponent(id) + "?page=" + (state.page + 1),
    );
    if (!alive || !connected.value || history[id] !== state) return;
    const priorIds = new Set(state.entries.map(entry => entry.id));
    state.entries.push(...response.entries.filter(entry => !priorIds.has(entry.id)));
    state.page = response.pagination.page;
    state.entryCount = response.pagination.entryCount;
  } catch {
    if (alive && connected.value && history[id] === state) state.error = true;
  } finally {
    state.busy = false;
  }
}
function inspectHistory(id: string, event: Event) {
  if ((event.currentTarget as HTMLDetailsElement).open && !history[id]?.page) void loadHistory(id);
}
function purchaseStatus(purchase: PrepaidPurchase) {
  if (giftStates[purchase.status]) return giftStates[purchase.status];
  if (purchase.status === "PENDING") return "Chờ DOP Mart xác nhận đã thu tiền";
  if (purchase.mode === "self") return "Thẻ đã vào tài khoản của bạn";
  return purchase.claimed ? "Người nhận đã lưu thẻ" : "Đã xác nhận · Chờ nhận thẻ";
}
async function claimCard() {
  claimError.value = "";
  claimNotice.value = "";
  const code = giftInput(claimCode.value);
  if(!code){claimError.value='Mã hoặc liên kết không hợp lệ.';return}
  if (!code || claimBusy.value) return;
  if (!connected.value) {
    storeClaim(code);
    await router.push(claimLogin.value);
    return;
  }
  claimBusy.value = true;
  try {
    await customer.request("/commerce/prepaid/claim", "POST", { code });
    if (!alive || !connected.value) return;
    forgetClaim();
    claimCode.value = "";
    hasGiftLink.value = false;
    giftValue.value = undefined;
    ++claimEpoch;
    showUsed.value = false;
    claimNotice.value = "Thẻ đã được lưu vào tài khoản của bạn.";
    await loadWallet();
  } catch (error) {
    if (alive && connected.value) claimError.value = getMessage(error, "Chưa nhận được thẻ. Kiểm tra mã hoặc thử lại.");
  } finally {
    if (alive) claimBusy.value = false;
  }
}
function cancelGift() {
  forgetClaim();
  hasGiftLink.value = false;
  claimCode.value = "";
  giftValue.value = undefined;
  ++claimEpoch;
  claimError.value = "";
  void router.replace(prepaidRoute);
}
function revealGift(id: string) {
  visibleGift.value = visibleGift.value === id ? "" : id;
  giftCopied.value = "";
}
function shareLink(code: string) {
  const path = prepaidGiftPath(code);
  return path ? new URL(router.resolve(path).href, window.location.origin).href : "";
}
async function copyGift(code: string) {
  const url = shareLink(code);
  if (!url) return;
  try {
    await navigator.clipboard.writeText(url);
    giftCopied.value = "Đã sao chép liên kết tặng thẻ.";
  } catch {
    giftCopied.value = "Hãy chọn và sao chép liên kết trong ô bên trên.";
  }
}
</script>

<template>
  <main id="prepaid-view" class="purchase-page prepaid-page" :data-prepaid-design="v3 ? 'v3' : v2 ? 'v2' : 'v1'" aria-labelledby="prepaid-title">
    <div class="container prepaid-shell">
      <BreadcrumbTrail v-if="!v3 && !v2" :parents="[{ label: 'Ưu đãi', to: '/deals' }]" current="Thẻ trả trước" />
      <header class="prepaid-hero">
        <div>
          <p class="prepaid-kicker"><Sparkles v-if="superVoucher" :size="16" aria-hidden="true" /> {{ superVoucher ? "DOP MART · SUPER VOUCHER" : "DOP MART · THẺ TRẢ TRƯỚC" }}</p>
          <h1 id="prepaid-title">{{ v3 ? "Tặng chút vui." : v2 ? "Tặng niềm vui." : "Thẻ trả trước DOP Mart" }}</h1>
          <p v-if="!v2 && !v3">Mua một lần, dùng dần cho các đơn hàng DOP Mart hoặc gửi tặng đồng nghiệp.</p>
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
        <RouterLink :to="{ name: 'account', query: { tab: 'vouchers' } }" class="purchase-text-link prepaid-back">Ví voucher <ArrowRight :size="17" aria-hidden="true" /></RouterLink>
      </header>

      <div class="prepaid-workspace">
        <section class="prepaid-panel prepaid-shop" aria-labelledby="prepaid-plans-title">
          <p class="prepaid-kicker"><WalletCards :size="16" aria-hidden="true" /> CHỌN THẺ</p>
          <h2 id="prepaid-plans-title">{{ superVoucher ? "Chọn mệnh giá" : "Mua thẻ trả trước" }}</h2>
          <p v-if="loadingPlans" role="status">Đang tải các gói thẻ…</p>
          <p v-else-if="planError" class="prepaid-error" role="alert">{{ planError }} <button type="button" class="purchase-text-link" @click="loadPlans">Thử lại</button></p>
          <p v-else-if="!plans.length" class="prepaid-muted">Chưa có gói thẻ đang bán.</p>
          <form v-else @submit.prevent="buyCard">
            <fieldset class="prepaid-plans" :disabled="purchaseBusy">
              <legend class="sr-only">Chọn mệnh giá thẻ</legend>
              <label v-for="(plan, index) in plans" :key="plan.id" class="prepaid-ticket" :data-current="plan.id === choice" :data-spectrum="superVoucher ? index % 4 : undefined">
                <input v-model="choice" type="radio" name="prepaid-plan" :value="plan.id" />
                <span v-if="superVoucher" class="prepaid-ticket-art" aria-hidden="true">
                  <svg class="prepaid-rosette" viewBox="0 0 108 108" fill="none" stroke="currentColor" focusable="false">
                    <circle cx="54" cy="54" r="45" stroke-width=".65" stroke-dasharray="1 2" />
                    <ellipse v-for="a in [0, 30, 60, 90, 120, 150]" :key="a" cx="54" cy="54" rx="18" ry="41" stroke-width=".62" :transform="'rotate(' + a + ' 54 54)'" />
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
<label v-if="mode==='gift' && connected" class="prepaid-recipient">Email tài khoản nhận (không bắt buộc)
              <input type="email" maxlength="254" class="checkout-input" v-model.trim="recipient" :disabled="purchaseBusy" />
              <small>Để trống nếu tặng bằng liên kết. Người mua không thể tự nhận. Bạn cần tự gửi link.</small>
            </label>
            <button class="purchase-btn purchase-btn-primary" type="submit" :disabled="purchaseBusy || !currentPlan">
              {{ purchaseBusy ? "Đang ghi nhận…" : !connected ? "Đăng nhập để mua thẻ" : currentPlan ? "Tạo yêu cầu mua · " + formatMoney(currentPlan.price) : "Tạo yêu cầu mua" }}
            </button>
            <p class="prepaid-muted prepaid-small">Chưa thu tiền khi tạo yêu cầu. Thẻ chỉ dùng được sau khi DOP Mart xác nhận đã nhận tiền.</p>
          </form>
          <p v-if="purchaseError" class="prepaid-error" role="alert">{{ purchaseError }}</p>
          <p v-if="purchaseNotice" class="prepaid-notice" role="status">{{ purchaseNotice }}. Xem mã yêu cầu ở mục bên dưới.</p>
        </section>
        <section class="prepaid-panel prepaid-claim" id="nhan-the" :data-claim-first="hasClaimIntent || undefined" aria-labelledby="prepaid-claim-title">
          <p class="prepaid-kicker"><Gift :size="16" aria-hidden="true" /> QUÀ TẶNG</p>
          <h2 ref="claimHeading" id="prepaid-claim-title" tabindex="-1">{{ hasGiftLink ? "Một thẻ gửi tặng bạn" : "Nhận thẻ" }}</h2>
          <p v-if="giftValue != null" class="prepaid-gift-value">Mệnh giá <strong>{{ formatMoney(giftValue) }}</strong></p>
          <p class="prepaid-muted">{{ connected ? "Mỗi thẻ chỉ được nhận một lần. Sau khi nhận, thẻ thuộc tài khoản đang đăng nhập." : "Đăng nhập hoặc tạo tài khoản để nhận thẻ. Bạn sẽ quay lại đúng thẻ này." }}</p>
          <form v-if="connected || !hasGiftLink" class="prepaid-claim-form" @submit.prevent="claimCard">
            <template v-if="!hasGiftLink">
              <label for="prepaid-claim-code">Mã hoặc liên kết nhận thẻ</label>
              <input id="prepaid-claim-code" v-model.trim="claimCode" class="checkout-input" required minlength="6" maxlength="2048" autocomplete="off" autocapitalize="off" spellcheck="false" :disabled="claimBusy" :aria-invalid="!!claimError" :aria-describedby="claimError ? 'prepaid-claim-error' : undefined" />
            </template>
            <button class="purchase-btn purchase-btn-primary" type="submit" :disabled="claimBusy || !claimCode">{{ claimBusy ? "Đang nhận…" : claimFormLabel }}</button>
          </form>
          <nav v-if="!connected && hasGiftLink" class="prepaid-actions" aria-label="Đăng nhập để nhận thẻ">
            <RouterLink class="purchase-btn purchase-btn-primary" :to="authPath(prepaidRoute + prepaidClaimAnchor, 'prepaid-claim', true)">Tạo tài khoản để nhận thẻ</RouterLink>
            <RouterLink class="purchase-btn purchase-btn-outline" :to="claimLogin">Đã có tài khoản? Đăng nhập</RouterLink>
          </nav>
          <button v-if="hasGiftLink" type="button" class="purchase-text-link prepaid-back" :disabled="claimBusy" @click="cancelGift">Dùng mã khác</button>
          <p v-if="claimError" id="prepaid-claim-error" class="prepaid-error" role="alert">{{ claimError }}</p>
          <p v-if="claimNotice" class="prepaid-notice" role="status">{{ claimNotice }}</p>
        </section>
      </div>

      <section v-if="connected" class="prepaid-panel prepaid-wallet" aria-labelledby="prepaid-wallet-title" :aria-busy="loadingWallet">
        <header class="prepaid-wallet-head">
          <div><p class="prepaid-kicker">VÍ VOUCHER / THẺ TRẢ TRƯỚC</p><h2 id="prepaid-wallet-title">Thẻ của tôi</h2></div>
          <div v-if="wallet" class="prepaid-wallet-balance"><span>Số dư khả dụng</span><strong>{{ formatMoney(balance) }}</strong></div>
          <button type="button" class="purchase-text-link" :disabled="loadingWallet || purchaseBusy || claimBusy" @click="loadWallet(false)">Làm mới</button>
        </header>
        <p v-if="loadingWallet && !wallet" role="status">Đang tải thẻ…</p>
        <p v-if="walletError" class="prepaid-error" role="alert">{{ walletError }}</p>
        <template v-if="wallet">
          <div class="prepaid-filters" role="group" aria-label="Lọc thẻ">
            <button type="button" :aria-pressed="!showUsed" @click="showUsed = false">Đang dùng</button>
            <button type="button" :aria-pressed="showUsed" @click="showUsed = true">Đã dùng hết</button>
          </div>
          <p v-if="!filterCards.length" class="prepaid-muted">{{ showUsed ? "Chưa có thẻ đã dùng hết." : "Bạn chưa có thẻ đang dùng." }}</p>
          <ul v-else class="prepaid-records">
            <li v-for="card in filterCards" :key="card.id">
              <details @toggle="inspectHistory(card.id, $event)">
                <summary><span><strong>{{ card.name }}</strong><small> · •{{ card.id.slice(-4) }} {{ giftStates[card.status] }}</small></span><strong>{{ formatMoney(card.balance) }}</strong></summary>
                <p class="prepaid-muted">Mệnh giá {{ formatMoney(card.faceValue) }}</p>
                <ul class="prepaid-history" aria-label="Lịch sử thẻ">
                  <li v-for="entry in historyRows(card.id)" :key="entry.id">
                    <span>{{ entryName[entry.kind] }}<small v-if="entry.orderId"> · {{ entry.orderId }}</small><small> · {{ dateText(entry.createdAt) }}</small></span>
                    <strong>{{ entry.amount < 0 ? '−' : '+' }}{{ formatMoney(Math.abs(entry.amount)) }}</strong>
                  </li>
                </ul>
                <p v-if="history[card.id]?.busy" role="status">Đang tải lịch sử thẻ…</p>
                <p v-else-if="history[card.id]?.error" class="prepaid-error" role="alert">
                  Chưa tải đủ lịch sử. <button class="purchase-text-link" type="button" @click="loadHistory(card.id)">Thử lại</button>
                </p>
                <button v-else-if="history[card.id]?.page && history[card.id].entries.length < history[card.id].entryCount"
                  class="purchase-text-link" type="button" @click="loadHistory(card.id)">Xem giao dịch cũ hơn</button>
              </details>
            </li>
          </ul>
          <h3 id="prepaid-requests-title">Yêu cầu mua thẻ</h3>
          <p v-if="!wallet.purchases.length" class="prepaid-muted">Chưa có yêu cầu mua.</p>
          <ul v-else class="prepaid-records prepaid-requests" aria-labelledby="prepaid-requests-title">
            <li v-for="purchase in wallet.purchases" :key="purchase.id">
              <div class="prepaid-request-row"><div><strong>{{ purchase.name }}</strong> · {{ purchase.mode === "gift" ? "Gửi tặng" : "Mua cho mình" }}<small>{{ purchaseStatus(purchase) }}</small></div><b>{{ formatMoney(purchase.price) }}</b></div>
              <p class="prepaid-muted">Mã yêu cầu <code>{{ purchase.id }}</code></p>
              <p v-if="purchase.status === 'PENDING'" class="prepaid-muted">Đưa mã yêu cầu này tại quầy DOP Mart để thanh toán. Thẻ chỉ được cấp sau khi DOP xác nhận đã nhận tiền.</p>
<div v-if="purchase.status==='PENDING'||purchase.claimCode">
              <small v-if="purchase.linkExpiresAt">Hạn liên kết: {{ new Date(purchase.linkExpiresAt).toLocaleString('vi-VN') }}. Hết hạn? Chọn Đổi liên kết.</small>
              <small v-if="purchase.designated">Chỉ tài khoản được chỉ định mới nhận được.</small>
              <small v-if="purchase.status==='PENDING' && purchase.expiresAt">Thanh toán trước {{ new Date(purchase.expiresAt).toLocaleString('vi-VN') }}</small>
              <button type="button" class="purchase-text-link" :disabled="managing" @click="manage(purchase)">{{ confirming===purchase.id ? (purchase.claimCode?'Xác nhận vô hiệu link cũ và cấp lại':'Xác nhận hủy yêu cầu') : (purchase.claimCode?'Đổi liên kết':'Hủy yêu cầu') }}</button>
              <button type="button" v-if="confirming===purchase.id" :disabled="managing" @click="confirming=''">Quay lại</button>
              <p v-if="confirming===purchase.id && manageError" role="alert">{{ manageError }}</p>
            </div>
              <template v-if="purchase.status === 'CONFIRMED' && purchase.mode === 'gift' && !purchase.claimed && purchase.claimCode">
                <button class="purchase-btn purchase-btn-outline" type="button" :aria-expanded="visibleGift === purchase.id" :aria-controls="'prepaid-gift-'+purchase.id" @click="revealGift(purchase.id)">{{ visibleGift === purchase.id ? "Ẩn liên kết tặng" : "Mở liên kết tặng thẻ" }}</button>
                <div v-if="visibleGift === purchase.id" :id="'prepaid-gift-'+purchase.id" class="prepaid-share">
                  <label :for="'prepaid-share-'+purchase.id">Chỉ gửi liên kết này cho người nhận.</label>
                  <input :id="'prepaid-share-'+purchase.id" class="checkout-input" readonly :value="shareLink(purchase.claimCode)" />
                  <button class="purchase-btn purchase-btn-outline" type="button" @click="copyGift(purchase.claimCode)">Sao chép liên kết</button>
                  <p v-if="giftCopied" class="prepaid-notice" role="status">{{ giftCopied }}</p>
                </div>
              </template>
            </li>
          </ul>
        </template>
      </section>
    </div>
  </main>
</template>
