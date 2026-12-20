<script setup lang="ts">
import BreadcrumbTrail from "../components/common/BreadcrumbTrail.vue";
import * as customer from "../services/customer";
import {
  claimGuestCart,
  reloadRemoteWishlist,
  actions,
} from "../runtime/storefront";
import { computed, ref } from "vue";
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
const v2 = __STOREFRONT_DESIGN__ === "v2";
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
async function submit() {
  failure.value = "";
  if (
    !contact.value.trim() ||
    password.value.length < (isReg.value ? 12 : 6) ||
    (isReg.value && !name.value.trim())
  ) {
    failure.value = isReg.value
      ? "Nhập đầy đủ thông tin và mật khẩu tối thiểu 12 ký tự."
      : "Vui lòng nhập thông tin đăng nhập.";
    return;
  }
  if (customer.busy.value) return;
  customer.busy.value = true;
  try {
    await customer.login(
      contact.value.trim(),
      password.value,
      isReg.value ? name.value.trim() : undefined,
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
    password.value = "";
    if (results[0].status === "rejected" || results[0].value === false) {
      actions.showToast(
        "Vui lòng kiểm tra giỏ hàng sau khi đồng bộ trước khi đặt hàng.",
      );
      void router.replace({ name: "cart" });
      return;
    }
    finishLogin();
  } catch {
    failure.value = isReg.value
      ? "Không thể tạo tài khoản. Kiểm tra email hoặc thử đăng nhập nếu đã có tài khoản."
      : "Không thể đăng nhập. Vui lòng kiểm tra thông tin và thử lại.";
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
    <div class="container">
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
