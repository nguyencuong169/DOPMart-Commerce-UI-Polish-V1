<script setup lang="ts">
import BreadcrumbTrail from "../components/common/BreadcrumbTrail.vue";
import * as customer from "../services/customer";
import {
  claimGuestCart,
  reloadRemoteWishlist,
  actions,
} from "../runtime/storefront";
import { computed, nextTick, reactive, ref } from "vue";
import { isSafeJourneyRedirect } from "../utils/shoppingJourney";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { auth } from "../stores/auth";
import {
  Eye,
  EyeOff,
  ShoppingBasket,
  HeartHandshake,
  ArrowRight,
} from "@lucide/vue";
const route = useRoute();
const v2 = __STOREFRONT_DESIGN__ !== "v1";
const isReg = ref(route.query.mode === "register"),
  visible = ref(false),
  name = ref(""),
  contact = ref(""),
  password = ref(""),
  failure = ref("");
const router = useRouter();
const redirectPath = computed(() =>
  isSafeJourneyRedirect(route.query.redirect) ? route.query.redirect : null,
);
const purchaseLogin = computed(() => redirectPath.value === "/checkout");
const prepaidLogin = computed(() => (route.query.intent === "prepaid-claim" || route.query.intent === "prepaid-purchase") &&
  !!redirectPath.value && /^\/prepaid(?:[?#]|$)/.test(redirectPath.value));
const wishlistLogin = computed(
  () => route.query.intent === "wishlist" && !!redirectPath.value,
);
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
const visibleAuthModes = computed(() => v3 ? authModes.filter((mode) => mode.register === isReg.value) : authModes);
type AuthMode = typeof authModes[number]["key"];
const stageForms = reactive({
  signin: { name: "", contact: "", password: "", failure: "", visible: false },
  signup: { name: "", contact: "", password: "", failure: "", visible: false },
});
async function switchStageMode(register: boolean) {
  if (customer.busy.value) return;
  isReg.value = register;
  await nextTick();
  document.getElementById(register ? "v2-signup-heading" : "v2-signin-heading")?.focus();
}
async function submit(eventOrMode?: Event | AuthMode) {
  const stage = typeof eventOrMode === "string" ? stageForms[eventOrMode] : null;
  const register = stage ? eventOrMode === "signup" : isReg.value;
  const form = stage ?? { name: name.value, contact: contact.value, password: password.value };
  const setFailure = (text: string) => {
    if (stage) stage.failure = text;
    else failure.value = text;
  };
  setFailure("");
  if (
    !form.contact.trim() ||
    form.password.length < (register ? 12 : 6) ||
    (register && !form.name.trim())
  ) {
    setFailure(register
      ? "Nhập đầy đủ thông tin và mật khẩu tối thiểu 12 ký tự."
      : "Vui lòng nhập thông tin đăng nhập.");
    return;
  }
  if (customer.busy.value) return;
  customer.busy.value = true;
  try {
    await customer.login(
      form.contact.trim(),
      form.password,
      register ? form.name.trim() : undefined,
    );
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
    const results = await Promise.allSettled([
      claimGuestCart(purchaseLogin.value),
      reloadRemoteWishlist(),
    ]);
    if (results.some((x) => x.status === "rejected"))
      actions.showToast(
        "Đã đăng nhập; một số dữ liệu mua sắm chưa đồng bộ được. Vui lòng kiểm tra giỏ hàng.",
      );
    if (stage) stage.password = "";
    else password.value = "";
    if (!prepaidLogin.value && (results[0].status === "rejected" || results[0].value === false)) {
      actions.showToast(
        "Vui lòng kiểm tra giỏ hàng sau khi đồng bộ trước khi đặt hàng.",
      );
      void router.replace({ name: "cart" });
      return;
    }
    finishLogin();
  } catch {
    setFailure(register
      ? "Không thể tạo tài khoản. Kiểm tra email hoặc thử đăng nhập nếu đã có tài khoản."
      : "Không thể đăng nhập. Vui lòng kiểm tra thông tin và thử lại.");
  } finally {
    customer.busy.value = false;
  }
}
function changeMode(register = !isReg.value) {
  if (register === isReg.value || customer.busy.value) return;
  isReg.value = register;
  failure.value = "";
  password.value = "";
  if (v2) visible.value = false;
}
</script>
<template>
  <main class="login-view active commerce-login purchase-page" :class="{ 'v2-login': v2 }" id="login-view">
    <div v-if="v2" class="v2-auth-stage">
      <section class="v2-auth-hero">
        <div class="v2-auth-marquee" aria-hidden="true">
          <div class="v2-motion-track">
            <span v-for="i in 4" :key="i" class="v2-motion-track-lap">XIN CHÀO</span>
          </div>
        </div>
        <div class="v2-auth-hero-copy">
          <RouterLink to="/" class="v2-auth-wordmark" aria-label="DOP Mart – Trang chủ">DOP<span>Mart</span></RouterLink>
          <h1>Ở nhà có vợ,<br />ở công ty có DOP.</h1>
          <p>Snack, nước, combo mỗi tuần. Giao tận bàn từ 8:30 đến 17:30.</p>
        </div>
        <div aria-hidden="true" class="v2-auth-art"><span></span></div>
      </section>
      <form v-for="mode in visibleAuthModes" :key="mode.key" class="v2-auth-form"
        :data-current="isReg === mode.register" :aria-labelledby="`v2-${mode.key}-heading`"
        :aria-busy="customer.busy.value || undefined" @submit.prevent="submit(mode.key)">
        <div class="v2-auth-choices" role="group" aria-label="Đăng nhập hoặc đăng ký">
          <button type="button" :aria-pressed="!mode.register" :disabled="customer.busy.value" @click="switchStageMode(false)">Đăng nhập</button>
          <button type="button" :aria-pressed="mode.register" :disabled="customer.busy.value" @click="switchStageMode(true)">Đăng ký</button>
        </div>
        <h2 :id="`v2-${mode.key}-heading`" tabindex="-1">{{ mode.title }}</h2>
        <p>{{ purchaseLogin ? "Đăng nhập để tiếp tục thanh toán. Giỏ hàng được giữ lại."
          : prepaidLogin ? "Sau khi đăng nhập, bạn sẽ quay lại trang thẻ trả trước."
          : wishlistLogin ? "Sau khi đăng nhập, bạn sẽ quay lại sản phẩm đang xem."
          : mode.register ? "Dùng email công ty để đồng nghiệp mời bạn vào đơn nhóm."
          : "Đăng nhập để xem giỏ, đơn và mã đã lưu." }}</p>
        <div class="v2-auth-fields">
          <label v-if="mode.register">Họ và tên
            <input v-model="stageForms[mode.key].name" :disabled="customer.busy.value" autocomplete="name" required />
          </label>
          <label>Email
            <input v-model="stageForms[mode.key].contact" type="email" :disabled="customer.busy.value" autocomplete="username" required />
          </label>
          <div>
            <label :for="`v2-${mode.key}-password`">Mật khẩu</label>
            <div class="v2-auth-password">
              <input :id="`v2-${mode.key}-password`" v-model="stageForms[mode.key].password"
                :type="stageForms[mode.key].visible ? 'text' : 'password'" :disabled="customer.busy.value"
                :autocomplete="mode.register ? 'new-password' : 'current-password'" required :minlength="mode.register ? 12 : 6"
                maxlength="128" :aria-invalid="!!stageForms[mode.key].failure || undefined"
                :aria-describedby="stageForms[mode.key].failure ? `v2-${mode.key}-error` : mode.register ? 'v2-password-minimum' : undefined" />
              <button type="button" :aria-label="stageForms[mode.key].visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'"
                :aria-pressed="stageForms[mode.key].visible" @click="stageForms[mode.key].visible = !stageForms[mode.key].visible">
                <EyeOff v-if="stageForms[mode.key].visible" :size="18" /><Eye v-else :size="18" />
              </button>
            </div>
            <small v-if="mode.register" id="v2-password-minimum">Tối thiểu 12 ký tự.<template v-if="stageForms.signup.password.length && stageForms.signup.password.length < 12"> Còn thiếu {{ 12 - stageForms.signup.password.length }} ký tự.</template></small>
            <p v-if="stageForms[mode.key].failure" :id="`v2-${mode.key}-error`" class="commerce-auth-error" role="alert">{{ stageForms[mode.key].failure }}</p>
          </div>
          <div v-if="mode.register" class="v2-auth-length" aria-hidden="true">
            <span v-for="step in 4" :key="step" :data-ready="stageForms.signup.password.length >= 3 * step"></span>
          </div>
        </div>
        <button class="btn-pill-primary v2-auth-submit" :disabled="customer.busy.value" type="submit">
          {{ customer.busy.value ? "Đang xử lý…" : mode.register ? "Tạo tài khoản" : "Đăng nhập" }}
        </button>
        <div class="v2-auth-cross">
          {{ mode.register ? "Đã có tài khoản?" : "Chưa có tài khoản?" }}
          <button type="button" :disabled="customer.busy.value" @click="switchStageMode(!mode.register)">{{ mode.register ? "Đăng nhập" : "Đăng ký" }}</button>
        </div>
        <RouterLink v-if="purchaseLogin" to="/cart" class="purchase-text-link">Quay lại giỏ hàng</RouterLink>
        <RouterLink v-else-if="wishlistLogin && redirectPath" :to="redirectPath" class="purchase-text-link">Tiếp tục xem sản phẩm</RouterLink>
      </form>
    </div>
    <div v-else class="container">
      <BreadcrumbTrail :current="isReg ? 'Đăng ký' : 'Đăng nhập'" />
      <div class="login-shell-card purchase-panel">
        <div class="login-grid">
          <div class="login-intro">
            <p class="section-kicker">DOP MART · FOR OFFICE, FOR YOU</p>
            <p v-if="v2" class="login-brand-statement">Ở nhà có vợ,<br /><span>ở công ty có DOP.</span></p>
            <p v-else class="login-brand-statement">Small Money.<br /><span>Big Happy.</span></p>
            <p class="login-brand-promise">Giờ nghỉ vui hơn, mỗi ngày.</p>
            <p>
              Đăng nhập để lưu món yêu thích, quản lý giỏ hàng và theo dõi đơn hàng.
            </p>
            <div class="login-benefits">
              <span><ShoppingBasket :size="18" aria-hidden="true" /> Mua sắm thuận tiện</span
              ><span><HeartHandshake :size="18" aria-hidden="true" /> Dành cho đồng nghiệp</span>
            </div>
          </div>
          <form
            class="login-card"
            :aria-busy="customer.busy.value || undefined"
            @submit.prevent="submit"
          >
            <div class="login-mobile-brand" aria-hidden="true">
              <div class="brand-logo login-brand-mark">
                <span class="brand-dop">DOP</span><span class="brand-mart">Mart</span><span class="brand-sparks">✦</span>
              </div>
              <p class="login-brand-tagline">Small Money. Big Happy.</p>
            </div>
            <div v-if="v2" class="v2-login-modes" role="group" aria-label="Đăng nhập hoặc đăng ký">
              <button type="button" :aria-pressed="!isReg" :disabled="customer.busy.value" @click="changeMode(false)">Đăng nhập</button>
              <button type="button" :aria-pressed="isReg" :disabled="customer.busy.value" @click="changeMode(true)">Đăng ký</button>
            </div>
            <h1 class="commerce-page-title">{{ isReg ? "Tạo tài khoản" : "Chào mừng trở lại" }}</h1>
            <p class="login-description">
              {{
                purchaseLogin
                  ? "Đăng nhập để tiếp tục thanh toán. Giỏ hàng được giữ lại."
                  : prepaidLogin
                    ? "Sau khi đăng nhập, bạn sẽ quay lại trang thẻ trả trước."
                    : wishlistLogin
                    ? "Đăng nhập để lưu món yêu thích, sau đó quay lại trang đang xem."
                    : isReg
                      ? "Tham gia DOP Mart ngay hôm nay."
                      : "Đăng nhập để tiếp tục mua sắm."
              }}
            </p>
            <label v-if="isReg" class="commerce-auth-field" for="auth-name"
              >Họ và tên<input
                id="auth-name"
                v-model="name"
                class="login-input"
                :disabled="customer.busy.value"
                autocomplete="name"
                required
            /></label>
            <label class="commerce-auth-field" for="auth-contact"
              >Email<input
                id="auth-contact"
                v-model="contact"
                class="login-input"
                :disabled="customer.busy.value"
                type="email"
                autocomplete="username"
                required
            /></label>
            <label class="commerce-auth-field" for="auth-pass">Mật khẩu</label>
            <div class="login-input-wrap">
              <input
                id="auth-pass"
                v-model="password"
                class="login-input"
                :disabled="customer.busy.value"
                :type="visible ? 'text' : 'password'"
                :autocomplete="isReg ? 'new-password' : 'current-password'"
                required
                :minlength="isReg ? 12 : 6"
                maxlength="128"
                :aria-describedby="isReg ? 'register-password-requirement' : undefined"
              /><button
                type="button"
                class="login-eye-btn"
                :aria-label="visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'"
                :aria-pressed="visible"
                @click="visible = !visible"
              >
                <EyeOff v-if="visible" /><Eye v-else />
              </button>
            </div>
            <small v-if="isReg" id="register-password-requirement" class="purchase-note">Tối thiểu 12 ký tự.</small>
            <p v-if="failure" class="commerce-auth-error" role="alert">
              {{ failure }}
            </p>
            <button
              class="btn-pill-primary commerce-auth-submit"
              type="submit"
              :disabled="customer.busy.value"
            >
              {{
                customer.busy.value
                  ? "Đang xử lý…"
                  : isReg
                    ? "Tạo tài khoản"
                    : "Đăng nhập"
              }}
              <ArrowRight :size="18" />
            </button>
            <div v-if="!v2" class="register-callout-box">
              <span>{{ isReg ? "Đã có tài khoản?" : "Chưa có tài khoản?" }}</span
              ><button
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
            >
          </form>
        </div>
      </div>
    </div>
  </main>
</template>
