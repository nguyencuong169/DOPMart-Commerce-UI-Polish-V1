<script setup lang="ts">
import { RouterLink } from "vue-router";
import { ArrowRight, Check, CheckCircle2, CircleX, Copy, Truck } from "@lucide/vue";
import DopAsyncButton from "../common/DopAsyncButton.vue";
import DopTaskHeading from "../common/DopTaskHeading.vue";
import type { Order } from "../../stores/orders";
import { orderStatusMessage } from "../../utils/customerOrders";
import { formatMoney } from "../../utils/formatMoney";
import { prepaidPaymentLabel } from "../../utils/prepaidCards";

defineProps<{
  v2: boolean;
  cancelledResult?: Order | null;
  justCreated?: Order | null;
  confirmationPartiallyCancelled: boolean;
  confirmationNeedsRefresh: boolean;
  confirmationAmountLabel: string;
  confirmationAmount: number | undefined;
  confirmationCompleted: boolean;
  copiedOrderCode: string;
  copyingOrderCode: string;
  ordersLoading: boolean;
  ordersError: string;
  orderOffline: boolean;
  shoppingReturn: string;
  deliveryStreet: (order: Order) => string;
  displayOrderCode: (id: string) => string;
  quantity: (order: Order) => number;
}>();

const emit = defineEmits<{
  "copy-order": [id: string];
  "refresh-orders": [];
  "track-created": [order: Order];
}>();
</script>

<template>
  <section v-if="cancelledResult" class="purchase-panel" aria-label="Kết quả đặt hàng" role="status">
    <div class="purchase-panel-heading">
      <div>
        <DopTaskHeading v-if="!v2" :icon="CircleX" title="Đơn hàng đã hủy" />
        <h2 v-else>Đơn hàng đã hủy</h2>
        <p>#{{ cancelledResult.id }}</p>
      </div>
    </div>
    <div class="customer26-detail-line">
      <span>Không cần thanh toán.</span>
      <strong>{{ formatMoney(0) }}</strong>
    </div>
  </section>
  <section
    v-else-if="justCreated"
    class="purchase-panel order210-confirmation commerce226-confirmation"
    :class="{ 'v2-order-success': v2 }"
    aria-label="Xác nhận đơn hàng"
  >
    <div class="commerce226-confirm-icon">
      <Check v-if="v2" :size="46" :stroke-width="3.5" aria-hidden="true" />
      <CheckCircle2 v-else :size="32" aria-hidden="true" />
    </div>
    <div class="commerce226-confirm-copy">
      <p class="purchase-kicker">HOÀN TẤT ĐẶT HÀNG</p>
      <h2>Cảm ơn bạn đã mua sắm!</h2>
      <p>{{ orderStatusMessage(justCreated.statusKey) }}</p>
      <p v-if="confirmationPartiallyCancelled" class="customer26-group-order-tag">Đã hủy một phần đơn hàng</p>
      <p v-if="v2 && deliveryStreet(justCreated)" class="v2-order-success-destination">
        <Truck :size="16" aria-hidden="true" /> Giao tới {{ deliveryStreet(justCreated) }}
      </p>
      <p v-if="justCreated.groupOrder" class="customer26-group-order-tag">Đơn nhóm · {{ justCreated.groupOrder.name }}</p>
      <div class="commerce226-confirm-code">
        <strong :title="v2 ? undefined : justCreated.id">
          <template v-if="displayOrderCode(justCreated.id) !== justCreated.id">
            <span aria-hidden="true">#{{ displayOrderCode(justCreated.id) }}</span>
            <span class="commerce27-sr-only">#{{ justCreated.id }}</span>
          </template>
          <template v-else>#{{ justCreated.id }}</template>
        </strong>
        <DopAsyncButton
          v-if="!v2"
          class="customer216-copy"
          variant="ghost"
          icon="copy"
          icon-only
          :aria-label="'Sao chép mã đơn vừa tạo ' + justCreated.id"
          :label="(copiedOrderCode === justCreated.id ? 'Đã sao chép mã đơn vừa tạo ' : copyingOrderCode === justCreated.id ? 'Đang sao chép mã đơn vừa tạo ' : 'Sao chép mã đơn vừa tạo ') + justCreated.id"
          :phase="copiedOrderCode === justCreated.id ? 'success' : copyingOrderCode === justCreated.id ? 'pending' : 'idle'"
          :disabled="!!copyingOrderCode"
          @click="emit('copy-order', justCreated.id)"
        />
        <button
          v-else
          type="button"
          class="customer216-copy"
          :aria-label="'Sao chép mã đơn vừa tạo ' + justCreated.id"
          @click="emit('copy-order', justCreated.id)"
        >
          <Copy :size="16" aria-hidden="true" />
        </button>
      </div>
    </div>
    <div class="commerce226-confirm-total">
      <span>{{ quantity(justCreated) }} sản phẩm{{ confirmationPartiallyCancelled ? " lúc đặt" : "" }} · {{ confirmationNeedsRefresh ? "Số tiền lần cập nhật gần nhất" : confirmationAmountLabel }}</span>
      <strong>{{ confirmationAmount === undefined ? "Chưa xác nhận" : formatMoney(confirmationAmount) }}</strong>
      <span v-if="confirmationCompleted">Đơn đã giao · Không cần thanh toán thêm</span>
      <span v-else-if="justCreated.prepaidAmount">{{ prepaidPaymentLabel(justCreated) }}</span>
      <div v-if="confirmationNeedsRefresh" class="commerce226-confirm-refresh">
        <p role="status">{{ ordersLoading ? "Đang cập nhật trạng thái đơn hàng…" : "Chưa xác nhận được trạng thái hoặc số tiền mới nhất." }}</p>
        <button
          v-if="ordersError || orderOffline"
          type="button"
          class="purchase-text-link"
          :disabled="orderOffline || ordersLoading"
          @click="emit('refresh-orders')"
        >
          Thử lại trạng thái đơn
        </button>
      </div>
      <div v-if="!v2" class="order-confirm-actions">
        <RouterLink :to="shoppingReturn" class="purchase-btn purchase-btn-outline">Tiếp tục mua sắm</RouterLink>
        <button type="button" class="purchase-btn purchase-btn-primary" @click="emit('track-created', justCreated)">
          Xem chi tiết đơn <ArrowRight :size="16" aria-hidden="true" />
        </button>
      </div>
      <template v-else>
        <button type="button" class="purchase-btn purchase-btn-primary" @click="emit('track-created', justCreated)">
          Theo dõi đơn <ArrowRight :size="16" aria-hidden="true" />
        </button>
        <RouterLink :to="shoppingReturn" class="purchase-btn purchase-btn-outline">
          Tiếp tục mua sắm <ArrowRight :size="16" aria-hidden="true" />
        </RouterLink>
      </template>
    </div>
  </section>
</template>

<style scoped>
.customer26-group-order-tag {
  display: inline-flex;
  align-items: center;
  width: max-content;
  max-width: 100%;
  margin-top: 5px;
  padding: 4px 8px;
  border-radius: 6px;
  background: var(--commerce-action-soft);
  color: var(--commerce-action);
  font-size: 12px;
  font-weight: 750;
  overflow-wrap: anywhere;
}
</style>
