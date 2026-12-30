<script setup lang="ts">
import { Check, LoaderCircle, Store, Ticket } from '@lucide/vue';
import VoucherActionButton from './VoucherActionButton.vue';
import { shoppingForGroup } from '../../stores/groupShopping';

export interface VoucherItem {
  code: string;
  issuer?: string;
  issuerKind?: 'dop' | 'partner';
  expiry?: string;
  title: string;
  desc: string;
  amount: number;
  tone?: string;
  icon?: string;
  iconBg?: string;
  benefit?: string;
  benefitLabel?: string;
  condition?: string;
}

const props = defineProps<{
  v: VoucherItem;
  isSaved: boolean;
  busy?: boolean;
  saving?: boolean;
  checking?: boolean;
  problem?: { message: string; uncertain: boolean };
}>();

const emit = defineEmits<{
  save: [code: string, amount: number];
  use: [];
  check: [];
}>();

const v1 = __STOREFRONT_DESIGN__ === 'v1';
</script>

<template>
  <article class="voucher-ticket" :class="v.tone" :data-voucher-issuer="v.issuerKind ?? 'dop'">
    <div class="v1-voucher-value">
      <span>{{ v.benefitLabel }}</span>
      <strong>{{ v.benefit }}</strong>
    </div>
    <div class="v1-voucher-summary">
      <small v-if="v.issuer" class="voucher-code voucher-issuer-name">
        <Store v-if="v.issuerKind === 'partner'" :size="14" aria-hidden="true" />
        <Ticket v-else :size="14" aria-hidden="true" />
        <span>{{ v.issuer }}</span>
      </small>
      <h3>{{ v.title }}</h3>
      <span v-if="v.title !== v.code" class="voucher-code">{{ v.code }}</span>
      <p class="voucher-ticket-description">{{ v.condition || v.desc }}</p>
      <small v-if="v.expiry" class="voucher-ticket-description">{{ v.expiry }}</small>
    </div>
    <VoucherActionButton
      v-if="v1"
      :target="{ code: v.code }"
      :issuer="v.issuer"
      :is-saved="isSaved"
      :for-group="shoppingForGroup"
      :busy="busy"
      :saving="saving"
      :checking="checking"
      :problem="problem"
      class-name="btn-save-code"
      @save="emit('save', v.code, v.amount)"
      @use="emit('use')"
      @check="emit('check')"
    />
    <button
      v-else
      type="button"
      class="btn-save-code"
      :class="{ saved: isSaved }"
      :disabled="isSaved || busy"
      :aria-busy="saving || undefined"
      :aria-label="(isSaved ? 'Đã lưu ' : 'Lưu mã ') + v.code + (v.issuer && v.issuer !== 'DOP Mart' ? ' · ' + v.issuer : '')"
      @click="emit('save', v.code, v.amount)"
    >
      <LoaderCircle v-if="saving" :size="15" class="commerce214-spinner" aria-hidden="true" />
      <Check v-else-if="isSaved" :size="15" aria-hidden="true" />
      <span>{{ saving ? 'Đang lưu…' : isSaved ? 'Đã lưu' : 'Lưu mã' }}</span>
    </button>
  </article>
</template>
