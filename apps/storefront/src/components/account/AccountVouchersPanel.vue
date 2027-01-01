<script setup lang="ts">
import { RouterLink } from "vue-router";
import { ArrowRight, Store, Ticket } from "@lucide/vue";
import DopAsyncButton from "../common/DopAsyncButton.vue";
import DopSelect from "../common/DopSelect.vue";
import DopTaskHeading from "../common/DopTaskHeading.vue";
import EmptyState from "../common/EmptyState.vue";
import type { PartnerOffer } from "../../stores/deals";

export type WalletTabKey = "available" | "used" | "expired";
export type WalletIssuerKey = "all" | "dop" | "partner";

export interface AccountWalletRow {
  key: string;
  code: string;
  issuer: string;
  partner: PartnerOffer | null;
  offer?: {
    endsAt?: string | null;
    dailyAccountLimited?: boolean;
    ownUses?: number | null;
  } | null;
  issue: string;
  saved: boolean;
}

defineProps<{
  v2: boolean;
  v1Wallet: boolean;
  issuerWallet: boolean;
  accountMobile: boolean;
  showPrepaidCards: boolean;
  hasLegacyLinks: boolean;
  hasSavedAny: boolean;
  walletSourceLoading: boolean;
  walletSourceUnknown: boolean;
  walletError: string;
  walletLoading: boolean;
  walletBusy: boolean;
  partnerError: string;
  partnerLoading: boolean;
  walletRows: AccountWalletRow[];
  walletTabs: readonly { readonly key: WalletTabKey; readonly label: string }[];
  walletTab: WalletTabKey;
  walletIssuer: WalletIssuerKey;
  walletBlocked: boolean;
  changingWallet: string;
  checkingWalletRemoval: boolean;
  choosingWallet: string;
  removalProblems: Record<string, { message: string; uncertain: boolean }>;
  walletDates: Intl.DateTimeFormat;
  walletCount: (tab: WalletTabKey) => number;
  walletBenefit: (row: AccountWalletRow) => string;
  walletChoiceProblem: (row: AccountWalletRow) => { message: string; uncertain: boolean } | undefined;
}>();

const emit = defineEmits<{
  "update:walletTab": [value: WalletTabKey];
  "update:walletIssuer": [value: WalletIssuerKey];
  "load-saved": [];
  "load-partner": [force: boolean];
  "change-row": [row: AccountWalletRow];
  "choose-row": [row: AccountWalletRow];
  "choose-partner": [partner: PartnerOffer];
  "choose-voucher": [code: string];
  "remove-partner": [partner: PartnerOffer];
  "remove-voucher": [code: string];
}>();
const reserveRetryLabels = ['Đang tải…', 'Thử lại'];
const walletIssuerOptions = [
  { value: 'all', label: 'Tất cả bên phát hành' },
  { value: 'dop', label: 'DOP Mart' },
  { value: 'partner', label: 'Gian hàng liên kết' },
];
const removeWalletPhaseLabels = { idle: 'Bỏ lưu', pending: 'Đang bỏ lưu…', checking: 'Đang kiểm tra…', recovery: 'Kiểm tra lại', retry: 'Bỏ lưu' };
const chooseWalletPhaseLabels = { next: 'Chọn mã', checking: 'Đang kiểm tra…', recovery: 'Kiểm tra lại' };
</script>

<template>
  <section class="purchase-panel account-vouchers-panel" :class="{ 'customer26-voucher-panel': !v2 }">
    <div class="customer26-section-heading">
      <div>
        <DopTaskHeading v-if="!v2" level="h1" class="commerce-page-title" :icon="Ticket" title="Kho mã ưu đãi" />
        <h2 v-else>Kho mã ưu đãi</h2>
        <p>
          {{ issuerWallet ? "Tối đa 30 mã khả dụng. Mã đã dùng hoặc hết hiệu lực vẫn có thể xem lại." : "Mã được lưu theo tài khoản. Điều kiện và hiệu lực được kiểm tra khi thanh toán." }}
        </p>
      </div>
      <RouterLink
        v-if="!v1Wallet && hasLegacyLinks"
        to="/deals"
        class="purchase-text-link"
        >Khám phá ưu đãi <ArrowRight :size="16" aria-hidden="true"
      /></RouterLink>
      <nav v-if="v1Wallet && !accountMobile && (walletRows.length || walletSourceUnknown)" class="v1-wallet-links" aria-label="Liên kết ưu đãi">
        <RouterLink to="/deals" class="purchase-text-link">Khám phá ưu đãi <ArrowRight :size="15" aria-hidden="true" /></RouterLink>
      </nav>
    </div>
    <RouterLink v-if="showPrepaidCards && !v1Wallet" to="/prepaid" class="purchase-btn purchase-btn-outline">
      Thẻ trả trước DOP Mart <ArrowRight :size="16" aria-hidden="true" />
    </RouterLink>
    <p v-if="walletSourceLoading && (!v1Wallet || !walletRows.length)" role="status">Đang tải ưu đãi đã lưu…</p>
    <EmptyState
      v-else-if="walletError && !v1Wallet"
      variant="error"
      :message="walletError"
      action-label="Thử lại"
      @action="emit('load-saved')"
    />
    <template v-else>
      <p v-if="v1Wallet && walletError" class="purchase-note" role="status">
        {{ walletError }}
        <DopAsyncButton
          variant="ghost"
          icon="refresh"
          class="purchase-text-link"
          :reserve-labels="reserveRetryLabels"
          :phase="walletLoading ? 'checking' : 'idle'"
          :disabled="!!changingWallet || !!choosingWallet || walletBusy"
          :label="walletLoading ? 'Đang tải…' : 'Thử lại'"
          @click="emit('load-saved')"
        />
      </p>
      <p v-if="issuerWallet && partnerError" class="purchase-note" role="status">
        {{ partnerError }}
        <DopAsyncButton
          v-if="v1Wallet"
          variant="ghost"
          icon="refresh"
          class="purchase-text-link"
          :reserve-labels="reserveRetryLabels"
          :phase="partnerLoading ? 'checking' : 'idle'"
          :disabled="!!changingWallet || !!choosingWallet || walletBusy"
          :label="partnerLoading ? 'Đang tải…' : 'Thử lại'"
          @click="emit('load-partner', true)"
        />
        <button v-else class="purchase-text-link" type="button" @click="emit('load-partner', true)">Thử lại</button>
      </p>
      <div v-if="issuerWallet" class="v1-wallet-toolbar">
        <div class="v1-wallet-tabs" role="group" aria-label="Trạng thái voucher">
          <button
            v-for="item in walletTabs"
            :key="item.key"
            type="button"
            class="purchase-btn purchase-btn-outline"
            :aria-pressed="walletTab === item.key"
            @click="emit('update:walletTab', item.key)"
          >
            {{ item.label }} ({{ walletSourceUnknown ? "—" : walletCount(item.key) }})
          </button>
        </div>
        <DopSelect
          class="v1-wallet-issuer"
          label="Bên phát hành"
          :show-label="false"
          :model-value="walletIssuer"
          :active="walletIssuer !== 'all'"
          :options="walletIssuerOptions"
          @change="emit('update:walletIssuer', $event as WalletIssuerKey)"
        />
      </div>
      <EmptyState
        v-if="!walletRows.length && !walletSourceUnknown"
        class="purchase-empty"
        icon="voucher"
        heading-level="h3"
        :title="
          issuerWallet && walletTab !== 'available'
            ? 'Chưa có voucher ' + (walletTab === 'used' ? 'đã dùng' : 'hết hiệu lực')
            : issuerWallet
              ? 'Chưa có mã khả dụng'
              : 'Chưa có mã đã lưu'
        "
        :message="
          !issuerWallet || walletTab === 'available'
            ? 'Lưu mã yêu thích tại trang ưu đãi để dùng khi đặt hàng.'
            : 'Các mã tương ứng sẽ xuất hiện tại đây.'
        "
      >
        <template #actions>
          <RouterLink to="/deals" class="purchase-btn purchase-btn-primary">Xem ưu đãi</RouterLink>
        </template>
      </EmptyState>
      <div v-else-if="walletRows.length" class="customer212-vouchers" :aria-busy="(v1Wallet && walletSourceLoading) || undefined">
        <article
          v-for="row in walletRows"
          :key="row.key"
          :id="row.partner ? 'partner-voucher-' + row.partner.id : undefined"
          class="customer212-voucher"
          :tabindex="row.partner ? -1 : undefined"
          :data-voucher-issuer="issuerWallet ? (row.partner ? 'partner' : 'dop') : undefined"
        >
          <Ticket v-if="!v1Wallet" :size="24" aria-hidden="true" />
          <div>
            <small v-if="v1Wallet" class="wallet-issuer-name voucher-issuer-name">
              <Store v-if="row.partner" :size="14" aria-hidden="true" />
              <Ticket v-else :size="14" aria-hidden="true" />
              <span>{{ row.issuer }}</span>
            </small>
            <small v-else-if="issuerWallet">{{ row.issuer }}</small>
            <strong>{{ row.code }}</strong>
            <small class="wallet-voucher-status">{{ row.issue || (row.saved ? (v1Wallet ? "Đã lưu" : "MÃ ĐÃ LƯU") : (v1Wallet ? "Đã sử dụng" : "ĐÃ SỬ DỤNG")) }}</small>
            <small v-if="v1Wallet && walletBenefit(row)" class="wallet-benefit">{{ walletBenefit(row) }}</small>
            <small v-if="v1Wallet && row.offer?.endsAt && Number.isFinite(Date.parse(row.offer.endsAt))">Đến {{ walletDates.format(new Date(row.offer.endsAt)) }}</small>
            <small v-if="v1Wallet && !row.partner && row.offer?.dailyAccountLimited">1 mã khai trương/ngày/tài khoản</small>
            <small v-if="v1Wallet && (row.offer?.ownUses ?? 0) > 0">Đã dùng {{ row.offer?.ownUses }} lượt</small>
            <small v-if="row.partner && !row.partner.storeOpen && !row.issue">Gian hàng chưa nhận đơn</small>
          </div>
          <div v-if="v1Wallet" class="customer216-voucher-actions">
            <DopAsyncButton
              v-if="row.saved"
              class="purchase-text-link"
              variant="ghost"
              :aria-label="'Bỏ lưu ' + row.code + (row.partner ? ' · ' + row.issuer : '')"
              :label="changingWallet === row.key ? (checkingWalletRemoval ? 'Đang kiểm tra…' : 'Đang bỏ lưu…') : removalProblems[row.key]?.uncertain ? 'Kiểm tra lại' : 'Bỏ lưu'"
              :phase="changingWallet === row.key ? (checkingWalletRemoval ? 'checking' : 'pending') : removalProblems[row.key]?.uncertain ? 'recovery' : removalProblems[row.key] ? 'retry' : 'idle'"
              :disabled="walletBlocked"
              icon="none"
              lock-width
              :phase-labels="removeWalletPhaseLabels"
              @click="emit('change-row', row)"
            />
            <DopAsyncButton
              v-if="row.saved && !row.issue"
              class="purchase-btn purchase-btn-primary"
              :aria-label="'Chọn mã ' + row.code + (row.partner ? ' · ' + row.issuer : '')"
              :label="choosingWallet === row.key ? 'Đang kiểm tra…' : walletChoiceProblem(row)?.uncertain ? 'Kiểm tra lại' : 'Chọn mã'"
              :phase="choosingWallet === row.key ? 'checking' : walletChoiceProblem(row)?.uncertain ? 'recovery' : 'next'"
              :disabled="walletBlocked || !!removalProblems[row.key]?.uncertain"
              icon="none"
              lock-width
              :phase-labels="chooseWalletPhaseLabels"
              @click="emit('choose-row', row)"
            />
            <small v-if="removalProblems[row.key] || walletChoiceProblem(row)" role="alert">
              {{ removalProblems[row.key]?.message || walletChoiceProblem(row)?.message }}
            </small>
          </div>
          <div v-else class="customer216-voucher-actions">
            <button
              v-if="row.saved && !row.issue"
              class="purchase-btn purchase-btn-primary"
              type="button"
              :aria-label="'Chọn mã ' + row.code + (row.partner ? ' · ' + row.issuer : '')"
              @click="row.partner ? emit('choose-partner', row.partner) : emit('choose-voucher', row.code)"
            >
              Chọn mã
            </button>
            <button
              v-if="row.saved"
              type="button"
              class="purchase-text-link"
              :aria-label="'Bỏ lưu ' + row.code + (row.partner ? ' · ' + row.issuer : '')"
              :disabled="walletBusy"
              @click="row.partner ? emit('remove-partner', row.partner) : emit('remove-voucher', row.code)"
            >
              Bỏ lưu
            </button>
          </div>
        </article>
      </div>
    </template>
    <p v-if="hasSavedAny" class="purchase-note">
      {{ v1Wallet ? "Dùng mã ở bước thanh toán." : "Bạn có thể chọn các mã đã lưu tại bước thanh toán." }}
      <RouterLink to="/cart" :aria-label="v1Wallet ? 'Xem giỏ hàng' : undefined" class="purchase-text-link">
        {{ v1Wallet ? "Giỏ hàng" : "Xem giỏ hàng" }}
      </RouterLink>
    </p>
  </section>
</template>
