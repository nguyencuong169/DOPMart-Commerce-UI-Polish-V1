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
import snackArtwork from "../assets/banner/premium-snack.webp";
import {
  Eye,
  EyeOff,
  ShoppingBasket,
  Users,
  Truck,
  ArrowRight,
  ChevronRight,
  Mail,
  Lock,
  User,
  AlertCircle,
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

const contextMessage = computed(() => {
  if (purchaseLogin.value) {
    return "Đăng nhập để tiếp tục thanh toán — giỏ hàng của bạn luôn được giữ nguyên.";
  }
  if (wishlistLogin.value) {
    return "Đăng nhập để lưu món yêu thích và quay lại đúng trang đang xem.";
  }
  return isReg.value
    ? "Chỉ mất vài giây để mở khóa giỏ hàng & ưu đãi nội bộ."
    : "Đăng nhập để tiếp tục mua sắm cùng đồng nghiệp.";
});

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
    failure.value = "Vui lòng nhập đầy đủ thông tin và mật khẩu tối thiểu 6 ký tự.";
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
      "Không thể đăng nhập. Vui lòng kiểm tra email hoặc mật khẩu và thử lại.";
  } finally {
    customer.busy.value = false;
  }
}

function setMode(registerMode: boolean) {
  if (isReg.value === registerMode || customer.busy.value) return;
  isReg.value = registerMode;
  failure.value = "";
  password.value = "";
  visible.value = false;
}
</script>

<template>
  <main class="login-view active commerce-login purchase-page" id="login-view">
    <div class="container">
      <nav class="purchase-breadcrumb" aria-label="Đường dẫn">
        <RouterLink to="/">Trang chủ</RouterLink>
        <ChevronRight :size="14" aria-hidden="true" />
        <span aria-current="page">{{ isReg ? "Đăng ký" : "Đăng nhập" }}</span>
      </nav>

      <div class="login-shell-card purchase-panel">
        <div class="login-grid">
          <!-- Brand Showcase Panel (Desktop Split / Tablet & Mobile Compact Header) -->
          <section class="login-intro" aria-label="Giới thiệu DOP Mart">
            <div class="login-intro-glow" aria-hidden="true"></div>

            <div class="login-intro-copy">
              <p class="section-kicker">SIÊU THỊ ĂN VẶT VĂN PHÒNG</p>
              <h1>Small Money.<br /><span>Big Happy.</span></h1>
              <p class="login-intro-lead">
                Giờ nghỉ vui hơn mỗi ngày — chọn nhanh món ngon, giao tận bàn.
              </p>
            </div>

            <div class="login-intro-art" aria-hidden="true">
              <img
                :src="snackArtwork"
                alt=""
                loading="eager"
                decoding="async"
                referrerpolicy="no-referrer"
              />
            </div>

            <ul class="login-benefits">
              <li>
                <ShoppingBasket :size="17" aria-hidden="true" />
                <span>Lưu món yêu thích &amp; đặt lại trong 1 chạm</span>
              </li>
              <li>
                <Users :size="17" aria-hidden="true" />
                <span>Đặt nhóm chung cả phòng, chia đơn tiện lợi</span>
              </li>
              <li>
                <Truck :size="17" aria-hidden="true" />
                <span>Giao tận bàn miễn phí nội bộ từ 8:30 – 17:30</span>
              </li>
            </ul>
          </section>

          <!-- Authentication Form Panel -->
          <form
            class="login-card"
            :aria-busy="customer.busy.value || undefined"
            novalidate
            @submit.prevent="submit"
          >
            <div class="login-form-inner">
              <div class="login-mode-switch" role="tablist" aria-label="Chọn hình thức tài khoản">
                <button
                  type="button"
                  role="tab"
                  class="login-mode-btn"
                  :class="{ 'is-active': !isReg }"
                  :aria-selected="!isReg"
                  :disabled="customer.busy.value"
                  @click="setMode(false)"
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  role="tab"
                  class="login-mode-btn"
                  :class="{ 'is-active': isReg }"
                  :aria-selected="isReg"
                  :disabled="customer.busy.value"
                  @click="setMode(true)"
                >
                  Đăng ký
                </button>
              </div>

              <div class="login-card-head">
                <h2>{{ isReg ? "Tạo tài khoản mới" : "Chào mừng trở lại" }}</h2>
                <p class="login-description">{{ contextMessage }}</p>
              </div>

              <div class="login-fields">
                <div v-if="isReg" class="commerce-auth-field">
                  <label class="login-field-label" for="auth-name">Họ và tên</label>
                  <div class="login-input-wrap">
                    <User class="login-input-icon" :size="17" aria-hidden="true" />
                    <input
                      id="auth-name"
                      v-model="name"
                      class="login-input"
                      placeholder="Nguyễn Văn A"
                      :disabled="customer.busy.value"
                      autocomplete="name"
                      required
                    />
                  </div>
                </div>

                <div class="commerce-auth-field">
                  <label class="login-field-label" for="auth-contact">Email công việc</label>
                  <div class="login-input-wrap">
                    <Mail class="login-input-icon" :size="17" aria-hidden="true" />
                    <input
                      id="auth-contact"
                      v-model="contact"
                      class="login-input"
                      placeholder="ten@congty.vn"
                      :disabled="customer.busy.value"
                      type="email"
                      autocomplete="username"
                      required
                    />
                  </div>
                </div>

                <div class="commerce-auth-field">
                  <label class="login-field-label" for="auth-pass">Mật khẩu</label>
                  <div class="login-input-wrap login-input-wrap--password">
                    <Lock class="login-input-icon" :size="17" aria-hidden="true" />
                    <input
                      id="auth-pass"
                      v-model="password"
                      class="login-input"
                      :placeholder="isReg ? 'Tối thiểu 6 ký tự' : 'Nhập mật khẩu của bạn'"
                      :disabled="customer.busy.value"
                      :type="visible ? 'text' : 'password'"
                      :autocomplete="isReg ? 'new-password' : 'current-password'"
                      required
                      minlength="6"
                    />
                    <button
                      type="button"
                      class="login-eye-btn"
                      :aria-label="visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'"
                      :aria-pressed="visible"
                      @click="visible = !visible"
                    >
                      <EyeOff v-if="visible" :size="18" aria-hidden="true" />
                      <Eye v-else :size="18" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              <p v-if="failure" class="commerce-auth-error" role="alert">
                <AlertCircle :size="16" aria-hidden="true" />
                <span>{{ failure }}</span>
              </p>

              <button
                class="btn-pill-primary commerce-auth-submit"
                type="submit"
                :disabled="customer.busy.value"
              >
                <span>
                  {{
                    customer.busy.value
                      ? "Đang xử lý…"
                      : isReg
                        ? "Tạo tài khoản"
                        : "Đăng nhập"
                  }}
                </span>
                <ArrowRight class="login-submit-arrow" :size="18" aria-hidden="true" />
              </button>

              <div class="register-callout-box">
                <span>{{ isReg ? "Đã có tài khoản DOP Mart?" : "Chưa có tài khoản?" }}</span>
                <button
                  type="button"
                  class="acc-action-link"
                  :disabled="customer.busy.value"
                  @click="setMode(!isReg)"
                >
                  {{ isReg ? "Đăng nhập ngay" : "Đăng ký ngay" }}
                </button>
              </div>

              <div v-if="purchaseLogin || (wishlistLogin && redirectPath)" class="login-back-row">
                <RouterLink
                  v-if="purchaseLogin"
                  to="/cart"
                  class="commerce234-login-back purchase-text-link"
                >
                  Quay lại giỏ hàng
                </RouterLink>
                <RouterLink
                  v-else-if="wishlistLogin && redirectPath"
                  :to="redirectPath"
                  class="commerce234-login-back purchase-text-link"
                >
                  Tiếp tục xem sản phẩm
                </RouterLink>
              </div>
            </div>
          </form>
        </div>
      </div>

      <!-- Quiet Mobile Perks Footer Strip -->
      <div class="login-mobile-perks" aria-label="Quyền lợi thành viên DOP Mart">
        <span>Lưu món yêu thích</span>
        <span aria-hidden="true">·</span>
        <span>Đặt nhóm cùng team</span>
        <span aria-hidden="true">·</span>
        <span>Giao tận bàn</span>
      </div>
    </div>
  </main>
</template>
