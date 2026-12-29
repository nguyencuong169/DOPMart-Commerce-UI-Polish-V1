<script setup lang="ts">
import BreadcrumbTrail from "../components/common/BreadcrumbTrail.vue";
import { useFieldValidation } from "../composables/useFieldValidation";
import { authFields, authFieldError, type AuthField } from "../utils/authValidation";
import * as customer from "../services/customer";
import {
  claimGuestCart,
  reloadRemoteWishlist,
  actions,
} from "../runtime/storefront";
import {
  computed,
  nextTick,
  onMounted,
  onBeforeUnmount,
  reactive,
  ref,
  watch,
} from "vue";
import { isSafeJourneyRedirect } from "../utils/shoppingJourney";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { auth } from "../stores/auth";
import { readGuestAttempt, readGuestHandoff, saveGuestHandoff, readSharedGuestCheckout } from "../utils/guestCheckout";
import { readGuestCart, readGuestTransfer } from "../utils/guestCart";
import {
  Eye,
  EyeOff,
  ShoppingBasket,
  UsersRound,
  Store,
  Sparkles,
  ArrowRight,
  HeartHandshake,
} from "@lucide/vue";
import storeWindowArt from "../assets/images/v1-dopmart-window.webp";
const route = useRoute();
const v2 = __STOREFRONT_DESIGN__ !== "v1";
const desktopWindowQuery =
  !v2 && typeof window !== "undefined"
    ? window.matchMedia("(min-width: 960px)")
    : undefined;
const showDesktopWindow = ref(desktopWindowQuery?.matches ?? false);
const updateDesktopWindow = (event: MediaQueryListEvent) => {
  showDesktopWindow.value = event.matches;
};
onMounted(() =>
  desktopWindowQuery?.addEventListener("change", updateDesktopWindow),
);
onBeforeUnmount(() =>
  desktopWindowQuery?.removeEventListener("change", updateDesktopWindow),
);
const isReg = ref(route.name === "register" || route.query.mode === "register"),
  visible = ref(false),
  name = ref(""),
  contact = ref(""),
  password = ref(""),
  failure = ref("");
const fieldValues = { name, contact, password };
const fieldIds: Record<AuthField, string> = { name: "auth-name", contact: "auth-contact", password: "auth-pass" };
const validation = useFieldValidation(
  authFields,
  field => authFieldError(field, fieldValues[field].value, isReg.value),
  field => document.getElementById(fieldIds[field]),
);
const fieldErrors = validation.errors;
// The existing customer API trims outer whitespace before checking password length.
const passwordLength = computed(() => password.value.trim().length);
const clearFieldErrors = validation.reset;
function fieldChanged(field: AuthField) {
  // Vue v-model updates in the input event; defer the validation read to that update.
  void nextTick(() => validation.change(field));
}
function advanceField(event: KeyboardEvent, from: AuthField, to: AuthField) {
  if (event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  if (validation.blur(from)) void validation.focus(to);
  else void validation.focus(from);
}
watch(
  () => [route.name, route.query.mode],
  ([routeName, mode]) => {
    const nextReg = routeName === "register" || mode === "register";
    if (isReg.value !== nextReg) {
      isReg.value = nextReg;
      password.value = "";
      visible.value = false;
      failure.value = "";
      clearFieldErrors();
    }
  },
);
const router = useRouter();
const redirectPath = computed(() =>
  isSafeJourneyRedirect(route.query.redirect) ? route.query.redirect : null,
);
const purchaseLogin = computed(() => redirectPath.value === "/checkout");
const prepaidLogin = computed(
  () =>
    (route.query.intent === "prepaid-claim" ||
      route.query.intent === "prepaid-purchase") &&
    !!redirectPath.value &&
    /^\/prepaid(?:[?#]|$)/.test(redirectPath.value),
);
const wishlistLogin = computed(
  () => route.query.intent === "wishlist" && !!redirectPath.value,
);
const voucherLogin = computed(
  () => redirectPath.value === "/deals#deals-vouchers",
);
const v1Description = computed(() => {
  const action = isReg.value ? "Tạo tài khoản" : "Đăng nhập";
  if (purchaseLogin.value)
    return `${action} để tiếp tục thanh toán. Giỏ hàng được giữ lại.`;
  if (prepaidLogin.value)
    return `Sau khi ${isReg.value ? "tạo tài khoản" : "đăng nhập"}, bạn sẽ quay lại trang thẻ trả trước.`;
  if (wishlistLogin.value)
    return `${action} để lưu món yêu thích, sau đó quay lại trang đang xem.`;
  if (voucherLogin.value)
    return `${action} để lưu mã ưu đãi, sau đó quay lại mục Mã ưu đãi.`;
  if (redirectPath.value) return `${action} để tiếp tục trải nghiệm DOP Mart.`;
  return isReg.value ? "Tham gia DOP Mart ngay hôm nay." : "Chào mừng trở lại DOP Mart!";
});
function finishLogin() {
  const redirect = redirectPath.value;
  if (redirect) {
    void router.replace(redirect);
    return;
  }
  actions.switchView("account");
}
const authModes = [
  { key: "signin", title: "Chào mừng trở lại", register: false },
  { key: "signup", title: "Tạo tài khoản", register: true },
] as const;
const v3 = __STOREFRONT_DESIGN__ === "v3";
const visibleAuthModes = computed(() =>
  v3 ? authModes.filter((mode) => mode.register === isReg.value) : authModes,
);
type AuthMode = (typeof authModes)[number]["key"];
const stageForms = reactive({
  signin: { name: "", contact: "", password: "", failure: "", visible: false },
  signup: { name: "", contact: "", password: "", failure: "", visible: false },
});
async function switchStageMode(register: boolean) {
  if (customer.busy.value) return;
  isReg.value = register;
  await nextTick();
  document
    .getElementById(register ? "v2-signup-heading" : "v2-signin-heading")
    ?.focus();
}
async function submit(eventOrMode?: Event | AuthMode) {
  const stage =
    typeof eventOrMode === "string" ? stageForms[eventOrMode] : null;
  const register = stage ? eventOrMode === "signup" : isReg.value;
  const form = stage ?? {
    name: name.value,
    contact: contact.value,
    password: password.value,
  };
  const setFailure = (text: string) => {
    if (stage) stage.failure = text;
    else failure.value = text;
  };
  setFailure("");
  const emailText = form.contact.trim();
  const minPass = register ? 12 : 6;
  if (!stage) {
    if (!(await validation.validateAll(register ? authFields : ['contact', 'password']))) return;
  } else if (
    !emailText ||
    form.password.length < minPass ||
    (register && !form.name.trim())
  ) {
    setFailure(
      register
        ? "Nhập đầy đủ thông tin và mật khẩu tối thiểu 12 ký tự."
        : "Vui lòng nhập thông tin đăng nhập.",
    );
    return;
  }
  if (customer.busy.value) return;
  customer.busy.value = true;
  let registrationConfirmed = false;
  let pendingFieldFocus: AuthField | undefined;
  try {
    // V1 distinguishes a confirmed account creation from the subsequent
    // sign-in. A lost sign-in response must never send the registration again.
    if (!v2 && register) {
      await customer.register(form.contact.trim(), form.password, form.name.trim());
      registrationConfirmed = true;
    }
    await customer.login(
      form.contact.trim(),
      form.password,
      v2 && register ? form.name.trim() : undefined,
    );
    const loginSession = customer.sessionRevision();
    if (!v2) {
      // An accepted login and an unavailable profile are different outcomes.
      // Reuse the session restore path (including owner/revision guards and retry).
      if (!(await customer.restoreSession()) || !customer.connected.value || customer.sessionRevision() !== loginSession) {
        throw Object.assign(Error("Session unavailable"), { status: 401 });
      }
      if (!customer.profileReady.value) {
        actions.showToast("Đã đăng nhập. Chưa tải được hồ sơ; hệ thống sẽ thử lại.", "info");
      }
    } else {
      const profile = await customer.request<{
        name: string;
        email: string;
        phone: string | null;
      }>("/commerce/profile");
      Object.assign(auth.profile, {
        name: profile.name,
        email: profile.email,
        phone: profile.phone || "",
      });
      auth.signedIn = true;
    }
    const guestRecovery = Boolean(readGuestAttempt(sessionStorage)||readGuestHandoff(sessionStorage)||readGuestTransfer(sessionStorage)||(!v2&&readSharedGuestCheckout(localStorage)));
    const results = await Promise.allSettled([
      claimGuestCart(purchaseLogin.value),
      reloadRemoteWishlist(),
    ]);
    if (!v2 && (!customer.connected.value || customer.sessionRevision() !== loginSession)) {
      throw Object.assign(Error("Session unavailable"), { status: 401 });
    }
    if (!v2 && (results[0].status === "rejected" || results[0].value === false) &&
        readGuestCart(localStorage).length && !readGuestAttempt(sessionStorage) &&
        !readGuestHandoff(sessionStorage) && !readGuestTransfer(sessionStorage)) {
      // A failure before the first transfer write still leaves a guest basket to review.
      try {
        saveGuestHandoff(sessionStorage, {
          kind: "review",
          message: "Giỏ khách chưa chuyển được. Hãy kiểm tra rồi chuyển vào giỏ tài khoản.",
          deferred: true,
        });
      } catch {
        // A storage failure must not relabel a successful authentication.
        actions.showToast("Đã đăng nhập nhưng chưa lưu được trạng thái giỏ khách.", "info");
      }
    }
    if (results.some((x) => x.status === "rejected"))
      actions.showToast(
        "Đã đăng nhập; một số dữ liệu mua sắm chưa đồng bộ được. Vui lòng kiểm tra giỏ hàng.",
      );
    if (stage) stage.password = "";
    else password.value = "";
    if (guestRecovery) {
      // Respect a deliberately requested Gift/wishlist/other journey. The
      // guest cart is still held; a later checkout opens the recovery panel.
      actions.showToast("Đơn hoặc giỏ khách trước cần kiểm tra. Giỏ tài khoản chưa nhận các món này.", "info");
      if (!redirectPath.value || purchaseLogin.value) void router.replace({ name: "checkout" });
      else finishLogin();
      return;
    }
    if (
      !prepaidLogin.value &&
      (results[0].status === "rejected" || results[0].value === false)
    ) {
      actions.showToast(
        "Vui lòng kiểm tra giỏ hàng sau khi đồng bộ trước khi đặt hàng.",
      );
      void router.replace({ name: "cart" });
      return;
    }
    finishLogin();
  } catch (error) {
    const status = (error as {status?: number})?.status;
    if (!v2 && registrationConfirmed) {
      const message = status === 429
        ? "Đã tạo tài khoản. Vui lòng đăng nhập lại sau ít phút."
        : "Đã tạo tài khoản. Chưa hoàn tất đăng nhập; vui lòng đăng nhập lại.";
      if (route.name === "register" || (route.name === "login" && route.query.mode === "register")) {
        await replaceAuthMode(false, message);
      } else {
        // Do not pull the customer back to auth if they left while waiting.
        actions.showToast(message, "info");
      }
      return;
    }
    if (!v2 && status === 429) {
      setFailure("Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.");
    } else if (!v2 && register && status === 409) {
      validation.setServerError("contact", "Email đã được đăng ký. Hãy đăng nhập.");
      pendingFieldFocus = "contact";
    } else if (!v2 && (!status || status >= 500)) {
      setFailure(register
        ? "Chưa xác nhận được tài khoản. Kiểm tra kết nối và thử đăng nhập nếu đã tạo."
        : "Chưa xác nhận được đăng nhập. Kiểm tra kết nối và thử lại.");
    } else {
      setFailure(
        register
          ? "Không thể tạo tài khoản. Kiểm tra email hoặc thử đăng nhập nếu đã có tài khoản."
          : "Email hoặc mật khẩu không chính xác. Vui lòng thử lại.",
      );
      // A generic credential failure must not reveal whether an email exists.
      if (!v2 && !register && status === 401) pendingFieldFocus = "password";
    }
  } finally {
    customer.busy.value = false;
    if (pendingFieldFocus) await validation.focus(pendingFieldFocus);
  }
}
async function replaceAuthMode(register: boolean, message = "") {
  isReg.value = register;
  failure.value = message;
  clearFieldErrors();
  password.value = "";
  visible.value = false;
  const nextQuery = { ...route.query };
  delete nextQuery.mode;
  await router.replace({ name: register ? "register" : "login", query: nextQuery });
  await nextTick();
  if (!v2)
    document
      .getElementById("v1-auth-heading")
      ?.focus({ preventScroll: true });
}
function changeMode(register = !isReg.value) {
  if (register === isReg.value || customer.busy.value) return;
  void replaceAuthMode(register);
}
</script>
<template>
  <main
    class="login-view active commerce-login purchase-page"
    :class="{ 'v2-login': v2 }"
    id="login-view"
  >
    <div v-if="v2" class="v2-auth-stage">
      <section class="v2-auth-hero">
        <div class="v2-auth-hero-copy">
          <RouterLink
            to="/"
            class="v2-auth-wordmark"
            aria-label="DOP Mart – Trang chủ"
            >DOP&nbsp;<span>Mart</span></RouterLink
          >
          <h1>Ở nhà có vợ,<br />ở công ty có DOP.</h1>
          <p>Snack, nước, combo mỗi tuần. Giao tận bàn từ 8:30 đến 17:30.</p>
        </div>
        <div aria-hidden="true" class="v2-auth-art"><span></span></div>
      </section>
      <form
        v-for="mode in visibleAuthModes"
        :key="mode.key"
        class="v2-auth-form"
        :data-current="isReg === mode.register"
        :aria-labelledby="`v2-${mode.key}-heading`"
        :aria-busy="customer.busy.value || undefined"
        @submit.prevent="submit(mode.key)"
      >
        <div
          class="v2-auth-choices"
          role="group"
          aria-label="Đăng nhập hoặc đăng ký"
        >
          <button
            type="button"
            :aria-pressed="!mode.register"
            :disabled="customer.busy.value"
            @click="switchStageMode(false)"
          >
            Đăng nhập
          </button>
          <button
            type="button"
            :aria-pressed="mode.register"
            :disabled="customer.busy.value"
            @click="switchStageMode(true)"
          >
            Đăng ký
          </button>
        </div>
        <h2 :id="`v2-${mode.key}-heading`" tabindex="-1">{{ mode.title }}</h2>
        <p>
          {{
            purchaseLogin
              ? "Đăng nhập để tiếp tục thanh toán. Giỏ hàng được giữ lại."
              : prepaidLogin
                ? "Sau khi đăng nhập, bạn sẽ quay lại trang thẻ trả trước."
                : wishlistLogin
                  ? "Sau khi đăng nhập, bạn sẽ quay lại sản phẩm đang xem."
                  : mode.register
                    ? "Dùng email công ty để đồng nghiệp mời bạn vào đơn nhóm."
                    : "Đăng nhập để xem giỏ, đơn và mã đã lưu."
          }}
        </p>
        <div class="v2-auth-fields">
          <label v-if="mode.register"
            >Họ và tên
            <input
              v-model="stageForms[mode.key].name"
              :disabled="customer.busy.value"
              autocomplete="name"
              required
            />
          </label>
          <label
            >Email
            <input
              v-model="stageForms[mode.key].contact"
              type="email"
              :disabled="customer.busy.value"
              autocomplete="username"
              required
            />
          </label>
          <div>
            <label :for="`v2-${mode.key}-password`">Mật khẩu</label>
            <div class="v2-auth-password">
              <input
                :id="`v2-${mode.key}-password`"
                v-model="stageForms[mode.key].password"
                :type="stageForms[mode.key].visible ? 'text' : 'password'"
                :disabled="customer.busy.value"
                :autocomplete="
                  mode.register ? 'new-password' : 'current-password'
                "
                required
                :minlength="mode.register ? 12 : 6"
                maxlength="128"
                :aria-invalid="!!stageForms[mode.key].failure || undefined"
                :aria-describedby="
                  stageForms[mode.key].failure
                    ? `v2-${mode.key}-error`
                    : mode.register
                      ? 'v2-password-minimum'
                      : undefined
                "
              />
              <button
                type="button"
                :aria-label="
                  stageForms[mode.key].visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'
                "
                :aria-pressed="stageForms[mode.key].visible"
                @click="
                  stageForms[mode.key].visible = !stageForms[mode.key].visible
                "
              >
                <EyeOff v-if="stageForms[mode.key].visible" :size="18" /><Eye
                  v-else
                  :size="18"
                />
              </button>
            </div>
            <small v-if="mode.register" id="v2-password-minimum"
              >Tối thiểu 12 ký tự.<template
                v-if="
                  stageForms.signup.password.length &&
                  stageForms.signup.password.length < 12
                "
              >
                Còn thiếu {{ 12 - stageForms.signup.password.length }} ký
                tự.</template
              ></small
            >
            <p
              v-if="stageForms[mode.key].failure"
              :id="`v2-${mode.key}-error`"
              class="commerce-auth-error"
              role="alert"
            >
              {{ stageForms[mode.key].failure }}
            </p>
          </div>
          <div v-if="mode.register" class="v2-auth-length" aria-hidden="true">
            <span
              v-for="step in 4"
              :key="step"
              :data-ready="stageForms.signup.password.length >= 3 * step"
            ></span>
          </div>
        </div>
        <button
          class="v2-auth-submit"
          :disabled="customer.busy.value"
          type="submit"
        >
          {{
            customer.busy.value
              ? "Đang xử lý…"
              : mode.register
                ? "Tạo tài khoản"
                : "Đăng nhập"
          }}
        </button>
        <div class="v2-auth-cross">
          {{ mode.register ? "Đã có tài khoản?" : "Chưa có tài khoản?" }}
          <button
            type="button"
            :disabled="customer.busy.value"
            @click="switchStageMode(!mode.register)"
          >
            {{ mode.register ? "Đăng nhập" : "Đăng ký" }}
          </button>
        </div>
        <RouterLink v-if="purchaseLogin" to="/cart" class="purchase-text-link"
          >Quay lại giỏ hàng</RouterLink
        >
        <RouterLink
          v-else-if="wishlistLogin && redirectPath"
          :to="redirectPath"
          class="purchase-text-link"
          >Tiếp tục xem sản phẩm</RouterLink
        >
      </form>
    </div>
    <div v-else class="container">
      <BreadcrumbTrail :current="isReg ? 'Đăng ký' : 'Đăng nhập'" />
      <div
        class="login-shell-card purchase-panel"
        :class="{ 'v1-store-facade': !v2 }"
      >
        <div v-if="!v2" class="v1-store-header">
          <div class="v1-store-fascia">
            <div class="v1-fascia-brand">
              <span class="v1-fascia-logo"
                ><b>DOP</b> Mart
                <span class="brand-sparks" aria-hidden="true">✦</span></span
              >
              <span class="v1-fascia-pill">Siêu thị văn phòng</span>
            </div>
            <div class="v1-fascia-slogan" aria-label="Small Money - Big Happy">
              <span class="v1-cutout-word v1-cutout-light">Small Money</span>
              <span class="v1-cutout-sep" aria-hidden="true">✦</span>
              <span class="v1-cutout-word v1-cutout-gold">Big Happy</span>
            </div>
            <span class="v1-fascia-hours"
              ><span class="v1-live-dot" aria-hidden="true"></span>8:30 –
              17:30</span
            >
          </div>
          <div class="v1-store-awning" aria-hidden="true"></div>
        </div>
        <div class="login-grid" :class="{ 'v1-store-body': !v2 }">
          <div v-if="!v2" class="login-intro v1-store-window-bay">
            <div class="v1-store-window-frame">
              <img
                v-if="showDesktopWindow"
                :src="storeWindowArt"
                alt="Hình minh họa quầy DOP Mart với tủ nước lạnh và kệ đồ ăn vặt"
                class="v1-store-window-img"
              />
              <div class="v1-store-window-glare" aria-hidden="true"></div>
            </div>
            <ul class="v1-showcase-grid" aria-label="Tiện ích DOP Mart" role="list">
              <li class="v1-showcase-pill">
                <span class="v1-showcase-icon"
                  ><ShoppingBasket :size="22" aria-hidden="true"
                /></span>
                <div>
                  <strong>Món ngon giờ nghỉ</strong>
                  <small>Snack, mì, nước lạnh & combo</small>
                </div>
              </li>
              <li class="v1-showcase-pill">
                <span class="v1-showcase-icon"
                  ><UsersRound :size="22" aria-hidden="true"
                /></span>
                <div>
                  <strong>Đặt nhóm, giao tận bàn</strong>
                  <small>Gom đơn · Miễn phí nội bộ</small>
                </div>
              </li>
              <li class="v1-showcase-pill">
                <span class="v1-showcase-icon"
                  ><Store :size="22" aria-hidden="true"
                /></span>
                <div>
                  <strong>Gian hàng &amp; rao vặt</strong>
                  <small>Kết nối cùng đồng nghiệp</small>
                </div>
              </li>
              <li class="v1-showcase-pill">
                <span class="v1-showcase-icon"
                  ><Sparkles :size="22" aria-hidden="true"
                /></span>
                <div>
                  <strong>Đơn hàng &amp; ưu đãi</strong>
                  <small>Theo dõi đơn và thông báo</small>
                </div>
              </li>
            </ul>
          </div>
          <div v-else class="login-intro">
            <p class="section-kicker">DOP Mart · Dành cho văn phòng</p>
            <p class="login-brand-statement">
              Ở nhà có vợ,<br /><span>ở công ty có DOP.</span>
            </p>
            <p class="login-brand-promise">Giờ nghỉ vui hơn, mỗi ngày.</p>
            <p>
              Đăng nhập để lưu món yêu thích, quản lý giỏ hàng và theo dõi đơn
              hàng.
            </p>
            <div class="login-benefits">
              <span
                ><ShoppingBasket :size="18" aria-hidden="true" /> Mua sắm thuận
                tiện</span
              ><span
                ><HeartHandshake :size="18" aria-hidden="true" /> Dành cho đồng
                nghiệp</span
              >
            </div>
          </div>
          <div class="v1-store-door-bay">
            <form
              class="login-card"
              :class="{ 'v1-login-card': !v2, 'is-register': isReg }"
              :aria-busy="customer.busy.value || undefined"
              novalidate
              @submit.prevent="submit"
            >
              <div v-if="!v2" class="v1-login-stripe" aria-hidden="true"></div>
              <div class="login-mobile-brand" aria-hidden="true">
                <div v-if="v2" class="brand-logo login-brand-mark">
                  <span class="brand-dop">DOP</span>&nbsp;<span
                    class="brand-mart"
                    >Mart</span
                  ><span class="brand-sparks">✦</span>
                </div>
                <div
                  v-if="!v2"
                  class="v1-mobile-slogan-cutout"
                  aria-label="Small Money - Big Happy"
                >
                  <span class="v1-cutout-word v1-cutout-light"
                    >Small Money</span
                  >
                  <span class="v1-cutout-sep" aria-hidden="true">✦</span>
                  <span class="v1-cutout-word v1-cutout-gold">Big Happy</span>
                </div>
                <p v-else class="login-brand-tagline">
                  Small Money. Big Happy.
                </p>
              </div>
              <div class="v1-login-main" :class="{ 'has-redirect': redirectPath }">
                <h1
                  id="v1-auth-heading"
                  tabindex="-1"
                  class="commerce-page-title"
                >
                  {{ isReg ? "Tạo tài khoản" : "Đăng nhập" }}
                </h1>
                <p class="login-description">{{ v1Description }}</p>
                <div class="v1-login-fields">
                  <div v-if="isReg" class="v1-field-group">
                    <label class="commerce-auth-field" for="auth-name"
                      >Họ và tên</label
                    >
                    <div
                      class="v1-input-wrap"
                      :class="{ 'is-error': !!fieldErrors.name }"
                    >
                      <input
                        id="auth-name"
                        v-model="name"
                        class="login-input"
                        placeholder="Nguyễn Văn A"
                        :disabled="customer.busy.value"
                        :aria-invalid="!!fieldErrors.name || undefined"
                        :aria-describedby="
                          fieldErrors.name ? 'auth-name-error' : undefined
                        "
                        autocomplete="name"
                        maxlength="200"
                        required
                        enterkeyhint="next"
                        @blur="validation.blur('name')"
                        @input="fieldChanged('name')"
                        @keydown.enter="advanceField($event, 'name', 'contact')"
                      />
                    </div>
                    <p
                      v-if="fieldErrors.name"
                      id="auth-name-error"
                      class="v1-field-error"
                      role="alert"
                    >
                      {{ fieldErrors.name }}
                    </p>
                  </div>
                  <div class="v1-field-group">
                    <label class="commerce-auth-field" for="auth-contact"
                      >Email</label
                    >
                    <div
                      class="v1-input-wrap"
                      :class="{ 'is-error': !!fieldErrors.contact }"
                    >
                      <input
                        id="auth-contact"
                        v-model="contact"
                        class="login-input"
                        placeholder="ten@congty.vn"
                        :disabled="customer.busy.value"
                        :aria-invalid="!!fieldErrors.contact || undefined"
                        :aria-describedby="
                          fieldErrors.contact ? 'auth-contact-error' : undefined
                        "
                        type="email"
                        :autocomplete="isReg ? 'email' : 'username'"
                        maxlength="254"
                        required
                        inputmode="email"
                        autocapitalize="none"
                        spellcheck="false"
                        enterkeyhint="next"
                        @blur="validation.blur('contact')"
                        @input="fieldChanged('contact')"
                        @keydown.enter="advanceField($event, 'contact', 'password')"
                      />
                    </div>
                    <p
                      v-if="fieldErrors.contact"
                      id="auth-contact-error"
                      class="v1-field-error"
                      role="alert"
                    >
                      {{ fieldErrors.contact }}
                    </p>
                  </div>
                  <div class="v1-field-group">
                    <label class="commerce-auth-field" for="auth-pass"
                      >Mật khẩu</label
                    >
                    <div
                      class="login-input-wrap v1-input-wrap v1-input-wrap-pass"
                      :class="{ 'is-error': !!fieldErrors.password }"
                    >
                      <input
                        id="auth-pass"
                        v-model="password"
                        class="login-input"
                        :placeholder="
                          isReg ? 'Tối thiểu 12 ký tự' : 'Nhập mật khẩu của bạn'
                        "
                        :disabled="customer.busy.value"
                        :aria-invalid="!!fieldErrors.password || undefined"
                        :aria-describedby="
                          fieldErrors.password
                            ? 'auth-pass-error'
                            : isReg
                              ? 'register-password-requirement'
                              : undefined
                        "
                        :type="visible ? 'text' : 'password'"
                        :autocomplete="
                          isReg ? 'new-password' : 'current-password'
                        "
                        required
                        :minlength="isReg ? 12 : 6"
                        maxlength="128"
                        enterkeyhint="go"
                        @blur="validation.blur('password')"
                        @input="fieldChanged('password')"
                      />
                      <button
                        type="button"
                        class="login-eye-btn"
                        :aria-label="visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'"
                        :aria-pressed="visible"
                        @click="visible = !visible"
                      >
                        <EyeOff v-if="visible" :size="18" aria-hidden="true" /><Eye
                          v-else
                          :size="18"
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                    <p
                      v-if="fieldErrors.password"
                      id="auth-pass-error"
                      class="v1-field-error"
                      role="alert"
                    >
                      {{ fieldErrors.password }}
                    </p>
                    <div v-if="isReg && !fieldErrors.password" class="v1-pass-hint-row">
                      <small
                        id="register-password-requirement"
                        class="purchase-note"
                        :data-complete="passwordLength >= 12 || undefined"
                      >
                        <template v-if="passwordLength >= 12">Đủ độ dài yêu cầu (12+ ký tự).</template>
                        <template v-else-if="password.length > 0">
                          Tối thiểu 12 ký tự · còn thiếu {{ 12 - passwordLength }} ký
                          tự.{{ password !== password.trim() ? " Không tính khoảng trắng đầu/cuối." : "" }}
                        </template>
                        <template v-else>Tối thiểu 12 ký tự để bảo vệ tài khoản.</template>
                      </small>
                    </div>
                  </div>
                  <p v-if="failure" class="commerce-auth-error" role="alert">
                    <span class="v1-error-icon" aria-hidden="true">⚠</span>
                    {{ failure }}
                  </p>
                </div>
                <div class="v1-login-actions">
                  <button
                    class="btn-pill-primary commerce-auth-submit"
                    type="submit"
                    :disabled="customer.busy.value"
                  >
                    <span
                      v-if="customer.busy.value"
                      class="login-btn-loading"
                      aria-hidden="true"
                    ></span>
                    {{
                      customer.busy.value
                        ? isReg
                          ? "Đang tạo tài khoản…"
                          : "Đang đăng nhập…"
                        : isReg
                          ? "Tạo tài khoản"
                          : "Đăng nhập"
                    }}
                    <ArrowRight
                      v-if="!customer.busy.value"
                      :size="18"
                      class="v1-submit-arrow"
                      aria-hidden="true"
                    />
                  </button>
                  <div v-if="!v2" class="register-callout-box">
                    <span>{{
                      isReg ? "Đã có tài khoản?" : "Chưa có tài khoản?"
                    }}</span><button
                      type="button"
                      class="acc-action-link"
                      :disabled="customer.busy.value"
                      @click="changeMode()"
                    >
                      {{ isReg ? "Đăng nhập" : "Đăng ký" }}
                    </button>
                  </div>
                  <RouterLink
                    v-if="purchaseLogin"
                    to="/cart"
                    class="commerce234-login-back purchase-text-link"
                    >Quay lại giỏ hàng</RouterLink
                  ><RouterLink
                    v-else-if="wishlistLogin && redirectPath"
                    :to="redirectPath"
                    class="commerce234-login-back purchase-text-link"
                    >Tiếp tục xem sản phẩm</RouterLink
                  ><RouterLink
                    v-else-if="voucherLogin"
                    to="/deals#deals-vouchers"
                    class="commerce234-login-back purchase-text-link"
                    >Quay lại ưu đãi</RouterLink
                  ><RouterLink
                    v-else-if="prepaidLogin && redirectPath"
                    :to="redirectPath"
                    class="commerce234-login-back purchase-text-link"
                    >Quay lại thẻ trả trước</RouterLink
                  ><RouterLink
                    v-else-if="redirectPath && /^\/rao-vat(?:[?#]|$)/.test(redirectPath)"
                    :to="redirectPath"
                    class="commerce234-login-back purchase-text-link"
                    >Quay lại bảng tin</RouterLink
                  ><RouterLink
                    v-else-if="redirectPath && /^\/(?:partner-stores|community)(?:[?#]|$)/.test(redirectPath)"
                    :to="redirectPath"
                    class="commerce234-login-back purchase-text-link"
                    >Quay lại gian hàng</RouterLink
                  >
                </div>
              </div>
              <div
                v-if="!v2"
                class="v1-mobile-card-foot"
                aria-label="Giờ phục vụ DOP Mart"
              >
                <span class="v1-live-dot" aria-hidden="true"></span>
                <span>8:30 – 17:30 · Giao tận bàn miễn phí nội bộ</span>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  </main>
</template>
