<script setup lang="ts">
import { ref, onMounted } from "vue";
import { useRouter } from "vue-router";
import { login } from "../auth";

const email = ref("");
const password = ref("");
const error = ref("");
const busy = ref(false);
const isLogin = ref(false); // Tracks login state
const alertShow = ref(false);
const alertTitle = ref("");
const alertMessage = ref("");
const alertType = ref("neon");
const resetModalOpen = ref(false);
const resetModalBox = ref<HTMLDivElement | null>(null);
const toastMsg = ref("");
const toastShow = ref(false);
const terminal = ref("POS_01");
const shift = ref("CA_SANG");
const rememberMe = ref(true);
const passwordVisible = ref(false);
const loginTicketShake = ref(false);

const router = useRouter();

const emailErr = ref(false);
const passErr = ref(false);

// ONLY hide sidebar/header from parent layout when on login route
// Use a reactive flag based on route
const isLoginPage = ref(false);

router.afterEach((to) => {
  isLoginPage.value = to.path === '/login' || to.path === '/admin/login';
});

onMounted(() => {
  // Only hide if we're on login page
  if (isLoginPage.value) {
    hideParentLayoutElements();
  }
});

function hideParentLayoutElements() {
  const selectors = '.app-layout, .admin-layout, .main-layout, .sidebar, .app-sidebar, .main-sidebar, .side-nav, .header, .app-header, .main-header, [role="navigation"]';
  const elements = document.querySelectorAll(selectors);

  for (let i = 0; i < elements.length; i++) {
    const el = elements[i] as HTMLElement;
    if (el.closest('.login-page') || el.closest('.pos-auth-shell')) {
      continue;
    }
    if (el.classList.contains('sidebar') || el.classList.contains('header') || el.getAttribute('role') === 'navigation') {
      const computedStyle = window.getComputedStyle(el);
      const width = parseFloat(computedStyle.width);
      if (width > 50) {
        el.style.display = 'none';
        el.style.visibility = 'hidden';
        el.style.width = '0';
        el.style.height = '0';
      }
    }
  }
}



// Keep router listener for route changes
router.afterEach((to) => {
  if (isLoginPage.value) {
    hideParentLayoutElements();
  }
});

function clearErrors() {
  emailErr.value = false;
  passErr.value = false;
}

function hideAlert() {
  alertShow.value = false;
}

function showAlert(type: string, title: string, msg: string) {
  alertType.value = type;
  alertTitle.value = title;
  alertMessage.value = msg;
  alertShow.value = true;
}

function showToast(msg: string) {
  toastMsg.value = msg;
  toastShow.value = true;
  setTimeout(() => {
    toastShow.value = false;
  }, 2200);
}

function triggerShake() {
  loginTicketShake.value = false;
  // force reflow
  void (document.getElementById("loginTicket") as HTMLElement).offsetWidth;
  loginTicketShake.value = true;
}

function togglePassword() {
  passwordVisible.value = !passwordVisible.value;
}

function openResetModal() {
  resetModalOpen.value = true;
  resetModalBox.value?.showPopover();
}

function closeResetModal() {
  resetModalOpen.value = false;
  resetModalBox.value?.hidePopover();
}

async function submit() {
  clearErrors();
  hideAlert();

  const e = email.value.trim();
  const p = password.value;
  let valid = true;

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!e || !emailRegex.test(e)) {
    emailErr.value = true;
    valid = false;
  }

  if (!p || p.length < 6) {
    passErr.value = true;
    valid = false;
  }

  if (!valid) {
    triggerShake();
    showToast("ERR_VALIDATION // KIỂM TRA LẠI THÔNG TIN");
    return;
  }

  busy.value = true;
  try {
    await login(e, p);
    isLogin.value = true; // ADD: Set login state to true on success
    showAlert(
      "neon",
      `XÁC THỰC THÀNH CÔNG // ${terminal.value} • ${shift.value}`,
      "Xin chào Quản trị viên. Đang nạp bảng điều khiển Cyber POS Receipt...",
    );
    showToast(`AUTH_OK // ${terminal.value} ONLINE`);
    await router.replace("/");
  } catch {
    isLogin.value = false; // ADD: Set login state to false on failure
    triggerShake();
    showAlert(
      "coral",
      "TỪ CHỐI TRUY CẬP // AUTH_FAILED",
      'Sai email quản trị hoặc mật khẩu. Nhấn "Điền nhanh" để dùng tài khoản Admin mẫu.',
    );
    showToast("AUTH_FAILED // SAI THÔNG TIN");
  } finally {
    busy.value = false;
  }
}

function fillDemo() {
  email.value = "admin@dopmart.local";
  password.value = "DopmartAdmin123!";
  clearErrors();
  hideAlert();
  showToast("FILLED // ADMIN_01 (CƯỜNG)");
}

async function handleResetSubmit(e: Event) {
  e.preventDefault();
  const target = (
    document.getElementById("resetEmail") as HTMLInputElement
  ).value.trim();
  if (!target) return;
  closeResetModal();
  showAlert(
    "neon",
    "OTP_SENT // KHÔI PHỤC MẬT KHẨU",
    `Mã OTP đặt lại mật khẩu ca trực đã gửi tới ${target}.`,
  );
  showToast(`OTP_SENT → ${target}`);
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeResetModal();
});
</script>

<template>
  <!-- Login Page Wrapper — ensures no sidebar/header is displayed -->
  <div class="login-page">
    <main class="pos-auth-shell" aria-label="Đăng nhập quản trị DOP Mart">
    <div
      :class="['receipt-ticket login-ticket', { shake: loginTicketShake }]"
      id="loginTicket"
    >
      <!-- Brand Hero inside Receipt -->
      <div class="receipt-brand-hero">
        <div class="receipt-brand-top">
          <div class="pos-brand">
            <div class="pos-brand-mark">D</div>
            <div class="pos-brand-text">
              <b>DOP MART SYSTEM</b>
              <small>CONVENIENCE &amp; SNACK POS</small>
            </div>
          </div>
          <span class="tag-pos tag-pos--neon">POS_01 • 80MM</span>
        </div>
        <div class="slogan-banner">
          <span>★ SMALL MONEY</span>
          <span>- BIG HAPPY ★</span>
        </div>
      </div>

      <!-- Alert Banner -->
      <div
        v-if="alertShow"
        :class="['pos-alert-banner show', `pos-alert-banner--${alertType}`]"
        role="alert"
      >
        <b>{{ alertTitle }}</b>
        <span>{{ alertMessage }}</span>
      </div>

      <form @submit.prevent="submit" class="pos-form" novalidate>
        <!-- Email / Admin ID -->
        <div class="pos-field">
          <label for="email">
            <span>Email hoặc Mã nhân sự Admin</span>
            <span
              class="mono"
              style="font-size: var(--fs-2xs); color: var(--text-dim)"
            >
              ID // EMAIL
            </span>
          </label>
          <div class="pos-input-wrap">
            <svg
              class="pos-input-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
            >
              <rect x="2" y="4" width="20" height="16" rx="2" />
              <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
            </svg>
            <input
              type="email"
              id="email"
              name="email"
              class="pos-input pos-input--mono"
              :class="{ 'is-error': emailErr }"
              autocomplete="email"
              placeholder="cuong.admin@dopmart.vn"
              v-model="email"
              required
            />
          </div>
          <div id="emailErr" v-if="emailErr" class="field-err show">
            [ERR_EMAIL]: Vui lòng nhập địa chỉ email quản trị hợp lệ.
          </div>
        </div>

        <!-- Password -->
        <div class="pos-field">
          <label for="password">
            <span>Mật khẩu truy cập</span>
            <button type="button" class="pos-link-btn" @click="openResetModal">
              Quên mật khẩu?
            </button>
          </label>
          <div class="pos-input-wrap">
            <svg
              class="pos-input-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
            >
              <rect x="3" y="11" width="18" height="11" rx="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            <input
              :type="passwordVisible ? 'text' : 'password'"
              id="password"
              name="password"
              class="pos-input pos-input--mono"
              :class="{ 'is-error': passErr }"
              style="padding-right: 76px"
              autocomplete="current-password"
              placeholder="••••••••"
              v-model="password"
              required
            />
            <button
              type="button"
              class="pos-eye-btn"
              @click="togglePassword"
              aria-label="Hiển thị mật khẩu"
            >
              <span>{{ passwordVisible ? "ẨN" : "HIỆN" }}</span>
            </button>
          </div>
          <div id="passErr" v-if="passErr" class="field-err show">
            [ERR_PASS]: Mật khẩu cần tối thiểu 6 ký tự.
          </div>
        </div>

        <!-- Submit Button -->
        <button
          type="submit"
          id="submitBtn"
          class="pos-btn pos-btn--neon"
          :disabled="busy"
        >
          <span id="submitBtnLabel">
            {{ busy ? "ĐANG XÁC THỰC TRẠM POS..." : "MỞ CA & ĐĂNG NHẬP POS →" }}
          </span>
        </button>
      </form>

      <!-- Quick Fill Demo Credential Box -->
      <div class="demo-strip">
        <div class="demo-strip-info">
          <b>TÀI KHOẢN DEMO // ADMIN_01 (CƯỜNG)</b>
          <span>cuong.admin@dopmart.vn / dopmart123</span>
        </div>
        <button type="button" class="act-btn" @click="fillDemo">
          Điền nhanh
        </button>
      </div>
    </div>
  </main>
  </div>

  <!-- Forgot Password Modal / Bottom Sheet -->
  <div
    :class="['pos-modal-backdrop', { open: resetModalOpen }]"
    id="resetModal"
    @click.self="closeResetModal"
  >
    <div class="pos-modal-box" ref="resetModalBox" popover="manual">
      <div class="pos-modal-head">
        <h3>KHOI_PHUC_MAT_KHAU</h3>
        <button type="button" class="act-btn" @click="closeResetModal">
          ✕
        </button>
      </div>
      <p
        style="
          margin: 0 0 12px;
          font-size: var(--fs-xs);
          color: var(--text-sub);
        "
      >
        Nhập email quản trị viên DOP Mart để nhận mã OTP cấp lại quyền truy cập
        trạm POS.
      </p>
      <form @submit.prevent="handleResetSubmit" id="resetForm">
        <div class="pos-field">
          <label for="resetEmail"><span>Email quản trị viên</span></label>
          <input
            type="email"
            id="resetEmail"
            class="pos-input pos-input--mono"
            style="padding-left: 12px"
            placeholder="cuong.admin@dopmart.vn"
            required
          />
        </div>
        <div class="pos-modal-foot">
          <button type="button" class="pos-btn" @click="closeResetModal">
            Đóng
          </button>
          <button
            type="submit"
            class="pos-btn pos-btn--neon"
            style="width: auto"
          >
            Gửi mã OTP
          </button>
        </div>
      </form>
    </div>
  </div>

  <!-- Toast -->
  <div :class="['pos-toast', { show: toastShow }]" id="posToast">
    {{ toastMsg }}
  </div>
</template>

<style scoped>
/* ================= LOGIN PAGE LAYOUT — No Sidebar/Header ================= */
.login-page {
  /* Ensure no sidebar/header space is reserved */
  width: 100%;
  min-height: 100vh;
  padding: 0;
  margin: 0;
  overflow-x: hidden;
  display: flex;
  flex-direction: column;
  background: var(--bg-auth, #0d1219);
}

/* Ensure inputs maintain their background style */
.login-page .pos-input {
  background: var(--bg-pos) !important;
  border: 1.5px solid var(--line-crisp) !important;
}

/* Ensure inputs keep their focus style */
.login-page .pos-input:focus {
  border-color: var(--neon) !important;
  background: var(--bg-pos) !important;
}

/* Auth shell for login form remains unchanged from original styles */

.mono {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-feature-settings: "tnum" 1;
}

.tag-pos {
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 800;
  padding: 2px 8px;
  border-radius: 5px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}

.tag-pos--neon {
  background: var(--neon-soft);
  color: var(--neon);
  border: 1px dashed var(--line-neon);
}

.tag-pos--sky {
  background: var(--sky-soft);
  color: var(--sky);
  border: 1px dashed rgba(56, 189, 248, 0.45);
}

.tag-pos--amber {
  background: var(--amber-soft);
  color: var(--amber);
  border: 1px dashed var(--line-amber);
}

.tag-pos--coral {
  background: var(--coral-soft);
  color: var(--coral);
  border: 1px dashed var(--line-coral);
}

/* ================= RECEIPT TICKET CARD ================= */
.receipt-ticket {
  background: rgba(16, 21, 29, 0.96);
  border-top: 2px dashed var(--line-neon);
  border-right: 2px dashed var(--line-neon);
  border-bottom: 2px dashed var(--line-neon);
  border-left: 4px solid var(--neon);
  border-radius: 11px;
  padding: 20px 22px;
  transition: border-color 0.16s ease, transform 0.16s ease;
  width: 100%;
  max-width: 460px; /* Adjusted from 480px */
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 14px; /* Adjusted from 16px */
}

.receipt-ticket--amber {
  border-top-color: var(--line-amber);
  border-right-color: var(--line-amber);
  border-bottom-color: var(--line-amber);
  border-left-color: var(--amber);
}

.receipt-ticket--coral {
  border-top-color: var(--line-coral);
  border-right-color: var(--line-coral);
  border-bottom-color: var(--line-coral);
  border-left-color: var(--coral);
}

/* ================= BRAND HERO ================= */
.receipt-brand-hero {
  background: var(--surface-elev);
  border: 1.5px dashed var(--line-neon);
  border-radius: 10px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  position: relative;
}

.receipt-brand-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.pos-brand {
  display: flex;
  align-items: center;
  gap: 11px;
  text-decoration: none;
}

.pos-brand-mark {
  width: 40px;
  height: 40px;
  border-radius: 9px;
  background: var(--neon);
  color: #07100a;
  font-family: var(--font-mono);
  font-weight: 800;
  font-size: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.pos-brand-text b {
  display: block;
  font-size: 17px;
  font-weight: 800;
  color: var(--text-ink);
  letter-spacing: 0.02em;
  line-height: 1.15;
}

.pos-brand-text small {
  display: block;
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  color: var(--text-dim);
  margin-top: 2px;
}

.slogan-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 11px;
  border-radius: 7px;
  background: rgba(74, 222, 128, 0.12);
  border: 1px dashed var(--line-neon);
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.06em;
  color: var(--neon);
}

.slogan-banner span.slogan-sub {
  color: var(--amber);
}

/* ================= LOGIN RECEIPT TICKET ================= */
.login-ticket-wrap {
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.login-ticket {
  width: 100%;
  max-width: 460px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* ================= PANEL HEAD ================= */
.panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1.5px dashed var(--line-crisp);
  flex-wrap: wrap;
}

.panel-head h2 {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--fs-lg);
  font-weight: 800;
  color: var(--text-ink);
  letter-spacing: 0.02em;
}

.panel-head p {
  margin: 2px 0 0;
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-dim);
}

/* ================= ALERT BANNER ================= */
.pos-alert-banner {
  display: none;
  padding: 11px 14px;
  border-radius: 9px;
  font-size: var(--fs-xs);
  font-weight: 600;
  line-height: 1.45;
}

.pos-alert-banner.show {
  display: block;
}

.pos-alert-banner--coral {
  background: rgba(255, 107, 87, 0.11);
  border-top: 1.5px dashed var(--line-coral);
  border-right: 1.5px dashed var(--line-coral);
  border-bottom: 1.5px dashed var(--line-coral);
  border-left: 4px solid var(--coral);
  color: var(--text-sub);
}

.pos-alert-banner--neon {
  background: rgba(74, 222, 128, 0.11);
  border-top: 1.5px dashed var(--line-neon);
  border-right: 1.5px dashed var(--line-neon);
  border-bottom: 1.5px dashed var(--line-neon);
  border-left: 4px solid var(--neon);
  color: var(--text-sub);
}

.pos-alert-banner b {
  display: block;
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  font-weight: 800;
  color: var(--text-ink);
  margin-bottom: 2px;
}

/* ================= FORM FIELDS ================= */
.pos-form {
  display: flex;
  flex-direction: column;
  gap: 12px; /* Adjusted from 14px */
}

.pos-field label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-sub);
  margin-bottom: 4px;
}

.pos-link-btn {
  border: none;
  background: transparent;
  padding: 0;
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  color: var(--neon);
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.pos-link-btn:hover,
.pos-link-btn:focus-visible {
  color: #6ee79b;
}

.pos-input-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.pos-input-icon {
  position: absolute;
  left: 12px;
  width: 16px;
  height: 16px;
  color: var(--text-dim);
  pointer-events: none;
}

.pos-input {
  width: 100%;
  height: 42px;
  background: var(--bg-pos);
  border: 1.5px solid var(--line-crisp);
  border-radius: 9px;
  padding: 0 12px 0 38px;
  color: var(--text-ink);
  font-family: var(--font-sans);
  font-size: var(--fs-sm);
  font-weight: 600;
  outline: 2px solid transparent;
  outline-offset: 2px;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.pos-input--mono {
  font-family: var(--font-mono);
}

.pos-input::placeholder {
  color: var(--text-dim);
  font-weight: 500;
}

.pos-input:focus {
  border-color: var(--neon);
  background: #0d1219;
}

.pos-input:focus-visible {
  outline: 2px solid var(--neon);
  outline-offset: 2px;
}

.pos-input-wrap:focus-within .pos-input-icon {
  color: var(--neon);
}

.pos-input.is-error {
  border-color: var(--coral);
}

.pos-eye-btn {
  position: absolute;
  right: 6px;
  height: 30px;
  padding: 0 9px;
  border-radius: 6px;
  border: 1px dashed var(--line-bright);
  background: var(--surface-pill);
  color: var(--text-sub);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.pos-eye-btn:hover {
  border-color: var(--neon);
  color: var(--neon);
}

.field-err {
  display: none;
  margin-top: 5px;
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  color: var(--coral);
}

.field-err.show {
  display: block;
}

/* ================= SHIFT SELECTOR ROW ================= */
.pos-row-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.pos-select {
  width: 100%;
  height: 40px;
  background: var(--bg-pos);
  border: 1.5px solid var(--line-crisp);
  border-radius: 9px;
  padding: 0 11px;
  color: var(--text-ink);
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  font-weight: 700;
  outline: none;
}

.pos-select:focus {
  border-color: var(--neon);
}

/* ================= CHECKBOX ================= */
.pos-check-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.pos-check {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-sub);
  user-select: none;
}

.pos-check input {
  width: 16px;
  height: 16px;
  accent-color: var(--neon);
  cursor: pointer;
}

/* ================= BUTTONS ================= */
.pos-btn {
  height: 42px;
  padding: 0 15px;
  border-radius: 9px;
  border: 1.5px solid var(--line-bright);
  border-top-style: dashed;
  border-right-style: dashed;
  border-bottom-style: dashed;
  background: var(--surface-elev);
  color: var(--text-ink);
  font-family: var(--font-sans);
  font-size: var(--fs-sm);
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: pointer;
  transition: transform 0.12s ease, border-color 0.14s ease, background-color 0.14s ease;
}

.pos-btn:hover:not(:disabled) {
  border-color: var(--neon);
  transform: translateY(-1px);
}

.pos-btn.pos-btn--neon {
  width: 100%;
  background-color: var(--neon) !important;
  color: #07100a !important;
  border-style: solid;
  border-color: var(--neon);
  font-weight: 800;
  letter-spacing: 0.01em;
}

.pos-btn.pos-btn--neon:hover:not(:disabled) {
  background-color: #6ee79b !important;
  border-color: #6ee79b;
}

.pos-btn:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.act-btn {
  padding: 6px 11px;
  border-radius: 7px;
  border: 1.5px dashed var(--line-bright);
  background: var(--surface-pill);
  color: var(--text-ink);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 800;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 0.14s ease, color 0.14s ease;
}

.act-btn:hover {
  border-color: var(--neon);
  color: var(--neon);
}

/* ================= DEMO CREDENTIAL RECEIPT STRIP ================= */
.demo-strip {
  background: var(--surface-elev);
  border: 1.5px dashed var(--line-amber);
  border-radius: 9px;
  padding: 11px 13px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.demo-strip-info {
  min-width: 0;
}

.demo-strip-info b {
  display: block;
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 800;
  color: var(--amber);
  margin-bottom: 2px;
}

.demo-strip-info span {
  display: block;
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-sub);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ================= MODAL / BOTTOM SHEET (FORGOT PASSWORD) ================= */
.pos-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: rgba(4, 6, 9, 0.86);
  display: none;
  align-items: center;
  justify-content: center;
  padding: 18px;
}

.pos-modal-backdrop.open {
  display: flex;
}

.pos-modal-box {
  width: 100%;
  max-width: 430px;
  background: var(--surface-pos);
  border-top: 2px dashed var(--line-neon);
  border-right: 2px dashed var(--line-neon);
  border-bottom: 2px dashed var(--line-neon);
  border-left: 4px solid var(--neon);
  border-radius: 12px;
  padding: 18px 20px;
}

.pos-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 10px;
  margin-bottom: 14px;
  border-bottom: 1.5px dashed var(--line-crisp);
}

.pos-modal-head h3 {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--fs-lg);
  font-weight: 800;
  color: var(--neon);
}

.pos-modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 16px;
}

/* ================= TOAST ================= */
.pos-toast {
  position: fixed;
  right: 20px;
  bottom: 20px;
  z-index: 80;
  background: var(--surface-elev);
  color: var(--neon);
  border-top: 1.5px dashed var(--line-neon);
  border-right: 1.5px dashed var(--line-neon);
  border-bottom: 1.5px dashed var(--line-neon);
  border-left: 4px solid var(--neon);
  border-radius: 9px;
  padding: 10px 14px;
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  font-weight: 800;
  transform: translateY(130%);
  opacity: 0;
  pointer-events: none;
  transition: transform 0.2s ease, opacity 0.2s ease;
}

.pos-toast.show {
  transform: translateY(0);
  opacity: 1;
}

/* ================= SHAKE ANIMATION ================= */
@keyframes receiptShake {
  10%,
  90% {
    transform: translate3d(-2px, 0, 0);
  }
  20%,
  80% {
    transform: translate3d(3px, 0, 0);
  }
  30%,
  50%,
  70% {
    transform: translate3d(-4px, 0, 0);
  }
  40%,
  60% {
    transform: translate3d(4px, 0, 0);
  }
}

.receipt-ticket.shake {
  animation: receiptShake 0.36s cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
}

/* ================= RESPONSIVE BREAKPOINTS ================= */
@media (max-width: 860px) {
  .pos-auth-shell {
    padding: calc(16px + var(--safe-top)) 14px calc(20px + var(--safe-bottom));
  }
  .receipt-ticket {
    padding: 18px 16px;
  }
  .pos-modal-backdrop {
    align-items: flex-end;
    padding: 0;
  }
  .pos-modal-box {
    max-width: 100%;
    border-left-width: 1.5px;
    border-left-style: dashed;
    border-top: 3.5px solid var(--neon);
    border-radius: 16px 16px 0 0;
    padding-bottom: calc(18px + var(--safe-bottom));
  }
  .pos-toast {
    left: 14px;
    right: 14px;
    bottom: calc(16px + var(--safe-bottom));
    text-align: center;
  }
}

@media (max-width: 480px) {
  .pos-row-2 {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.08s !important;
    animation-delay: 0s !important;
    transition-duration: 0.08s !important;
    transition-delay: 0s !important;
  }
}

/* ================= UTILITIES ================= */
.pos-skeleton {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 0;
}
.skeleton-line {
  height: 10px;
  border-radius: 5px;
  background: var(--surface-elev);
  border: 1px dashed var(--line-bright);
}
.skeleton-block {
  border-radius: 10px;
  background: var(--surface-elev);
  border: 1px dashed var(--line-bright);
}
</style>
