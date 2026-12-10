<script setup lang="ts">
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
const isReg = ref(false),
  visible = ref(false),
  name = ref(""),
  contact = ref(""),
  password = ref(""),
  failure = ref("");
const route = useRoute(),
  router = useRouter();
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
    password.value.length < 6 ||
    (isReg.value && !name.value.trim())
  ) {
    failure.value = "Vui lòng nhập thông tin và mật khẩu tối thiểu 6 ký tự.";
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
    failure.value =
      "Không thể đăng nhập. Vui lòng kiểm tra thông tin và thử lại.";
  } finally {
    customer.busy.value = false;
  }
}
async function signInGoogle() {
  failure.value = "";
  if (customer.busy.value) return;
  customer.busy.value = true;
  try {
    await customer.loginWithGoogle();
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
    if (results[0].status === "rejected" || results[0].value === false) {
      actions.showToast(
        "Vui lòng kiểm tra giỏ hàng sau khi đồng bộ trước khi đặt hàng.",
      );
      void router.replace({ name: "cart" });
      return;
    }
    finishLogin();
  } catch {
    failure.value =
      "Không thể đăng nhập bằng Google lúc này. Vui lòng thử lại.";
  } finally {
    customer.busy.value = false;
  }
}
function changeMode() {
  isReg.value = !isReg.value;
  failure.value = "";
  password.value = "";
}
</script>
<template>
  <section class="login-view active commerce-login" id="login-view">
    <div class="container login-grid">
      <div class="login-intro">
        <p class="section-kicker">DOP MART · FOR OFFICE, FOR YOU</p>
        <h1>Small Money.<br /><span>Big Happy.</span></h1>
        <h2>Giờ nghỉ vui hơn, mỗi ngày.</h2>
        <p>
          Đăng nhập để lưu món yêu thích, quản lý giỏ hàng và theo dõi đơn hàng.
        </p>
        <div class="login-benefits">
          <span><ShoppingBasket /> Mua sắm thuận tiện</span
          ><span><HeartHandshake /> Dành cho đồng nghiệp</span>
        </div>
      </div>
      <form
        class="login-card"
        :aria-busy="customer.busy.value || undefined"
        @submit.prevent="submit"
      >
        <h2>{{ isReg ? "Tạo tài khoản" : "Chào mừng trở lại" }}</h2>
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
            minlength="6"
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
        <button
          class="social-login-btn social-login-btn-full"
          type="button"
          :disabled="customer.busy.value"
          @click="signInGoogle"
        >
          Tiếp tục với Google
        </button>
        <div class="register-callout-box">
          <span>{{ isReg ? "Đã có tài khoản?" : "Chưa có tài khoản?" }}</span
          ><button
            type="button"
            class="acc-action-link"
            :disabled="customer.busy.value"
            @click="changeMode"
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
  </section>
</template>
