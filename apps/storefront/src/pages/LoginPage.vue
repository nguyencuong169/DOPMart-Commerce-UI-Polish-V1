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
import { auth, signInDemo } from "../stores/auth";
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
  if (customer.remote) {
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
    } catch (e) {
      failure.value =
        "Không thể đăng nhập. Vui lòng kiểm tra thông tin và thử lại. ";
    } finally {
      customer.busy.value = false;
    }
    return;
  }
  signInDemo(contact.value, isReg.value ? name.value : undefined);
  password.value = "";
  finishLogin();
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
          Lưu món yêu thích, quản lý giỏ và theo dõi đơn hàng.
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
          >{{ customer.remote ? "Email" : "Email hoặc số điện thoại"
          }}<input
            id="auth-contact"
            v-model="contact"
            class="login-input"
            :disabled="customer.busy.value"
            :type="customer.remote ? 'email' : 'text'"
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
            :disabled="customer.busy.value"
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
        <p v-if="!customer.remote" class="login-demo">
          Chế độ demo — không xác thực máy chủ. Không sử dụng mật khẩu thật.
        </p>
      </form>
    </div>
  </section>
</template>

<style scoped>
#login-view.commerce-login {
  display: flex;
  align-items: center;
  min-height: clamp(520px, 68vh, 760px);
  padding: clamp(24px, 4vw, 56px) 0;
  background: var(--commerce-canvas, var(--surface-canvas));
}
#login-view .login-grid {
  box-sizing: border-box;
  width: 100%;
  max-width: 1080px;
  margin-inline: auto;
  padding-inline: clamp(20px, 4vw, 48px);
  grid-template-columns: minmax(0, 1fr) minmax(0, 440px);
  gap: clamp(32px, 6vw, 80px);
  align-items: center;
}
#login-view .login-intro { max-width: 460px; }
#login-view .login-intro h1 {
  font-size: clamp(42px, 4.4vw, 64px);
  margin: 16px 0 24px;
}
#login-view .login-intro h1 span,
#login-view .login-benefits svg { color: var(--commerce-action); }
#login-view .login-card {
  box-sizing: border-box;
  width: 100%;
  max-width: 440px;
  margin: 0 auto;
  padding: var(--commerce-panel-padding);
  border: 1px solid var(--commerce-line);
  border-radius: 20px;
  background: var(--commerce-paper);
}
#login-view .login-card h2 { font-size: var(--commerce-title-size); line-height: 1.25; }
#login-view .login-description { margin: 8px 0 24px; line-height: 1.6; }
#login-view .commerce-auth-field {
  display: block;
  font-size: 14px;
  font-weight: 600;
  margin: 0 0 8px;
}
#login-view .login-input {
  display: block;
  box-sizing: border-box;
  width: 100%;
  height: 48px;
  margin-top: 8px;
  border: 1px solid var(--commerce-field-line);
  border-radius: 10px;
  background: var(--commerce-paper);
  color: var(--commerce-ink);
  font-size: 16px;
}
#login-view .login-input:focus { border-color: var(--commerce-action); outline: 2px solid var(--commerce-focus); outline-offset: 1px; }
#login-view .login-input:disabled { background: var(--commerce-disabled-bg); color: var(--commerce-disabled-ink); }
#login-view .login-input-wrap { margin: 0 0 20px; }
#login-view .login-input-wrap .login-input { margin: 0; padding-right: 52px; }
#login-view .login-eye-btn { right: 4px; width: 44px; height: 44px; }
#login-view .commerce-auth-submit { width: 100%; min-height: 48px; border-radius: 10px; font-size: 15px; }
#login-view .register-callout-box { margin-top: 20px; padding: 10px; flex-wrap: wrap; }
#login-view .register-callout-box button { min-height: 44px; }
#login-view .commerce234-login-back { display: flex; justify-content: center; align-items: center; min-height: 44px; }
@media (max-width: 900px) {
  #login-view.commerce-login { min-height: 0; }
  #login-view .login-grid { grid-template-columns: minmax(0, 1fr); max-width: 520px; gap: 28px; }
  #login-view .login-intro { text-align: center; margin-inline: auto; }
  #login-view .login-intro h1 { font-size: clamp(36px, 7vw, 48px); margin: 10px 0 14px; }
  #login-view .login-intro > p { margin-inline: auto; }
  #login-view .login-benefits { justify-content: center; }
}
@media (max-width: 480px) {
  #login-view .login-grid { padding-inline: 16px; gap: 24px; }
  #login-view .login-card { padding: 22px 18px; }
  #login-view .login-card h2 { font-size: var(--commerce-title-size); }
  #login-view .login-benefits { gap: 8px 14px; }
}

#login-view .login-card,#login-view .login-intro{min-width:0;overflow-wrap:anywhere}
#login-view .login-eye-btn:focus-visible,#login-view .acc-action-link:focus-visible{outline:2px solid var(--commerce-focus);outline-offset:2px}
@media(max-width:480px){#login-view .login-intro h1{font-size:clamp(28px,7vw,36px);margin:8px 0}#login-view .login-benefits{display:none}#login-view .login-description{margin-bottom:16px}#login-view .login-grid{padding-inline:var(--commerce-page-gutter);gap:16px}}
</style>
