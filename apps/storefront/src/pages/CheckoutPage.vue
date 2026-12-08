<script setup lang="ts">
import EmptyState from "../components/common/EmptyState.vue";
import CommercePageHeading from "../components/common/CommercePageHeading.vue";
import { computed, ref, watch, reactive, nextTick, onUnmounted } from "vue";
import { RouterLink, useRouter } from "vue-router";
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  Check,
  Clock3,
  MapPin,
  ShoppingBag,
  Ticket,
  LockKeyhole,
  AlertCircle,
  CheckCircle2,
  CircleAlert,
} from "@lucide/vue";
import CheckoutVoucher from "../components/common/CheckoutVoucher.vue";
import * as customer from "../services/customer";
import {
  actions,
  checkoutDefaults,
  reloadRemoteCart,
} from "../runtime/storefront";
import { auth } from "../stores/auth";
import { rememberServerOrder } from "../stores/orders";
import { dealsState } from "../stores/deals";
import { normalizeVoucher } from "../utils/savedVouchers";
import { commerce, checkoutState } from "../stores/commerce";
import {
  checkoutDraft,
  saveDeliveryDraft,
  clearCheckoutDraft,
} from "../stores/checkoutDraft";
import ProductArtworkImage from "../components/common/ProductArtworkImage.vue";
import { formatMoney } from "../utils/formatMoney";
import { createId } from "../utils/createId";
import { needsCartQuantityReview } from "../utils/cartTotals";
import { useCartTotals } from "../composables/useCartTotals";
import {
  checkoutFingerprint,
  canRetryCheckout,
} from "../utils/checkoutAttempt";
import {
  validateDelivery,
  deliveryMatchesAddress,
  firstInvalidDeliveryField,
  type DeliveryErrors,
  type DeliveryFields,
} from "../utils/checkoutValidation";
import CheckoutSummary from "../components/common/CheckoutSummary.vue";
import PurchaseSteps from "../components/common/PurchaseSteps.vue";

const router = useRouter();
const totals = useCartTotals();
const selected = computed(() => totals.value.selectedItems);
const reviewRequired = computed(() =>
  selected.value.some((i) =>
    needsCartQuantityReview(
      commerce.cart.find((x) => x.id === i.id)?.qty ?? 0,
      i.stock,
    ),
  ),
);
const selectedCount = computed(() =>
  selected.value.reduce((sum, i) => sum + i.qty, 0),
);
const form = reactive({
  ...checkoutDefaults(),
  ...checkoutDraft.delivery,
  city: "",
  ward: "",
  save: false,
});
const deliveryProgress = computed(
  () => 3 - Object.keys(validateDelivery(form)).length,
);
watch(
  () => [form.name, form.phone, form.street],
  () => {
    if (!customer.remote || customer.connected.value) saveDeliveryDraft(form);
  },
  { flush: "sync" },
);
const fieldErrors = ref<DeliveryErrors>({});
const voucher = ref(checkoutDraft.voucher ?? checkoutState.coupon?.code ?? "");
const appliedCode = ref(checkoutState.coupon?.code || "");
const couponBelowMinimum = computed(
  () =>
    !customer.remote &&
    appliedCode.value === "FREESHIP" &&
    totals.value.subtotal < 199000,
);
const voucherDirty = computed(
  () => normalizeVoucher(voucher.value) !== appliedCode.value,
);
const savedCodes = computed(() =>
  dealsState.saved.filter((code) => code !== appliedCode.value),
);
const serverQuote = ref<customer.Quote | null>(null);
const quoteBusy = ref(false),
  quoteFailure = ref(""),
  failure = ref(""),
  addressFailure = ref(""),
  submitting = ref(false);
let quoteSequence = 0;
let activeQuoteKey = "";
const savedAddresses = ref<
  { id: string; recipient: string; phone: string; address: string }[]
>(
  customer.remote
    ? []
    : auth.addresses.map((a) => ({
        id: a.id,
        recipient: a.recipient || auth.profile.name,
        phone: a.phone || auth.profile.phone,
        address: a.detail,
      })),
);
const addressId = ref("");
const touched = new Set<keyof DeliveryFields>();
const signature = computed(() =>
  JSON.stringify(
    selected.value.map((i) => [
      i.id,
      i.qty,
      i.product.price,
      commerce.cart.find((x) => x.id === i.id)?.qty,
      i.stock,
    ]),
  ),
);
const fingerprint = computed(() =>
  checkoutFingerprint(form, appliedCode.value, signature.value),
);
const retryAllowed = computed(() =>
  canRetryCheckout(checkoutDraft.attempt, fingerprint.value),
);
const totalAmount = computed(() =>
  customer.remote
    ? (serverQuote.value?.total ?? totals.value.subtotal)
    : totals.value.grandTotal,
);
const totalLabel = computed(() =>
  customer.remote && !serverQuote.value ? "Tạm tính" : "Tổng thanh toán",
);
const canOrder = computed(
  () =>
    retryAllowed.value &&
    !voucherDirty.value &&
    !couponBelowMinimum.value &&
    !quoteFailure.value &&
    selected.value.length > 0 &&
    !reviewRequired.value &&
    !submitting.value &&
    !customer.busy.value &&
    (!customer.remote || (!!serverQuote.value && !quoteBusy.value)),
);
const priceReady = computed(
  () =>
    !voucherDirty.value &&
    !couponBelowMinimum.value &&
    !quoteFailure.value &&
    !reviewRequired.value &&
    (!customer.remote || !!serverQuote.value),
);
function chooseAddress() {
  const a = savedAddresses.value.find((x) => x.id === addressId.value);
  if (a) {
    Object.assign(form, {
      name: a.recipient,
      phone: a.phone,
      street: a.address,
    });
    fieldErrors.value = {};
    touched.clear();
  }
}
watch(
  savedAddresses,
  (rows) => {
    // A restored in-memory draft may already match a saved address. Never overwrite it.
    if (!addressId.value)
      addressId.value =
        rows.find((a) => deliveryMatchesAddress(form, a))?.id ?? "";
  },
  { immediate: true },
);
watch(
  () => [form.name, form.phone, form.street],
  () => {
    const a = savedAddresses.value.find((x) => x.id === addressId.value);
    if (a && !deliveryMatchesAddress(form, a)) addressId.value = "";
  },
);
if (customer.remote)
  void customer
    .request<typeof savedAddresses.value>("/commerce/addresses")
    .then((rows) => (savedAddresses.value = rows))
    .catch(
      () =>
        (addressFailure.value =
          "Chưa tải được địa chỉ đã lưu. Bạn vẫn có thể nhập địa chỉ mới."),
    );
function invalidateQuote() {
  quoteSequence++;
  activeQuoteKey = "";
  serverQuote.value = null;
  quoteBusy.value = false;
  quoteFailure.value = "";
}
async function preview(code = appliedCode.value) {
  if (
    !customer.remote ||
    !selected.value.length ||
    reviewRequired.value ||
    submitting.value
  )
    return;
  const key = JSON.stringify([signature.value, code]);
  if (quoteBusy.value && activeQuoteKey === key) return;
  activeQuoteKey = key;
  const seq = ++quoteSequence;
  const ids = selected.value.map((i) => i.id);
  serverQuote.value = null;
  quoteFailure.value = "";
  quoteBusy.value = true;
  try {
    const result = await customer.request<customer.Quote>(
      "/commerce/quote",
      "POST",
      { productIds: ids, code: code || undefined },
    );
    if (seq === quoteSequence) {
      serverQuote.value = result;
      appliedCode.value = code;
    }
  } catch (e) {
    if (seq === quoteSequence)
      quoteFailure.value = code
        ? "Chưa áp dụng được mã ưu đãi. Kiểm tra mã hoặc xóa mã và thử lại."
        : "Chưa tính được tổng tiền. Vui lòng thử lại.";
  } finally {
    if (seq === quoteSequence) {
      quoteBusy.value = false;
      activeQuoteKey = "";
    }
  }
}
watch(
  signature,
  () => {
    invalidateQuote();
    if (customer.remote && selected.value.length && !voucherDirty.value)
      void preview();
  },
  { immediate: true },
);
watch(
  () => normalizeVoucher(voucher.value),
  (code) => {
    checkoutDraft.voucher = code;
    if (customer.remote) {
      invalidateQuote();
      if (!voucherDirty.value) void preview(code);
    } else quoteFailure.value = "";
  },
);
onUnmounted(() => {
  quoteSequence++;
});
async function applyVoucher() {
  if (submitting.value || quoteBusy.value || reviewRequired.value) return;
  const code = normalizeVoucher(voucher.value);
  voucher.value = code;
  await nextTick();
  if (customer.remote) {
    void preview(code);
    return;
  }
  actions.applyCouponCode(code);
  appliedCode.value = checkoutState.coupon?.code || "";
  quoteFailure.value =
    code !== appliedCode.value
      ? "Mã ưu đãi không hợp lệ hoặc chưa đủ điều kiện."
      : "";
}
async function useSaved(code: string) {
  voucher.value = code;
  await nextTick();
  void applyVoucher();
}
async function removeVoucher() {
  voucher.value = "";
  appliedCode.value = "";
  if (customer.remote) {
    await nextTick();
    if (!quoteBusy.value) void preview("");
  } else {
    actions.applyCouponCode("");
    quoteFailure.value = "";
  }
}
function validateField(field: keyof DeliveryFields) {
  touched.add(field);
  const error = validateDelivery(form)[field];
  if (error) fieldErrors.value[field] = error;
  else delete fieldErrors.value[field];
}
function updateField(field: keyof DeliveryFields) {
  if (touched.has(field)) validateField(field);
}
function focusNext(event: KeyboardEvent, field: keyof DeliveryFields) {
  if (event.isComposing) return;
  event.preventDefault();
  document.getElementById("chk-" + field)?.focus();
}
function applyVoucherFromKeyboard(event: KeyboardEvent) {
  if (event.isComposing) return;
  event.preventDefault();
  void applyVoucher();
}
async function focusDeliveryField(field = firstInvalidDeliveryField(form)) {
  if (!field) return;
  validateField(field);
  await nextTick();
  document.getElementById("chk-" + field)?.focus();
}
async function submit() {
  if (!canOrder.value) return;
  fieldErrors.value = validateDelivery(form);
  failure.value = "";
  const first = firstInvalidDeliveryField(form);
  if (first) {
    for (const field of Object.keys(
      fieldErrors.value,
    ) as (keyof DeliveryFields)[])
      touched.add(field);
    await focusDeliveryField(first);
    return;
  }
  if (!customer.remote) {
    actions.submitCheckoutOrder(form, "cod");
    return;
  }
  submitting.value = true;
  customer.busy.value = true;
  const previousAttempt = checkoutDraft.attempt;
  const attempt = previousAttempt ?? {
    key: createId(),
    fingerprint: fingerprint.value,
  };
  checkoutDraft.attempt = attempt;
  try {
    const order = await customer.request<customer.ServerOrder>(
      "/commerce/checkout",
      "POST",
      {
        key: attempt.key,
        recipient: form.name.trim(),
        phone: form.phone.trim(),
        address: form.street.trim(),
        payment: "cod",
        productIds: selected.value.map((i) => i.id),
        code: appliedCode.value || undefined,
        expectedTotal: serverQuote.value?.total,
      },
    );
    rememberServerOrder(order);
    serverQuote.value = null;
    checkoutState.coupon = null;
    clearCheckoutDraft();
    actions.showToast("Đã tạo đơn " + order.id);
    // The order is already committed; a cart refresh failure must not offer a duplicate order.
    try {
      await reloadRemoteCart();
    } catch {
      actions.showToast("Đơn hàng đã được tạo. Vui lòng tải lại giỏ hàng.");
    }
    void router.push({
      name: "orders",
      query: { order: order.id, created: "1" },
    });
  } catch (e) {
    // A validation/stock rejection rolls back the server transaction. Network or
    // unexpected errors may have committed it, so retain the original attempt.
    const rejected = e instanceof Error && /^API (400|409)$/.test(e.message);
    if (rejected && !previousAttempt) {
      checkoutDraft.attempt = null;
      invalidateQuote();
      await reloadRemoteCart().catch(() => {});
      failure.value =
        "Đơn hàng chưa được tạo. Kiểm tra lại số lượng, giá và mã ưu đãi trước khi thử lại.";
    } else
      failure.value =
        "Chưa xác nhận được đơn hàng. Hãy kiểm tra đơn hàng của bạn hoặc thử lại với đúng thông tin ban đầu.";
  } finally {
    submitting.value = false;
    customer.busy.value = false;
  }
}
</script>
<template>
  <main
    id="checkout-view"
    class="commerce-view active purchase-page checkout25"
    :class="{ 'has-purchase-rail': selected.length }"
  >
    <div class="container">
      <section class="page-header-surface">
      <PurchaseSteps current="checkout" />
      <CommercePageHeading
        kicker="DOP MART · ĐẶT HÀNG"
        title="Thanh toán"
        description="Chốt món yêu thích, nhận hàng tại văn phòng."
      >
        <template #action
          ><RouterLink to="/cart" class="purchase-text-link"
            ><ArrowLeft :size="17" aria-hidden="true" /> Quay lại giỏ
            hàng</RouterLink
          ></template
        >
      </CommercePageHeading>
      </section>
      <EmptyState
        v-if="!selected.length"
        class="purchase-panel purchase-empty"
        icon="checkout"
        heading-level="h2"
        title="Chưa có sản phẩm để thanh toán"
        message="Quay lại giỏ hàng để chọn những món bạn muốn đặt."
      >
        <template #actions
          ><RouterLink to="/cart" class="purchase-btn purchase-btn-primary"
            >Về giỏ hàng
            <ArrowRight :size="17" aria-hidden="true" /></RouterLink
        ></template>
      </EmptyState>
      <div v-else class="purchase-layout">
        <form
          id="checkout-order-form"
          class="purchase-column"
          novalidate
          :aria-busy="submitting"
          @submit.prevent="submit"
        >
          <section class="purchase-panel">
            <div class="purchase-panel-heading checkout25-heading">
              <MapPin :size="23" aria-hidden="true" />
              <div>
                <h2>Thông tin giao hàng</h2>
                <p>Địa chỉ nhận hàng của bạn.</p>
              </div>
              <span
                class="checkout215-progress"
                :data-complete="deliveryProgress === 3"
                ><Check
                  v-if="deliveryProgress === 3"
                  :size="15"
                  aria-hidden="true"
                /><template v-if="deliveryProgress === 3">Đầy đủ</template
                ><template v-else>{{ deliveryProgress }}/3 mục</template></span
              >
            </div>
            <div v-if="savedAddresses.length" class="checkout25-field">
              <label for="checkout-saved">Địa chỉ đã lưu</label>
              <select
                class="checkout-select"
                id="checkout-saved"
                v-model="addressId"
                :disabled="submitting"
                @change="chooseAddress"
              >
                <option value="">Nhập địa chỉ mới</option>
                <option v-for="a in savedAddresses" :key="a.id" :value="a.id">
                  {{ a.address }}
                </option>
              </select>
            </div>
            <p v-if="addressFailure" class="purchase-note">
              {{ addressFailure }}
            </p>
            <div class="checkout25-fields">
              <div class="checkout25-field">
                <label for="chk-name">Họ và tên <span>*</span></label>
                <input
                  id="chk-name"
                  class="checkout-input"
                  type="text"
                  autocomplete="name"
                  placeholder="Tên người nhận"
                  maxlength="200"
                  required
                  v-model="form.name"
                  :aria-invalid="!!fieldErrors.name"
                  :aria-describedby="
                    fieldErrors.name ? 'chk-name-error' : undefined
                  "
                  :disabled="submitting"
                  enterkeyhint="next"
                  @input="updateField('name')"
                  @blur="validateField('name')"
                  @keydown.enter="focusNext($event, 'phone')"
                />
                <small
                  v-if="fieldErrors.name"
                  id="chk-name-error"
                  class="checkout25-error"
                  >{{ fieldErrors.name }}</small
                >
              </div>
              <div class="checkout25-field">
                <label for="chk-phone">Số điện thoại <span>*</span></label>
                <input
                  id="chk-phone"
                  class="checkout-input"
                  type="tel"
                  inputmode="tel"
                  autocomplete="tel"
                  placeholder="Số điện thoại liên hệ"
                  maxlength="30"
                  required
                  v-model="form.phone"
                  :aria-invalid="!!fieldErrors.phone"
                  :aria-describedby="
                    fieldErrors.phone ? 'chk-phone-error' : undefined
                  "
                  :disabled="submitting"
                  enterkeyhint="next"
                  @input="updateField('phone')"
                  @blur="validateField('phone')"
                  @keydown.enter="focusNext($event, 'street')"
                />
                <small
                  v-if="fieldErrors.phone"
                  id="chk-phone-error"
                  class="checkout25-error"
                  >{{ fieldErrors.phone }}</small
                >
              </div>
              <div class="checkout25-field full">
                <label for="chk-street">Địa chỉ nhận hàng <span>*</span></label>
                <textarea
                  id="chk-street"
                  rows="3"
                  class="checkout-input"
                  autocomplete="street-address"
                  maxlength="500"
                  required
                  v-model="form.street"
                  placeholder="Số nhà, đường, phường, tỉnh/thành, tòa nhà hoặc phòng ban..."
                  :aria-invalid="!!fieldErrors.street"
                  :aria-describedby="
                    fieldErrors.street ? 'chk-street-error' : undefined
                  "
                  :disabled="submitting"
                  @input="updateField('street')"
                  @blur="validateField('street')"
                />
                <small
                  v-if="fieldErrors.street"
                  id="chk-street-error"
                  class="checkout25-error"
                  >{{ fieldErrors.street }}</small
                >
              </div>
            </div>
            <p class="purchase-note">
              <Clock3 :size="18" aria-hidden="true" /> Giờ phục vụ: 8:30 –
              17:30.
            </p>
          </section>
          <section class="purchase-panel">
            <div class="purchase-panel-heading checkout25-heading">
              <Banknote :size="23" aria-hidden="true" />
              <div>
                <h2>Phương thức thanh toán</h2>
                <p>Chọn hình thức được hỗ trợ tại DOP Mart.</p>
              </div>
            </div>
            <label class="checkout25-payment"
              ><input
                type="radio"
                name="payment-method"
                value="cod"
                checked /><Banknote :size="27" aria-hidden="true" /><span
                ><strong>Thanh toán khi nhận hàng (COD)</strong
                ><small>Thanh toán cho đơn hàng khi nhận sản phẩm.</small></span
              ><Check
                :size="20"
                class="checkout25-payment-check"
                aria-hidden="true"
            /></label>
          </section>
          <section class="purchase-panel">
            <div class="purchase-panel-heading checkout25-heading">
              <Ticket :size="23" aria-hidden="true" />
              <div>
                <h2>Mã ưu đãi</h2>
                <p>Nếu có mã giảm giá, nhập mã để kiểm tra đơn hàng.</p>
              </div>
            </div>
            <CheckoutVoucher v-if="customer.remote" :subtotal="serverQuote?.subtotal ?? totals.subtotal" :applied-code="serverQuote ? appliedCode : ''" :disabled="submitting || quoteBusy || reviewRequired" @choose="useSaved"/>
            <div v-if="!customer.remote && savedCodes.length" class="checkout210-saved">
              <p>Mã bạn đã lưu</p>
              <div>
                <button
                  v-for="code in savedCodes"
                  :key="code"
                  type="button"
                  class="checkout210-code"
                  :disabled="submitting || quoteBusy"
                  @click="useSaved(code)"
                >
                  <Ticket :size="15" aria-hidden="true" />{{ code }}
                  <span>Áp dụng</span>
                </button>
              </div>
            </div>
            <div class="checkout25-voucher">
              <input
                id="checkout-voucher"
                aria-label="Mã ưu đãi"
                class="checkout-input"
                v-model="voucher"
                placeholder="Nhập mã ưu đãi"
                maxlength="50"
                enterkeyhint="done"
                :disabled="submitting || quoteBusy"
                @keydown.enter="applyVoucherFromKeyboard"
              /><button
                type="button"
                class="purchase-btn purchase-btn-outline"
                :disabled="quoteBusy || submitting || reviewRequired"
                @click="applyVoucher"
              >
                {{ quoteBusy ? "Đang kiểm tra…" : "Áp dụng" }}
              </button>
            </div>
            <div
              v-if="voucher || checkoutState.coupon"
              class="checkout25-voucher-status"
            >
              <span
                v-if="
                  !voucherDirty &&
                  !couponBelowMinimum &&
                  appliedCode &&
                  (customer.remote ? serverQuote : checkoutState.coupon)
                "
                >Đã áp dụng {{ appliedCode }}</span
              ><span
                v-else-if="voucherDirty && !quoteFailure"
                class="checkout210-pending"
                >Áp dụng hoặc xóa mã để tiếp tục.</span
              ><button
                class="purchase-text-link"
                type="button"
                :disabled="submitting"
                @click="removeVoucher"
              >
                Xóa mã
              </button>
            </div>
            <p v-if="couponBelowMinimum" class="checkout25-error" role="alert">
              Đơn hàng chưa đủ 199.000đ để dùng FREESHIP. Hãy xóa mã hoặc điều
              chỉnh giỏ hàng.
            </p>
            <p v-if="quoteFailure" class="checkout25-error" role="alert">
              {{ quoteFailure }}
            </p>
          </section>
        </form>
        <aside
          class="purchase-panel purchase-summary"
          aria-label="Đơn hàng của bạn"
        >
          <div class="purchase-panel-heading checkout25-heading">
            <ShoppingBag :size="23" aria-hidden="true" />
            <div>
              <h2>Đơn hàng của bạn</h2>
              <p>{{ selectedCount }} sản phẩm</p>
            </div>
          </div>
          <div class="checkout25-order-list">
            <div
              v-for="item in selected"
              :key="item.id"
              class="checkout25-order-item"
            >
              <div class="checkout25-order-image">
                <ProductArtworkImage :product="item.product" /><span>{{
                  item.qty
                }}</span>
              </div>
              <div class="checkout25-order-copy">
                <strong>{{ item.product.name }}</strong><small
                  >× {{ item.qty }}</small
                >
              </div>
              <strong class="checkout25-order-price">{{
                formatMoney(item.lineTotal)
              }}</strong>
            </div>
          </div>
          <CheckoutSummary
            v-if="!customer.remote"
            :subtotal="totals.subtotal"
            :shipping-fee="totals.shippingFee"
            :shipping-discount="totals.shippingDiscount"
            :coupon-discount="totals.couponDiscount"
            :coupon-code="checkoutState.coupon?.code"
            :grand-total="totals.grandTotal"
            total-label="Tổng thanh toán"
          />
          <p
            v-if="
              customer.remote &&
              serverQuote &&
              serverQuote.subtotal !== totals.subtotal
            "
            class="purchase-note"
            role="status"
          >
            Giá sản phẩm vừa được cập nhật. Tổng thanh toán bên dưới được tính
            theo hệ thống.
          </p>
          <CheckoutSummary
            v-if="customer.remote && serverQuote"
            :subtotal="serverQuote.subtotal"
            :shipping-fee="serverQuote.shippingFee"
            :shipping-discount="serverQuote.shippingDiscount"
            :coupon-discount="serverQuote.merchandiseDiscount"
            :coupon-code="serverQuote.merchandiseDiscount > 0 ? (appliedCode || 'ưu đãi') : undefined"
            :grand-total="serverQuote.total"
            total-label="Tổng thanh toán"
          />
          <template v-else-if="customer.remote">
            <div class="purchase-estimate">
              <span>Tạm tính</span
              ><strong>{{ formatMoney(totals.subtotal) }}</strong>
            </div>
            <p class="purchase-note" aria-live="polite">
              {{
                quoteBusy
                  ? "Đang xác nhận phí giao hàng và tổng tiền…"
                  : "Xác nhận tổng tiền để tiếp tục đặt hàng."
              }}
            </p>
            <button
              type="button"
              class="purchase-btn purchase-btn-outline checkout25-quote-retry"
              :disabled="
                quoteBusy || submitting || reviewRequired || voucherDirty
              "
              @click="preview()"
            >
              {{ quoteBusy ? "Đang kiểm tra…" : "Kiểm tra tổng tiền" }}
            </button>
          </template>
          <p
            v-if="voucherDirty"
            class="purchase-note checkout210-pending"
            aria-live="polite"
          >
            Áp dụng hoặc xóa mã ưu đãi trước khi đặt hàng.
          </p>
          <p v-if="reviewRequired" class="checkout25-error" role="alert">
            Số lượng vượt tồn kho.
            <RouterLink to="/cart" class="purchase-text-link"
              >Cập nhật giỏ hàng</RouterLink
            >
          </p>
          <p
            v-if="failure"
            class="checkout25-error checkout25-submit-error"
            role="alert"
          >
            <AlertCircle :size="17" aria-hidden="true" />{{ failure }}
          </p>
          <RouterLink v-if="failure" to="/orders" class="purchase-text-link"
            >Kiểm tra đơn hàng của tôi <ArrowRight :size="16"
          /></RouterLink>
          <div
            class="commerce226-ready"
            aria-label="Kiểm tra trước khi đặt hàng"
          >
            <div :data-ready="deliveryProgress === 3">
              <component
                :is="deliveryProgress === 3 ? CheckCircle2 : CircleAlert"
                :size="18"
                aria-hidden="true"
              /><span>Thông tin giao hàng</span
              ><strong v-if="deliveryProgress === 3">Đầy đủ</strong
              ><button
                v-else
                class="commerce234-ready-action purchase-text-link"
                type="button"
                :disabled="submitting"
                @click="focusDeliveryField()"
              >
                Bổ sung · {{ deliveryProgress }}/3
              </button>
            </div>
            <div :data-ready="priceReady">
              <component
                :is="priceReady ? CheckCircle2 : CircleAlert"
                :size="18"
                aria-hidden="true"
              /><span>Giá và ưu đãi</span
              ><strong>{{
                priceReady
                  ? "Đã kiểm tra"
                  : quoteBusy
                    ? "Đang kiểm tra"
                    : "Cần kiểm tra"
              }}</strong>
            </div>
            <div data-ready="true">
              <CheckCircle2 :size="18" aria-hidden="true" /><span
                >Thanh toán</span
              ><strong>Khi nhận hàng</strong>
            </div>
          </div>
          <p
            v-if="checkoutDraft.attempt && !retryAllowed"
            class="checkout25-error"
            role="alert"
          >
            Thông tin đã thay đổi sau lần đặt hàng chưa xác nhận. Kiểm tra đơn
            cũ trước khi đặt mới hoặc khôi phục thông tin ban đầu.
          </p>
          <RouterLink
            v-if="checkoutDraft.attempt && !retryAllowed && !failure"
            to="/orders"
            class="purchase-text-link"
            >Kiểm tra đơn hàng <ArrowRight :size="16"
          /></RouterLink>
          <div class="purchase-action-bar purchase-mobile-rail">
            <div class="purchase-rail-amount">
              <small>{{ totalLabel }}</small><strong>{{
                formatMoney(totalAmount)
              }}</strong>
            </div>
            <button
              class="purchase-btn purchase-btn-primary"
              type="submit"
              form="checkout-order-form"
              :disabled="!canOrder"
              :aria-busy="submitting"
            >
              {{ submitting ? "Đang đặt hàng…" : "Xác nhận đặt hàng" }}
              <ArrowRight v-if="!submitting" :size="18" aria-hidden="true" />
            </button>
          </div>
          <p class="purchase-summary-foot">
            <LockKeyhole :size="16" aria-hidden="true" /> Chỉ xác nhận khi thông
            tin đã chính xác.
          </p>
        </aside>
      </div>
    </div>
  </main>
</template>

<style scoped>
.checkout25 .purchase-column,.checkout25 .purchase-summary,.checkout25-field,.checkout25-order-copy{min-width:0}
.checkout25-order-copy,.checkout25-error{overflow-wrap:anywhere}
.checkout25-heading{gap:var(--space-2);flex-wrap:wrap}
.checkout25-heading > div{flex:1;min-width:0}
.checkout25-heading > svg{flex:none}
.checkout25-voucher{flex-wrap:wrap}
.checkout25-voucher .checkout-input{min-width:0;flex:1 1 160px}
@media(max-width:480px){.checkout25-voucher .purchase-btn{flex:1 1 100%}.checkout25 .checkout-input,.checkout25 .checkout-select{min-height:44px}}
</style>
