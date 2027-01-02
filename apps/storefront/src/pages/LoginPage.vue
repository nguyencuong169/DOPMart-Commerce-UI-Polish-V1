<script setup lang="ts">
import BreadcrumbTrail from "../components/common/BreadcrumbTrail.vue";
import DopFormField from "../components/common/DopFormField.vue";
import DopPasswordField from "../components/common/DopPasswordField.vue";
import AuthSubmitButton from "../components/common/AuthSubmitButton.vue";
import { useAuthMotion } from "../composables/useAuthMotion";
import { useFieldValidation } from "../composables/useFieldValidation";
import {
  authFields,
  authFieldError,
  type AuthField,
} from "../utils/authValidation";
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
import {
  readGuestAttempt,
  readGuestHandoff,
  saveGuestHandoff,
  readSharedGuestCheckout,
} from "../utils/guestCheckout";
import { readGuestCart, readGuestClaim, readGuestTransfer } from "../utils/guestCart";
import {
  Eye,
  EyeOff,
  ShoppingBasket,
  UsersRound,
  Store,
  Sparkles,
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
const { authMain, passkeyRow, entering, switching, finishMotion, onFocus, preserveTyping } = useAuthMotion(isReg);
const fieldValues = { name, contact, password };
const fieldIds: Record<AuthField, string> = {
  name: "auth-name",
  contact: "auth-contact",
  password: "auth-pass",
};
const validation = useFieldValidation(
  authFields,
  (field) => authFieldError(field, fieldValues[field].value, isReg.value),
  (field) => document.getElementById(fieldIds[field]),
);
const fieldErrors = validation.errors;
const clearFieldErrors = validation.reset;
type PasswordPhase =
  "idle" | "submitting" | "created" | "retry" | "recovery" | "success" | "redirecting";
type PasskeyPhase =
  "idle" | "preparing" | "waiting" | "checking" | "retry" | "success" | "redirecting";
const passwordPhase = ref<PasswordPhase>("idle");
const passkeyPhase = ref<PasskeyPhase>("idle");
const passkeyMessage = ref("");
const passkeyMessageTone = ref<"neutral" | "error" | "warning">("neutral");
const failureTone = ref<"error" | "success" | "warning">("error");
const credentialFailure = ref(false);
const submitLatch = ref(false);
const uiLocked = computed(() => customer.busy.value || submitLatch.value);
const passwordButtonLabel = computed(() => {
  switch (passwordPhase.value) {
    case "submitting":
      return isReg.value ? "Đang tạo tài khoản…" : "Đang đăng nhập…";
    case "created":
      return "Đã tạo · Đang đăng nhập…";
    case "success":
      return isReg.value ? "Hoàn tất" : "Đã đăng nhập";
    case "redirecting":
      return redirectDestinationLabel.value;
    case "retry":
      return "Thử lại";
    case "recovery":
      return "Thử đăng nhập";
    default:
      return isReg.value ? "Tạo tài khoản" : "Đăng nhập";
  }
});
const passkeyButtonLabel = computed(
  () =>
    ({
      idle: "Đăng nhập bằng Passkey",
      preparing: "Đang chuẩn bị Passkey…",
      waiting: "Xác thực trên thiết bị…",
      checking: "Đang kiểm tra Passkey…",
      retry: "Thử lại Passkey",
      success: "Đã đăng nhập",
      redirecting: redirectDestinationLabel.value,
    })[passkeyPhase.value],
);
const passwordSucceeded = computed(
  () =>
    passwordPhase.value === "success" || passwordPhase.value === "redirecting",
);
const passkeySucceeded = computed(
  () =>
    passkeyPhase.value === "success" || passkeyPhase.value === "redirecting",
);
const liveStatus = computed(() =>
  passkeyPhase.value === "preparing" ||
  passkeyPhase.value === "waiting" ||
  passkeyPhase.value === "checking" ||
  passkeySucceeded.value
    ? passkeyButtonLabel.value
    : passwordPhase.value === "submitting" ||
        passwordPhase.value === "created" ||
        passwordSucceeded.value
      ? passwordButtonLabel.value
      : "",
);
function resetAuthPresentation() {
  actualRedirectPath.value = null;
  passwordPhase.value = "idle";
  passkeyPhase.value = "idle";
  failureTone.value = "error";
  passkeyMessage.value = "";
  credentialFailure.value = false;
}
function fieldChanged(field: AuthField) {
  // Vue v-model updates in the input event; defer the validation read to that update.
  void nextTick(() => {
    validation.change(field);
    if (
      credentialFailure.value &&
      (field === "contact" || field === "password")
    ) {
      credentialFailure.value = false;
      if (field === "contact") validation.change("password");
    }
    if (
      passwordPhase.value === "retry" ||
      (passwordPhase.value === "recovery" && field === "contact")
    ) {
      passwordPhase.value = "idle";
      failure.value = "";
    }
  });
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
      resetAuthPresentation();
      clearFieldErrors();
    }
  },
);
const router = useRouter();
const redirectPath = computed(() =>
  isSafeJourneyRedirect(route.query.redirect, !v2) ? route.query.redirect : null,
);
// Classify only the already allowlisted internal path; keep the original query and
// fragment for the eventual navigation.
const destinationPathname = computed(() => redirectPath.value?.split(/[?#]/, 1)[0] ?? "");
const purchaseLogin = computed(() => v2 ? redirectPath.value === "/checkout" : destinationPathname.value === "/checkout");
const walletLogin = computed(() => !v2 && destinationPathname.value === "/account/prepaid");
const actualRedirectPath = ref<string|null>(null);
const redirectDestinationLabel=computed(()=>{
  const path=actualRedirectPath.value ?? redirectPath.value ?? '';
  if(/^\/checkout(?:[?#]|$)/.test(path))return 'Đang chuyển đến thanh toán…';
  if(/^\/deals(?:[?#]|$)/.test(path))return 'Đang chuyển đến ưu đãi…';
  if(/^\/(?:prepaid|account\/prepaid)(?:[?#]|$)/.test(path))return 'Đang chuyển đến thẻ trả trước…';
  if(/^\/rao-vat(?:[?#]|$)/.test(path))return 'Đang chuyển đến bảng tin…';
  if(/^\/cart(?:[?#]|$)/.test(path))return 'Đang chuyển đến giỏ hàng…';
  if(!v2 && /^\/(?:partner-stores|community)(?:[?#]|$)/.test(path))return 'Đang chuyển đến gian hàng…';
  if(!v2 && /^\/(?:orders|group-orders|group-order\/[^/?#]+)(?:[?#]|$)/.test(path))return 'Đang chuyển đến đơn hàng…';
  if(/^\/products(?:[?#]|$)/.test(path)||(!v2 && /^\/product(?:[?#]|$)/.test(path)))return 'Đang chuyển đến sản phẩm…';
  return 'Đang chuyển đến tài khoản…';
});

const prepaidLogin = computed(
  () =>
    (!v2 && (walletLogin.value || destinationPathname.value === "/prepaid")) ||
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
    return `Sau khi ${
      isReg.value ? "tạo tài khoản" : "đăng nhập"
    }, bạn sẽ quay lại trang thẻ trả trước.`;
  if (wishlistLogin.value)
    return `${action} để lưu món yêu thích, sau đó quay lại trang đang xem.`;
  if (voucherLogin.value)
    return `${action} để lưu mã ưu đãi, sau đó quay lại mục Mã ưu đãi.`;
  if (redirectPath.value) return `${action} để tiếp tục trải nghiệm DOP Mart.`;
  return isReg.value
    ? "Tham gia DOP Mart ngay hôm nay."
    : "Chào mừng trở lại DOP Mart!";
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
async function completeAuthentication(stage?: { password: string } | null) {
  const loginSession = customer.sessionRevision();
  if (!v2) {
    // An accepted login and an unavailable profile are different outcomes.
    // Reuse the session restore path (including owner/revision guards and retry).
    if (
      !(await customer.restoreSession()) ||
      !customer.connected.value ||
      customer.sessionRevision() !== loginSession
    ) {
      throw Object.assign(Error("Session unavailable"), { status: 401 });
    }
    if (!customer.profileReady.value) {
      actions.showToast(
        "Đã đăng nhập. Chưa tải được hồ sơ; hệ thống sẽ thử lại.",
        "info",
      );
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
  const guestRecovery = Boolean(
    readGuestAttempt(sessionStorage) ||
    readGuestHandoff(sessionStorage) ||
    readGuestTransfer(sessionStorage) ||
    (!v2 && readSharedGuestCheckout(localStorage)),
  );
  // A cart read can fail independently of authentication. Only a purchase
  // journey or a pending guest transfer needs a cart-review diversion.
  const hadGuestWork = !v2 && Boolean(
    readGuestCart(localStorage).length || readGuestClaim(localStorage),
  );
  const results = await Promise.allSettled([
    claimGuestCart(purchaseLogin.value),
    reloadRemoteWishlist(),
  ]);
  if (
    !v2 &&
    (!customer.connected.value || customer.sessionRevision() !== loginSession)
  ) {
    throw Object.assign(Error("Session unavailable"), { status: 401 });
  }
  const cartSyncFailed = results[0].status === "rejected" || results[0].value === false;
  const requiresCartReview = !prepaidLogin.value && cartSyncFailed && (
    v2 || purchaseLogin.value || destinationPathname.value === "/cart" ||
    hadGuestWork || Boolean(readGuestCart(localStorage).length || readGuestClaim(localStorage))
  );
  if (
    !v2 &&
    cartSyncFailed &&
    readGuestCart(localStorage).length &&
    !readGuestAttempt(sessionStorage) &&
    !readGuestHandoff(sessionStorage) &&
    !readGuestTransfer(sessionStorage)
  ) {
    // A failure before the first transfer write still leaves a guest basket to review.
    try {
      saveGuestHandoff(sessionStorage, {
        kind: "review",
        message:
          "Giỏ khách chưa chuyển được. Hãy kiểm tra rồi chuyển vào giỏ tài khoản.",
        deferred: true,
      });
    } catch {
      // A storage failure must not relabel a successful authentication.
      actions.showToast(
        "Đã đăng nhập nhưng chưa lưu được trạng thái giỏ khách.",
        "info",
      );
    }
  }
  if (results.some((x) => x.status === "rejected"))
    actions.showToast(
      "Đã đăng nhập; một số dữ liệu mua sắm chưa đồng bộ được. Vui lòng kiểm tra giỏ hàng.",
    );
  if (!v2) {
    actualRedirectPath.value = guestRecovery && (!redirectPath.value || purchaseLogin.value)
      ? (redirectPath.value || '/checkout')
      : !guestRecovery && requiresCartReview ? '/cart' : null;
    // A checkmark is shown only after the session and guest handoff have been confirmed.
    if (disposedPasskey || !["login", "register"].includes(String(route.name)))
      return;
    if (passkeyBusy.value) passkeyPhase.value = "success";
    else passwordPhase.value = "success";
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      await new Promise<void>((resolve) => window.setTimeout(resolve, 200));
    if (disposedPasskey || !["login", "register"].includes(String(route.name)))
      return;
    if (
      !customer.connected.value ||
      customer.sessionRevision() !== loginSession
    )
      throw Object.assign(Error("Session unavailable"), { status: 401 });
  }
  if (!v2) {
    if (passkeyBusy.value) passkeyPhase.value = "redirecting";
    else passwordPhase.value = "redirecting";
    await nextTick();
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      await new Promise<void>(resolve=>window.setTimeout(resolve,100));
    if (disposedPasskey || !["login","register"].includes(String(route.name))) return;
    if (!customer.connected.value || customer.sessionRevision() !== loginSession)
      throw Object.assign(Error("Session unavailable"),{status:401});
  }
  if (stage) stage.password = "";
  else password.value = "";
  if (guestRecovery) {
    // Respect a deliberately requested Gift/wishlist/other journey. The
    // guest cart is still held; a later checkout opens the recovery panel.
    actions.showToast(
      "Đơn hoặc giỏ khách trước cần kiểm tra. Giỏ tài khoản chưa nhận các món này.",
      "info",
    );
    if (!v2 && purchaseLogin.value && redirectPath.value)
      void router.replace(redirectPath.value);
    else if (!redirectPath.value || purchaseLogin.value)
      void router.replace({ name: "checkout" });
    else finishLogin();
    return;
  }
  if (requiresCartReview) {
    actions.showToast(
      "Vui lòng kiểm tra giỏ hàng sau khi đồng bộ trước khi đặt hàng.",
    );
    void router.replace({ name: "cart" });
    return;
  }
  finishLogin();
}
const supportsPasskey = !v2 && typeof window !== "undefined" && window.isSecureContext &&
  !!window.PublicKeyCredential && typeof navigator.credentials?.get === "function";
const reservePasskey = ref(supportsPasskey),
  passkeyEnabled = ref(false),
  passkeyBusy = ref(false);
let methodsSettled = false;
function releasePasskeySpace() {
  if (methodsSettled) reservePasskey.value = false;
}
let disposedPasskey = false,
  cancelPasskey: (() => void) | undefined;
onBeforeUnmount(() => {
  disposedPasskey = true;
  cancelPasskey?.();
});
onMounted(async () => {
  if (v2 || !window.isSecureContext) return;
  try {
    const methods = await customer.request<{
      passkey: boolean;
      origin: string | null;
    }>("/customer/auth-methods");
    if (!disposedPasskey)
      passkeyEnabled.value =
        methods?.passkey === true &&
        methods.origin === window.location.origin &&
        supportsPasskey;
  } catch {
    /* password remains available */
  } finally {
    if (!disposedPasskey) {
      methodsSettled = true;
      // A negative reply must not move an action out from under the pointer.
      if (!authMain.value?.querySelector(".v1-login-actions :is(button,a):is(:hover,:active)"))
        releasePasskeySpace();
    }
  }
});
async function loginWithPasskey() {
  if (v2 || !passkeyEnabled.value || uiLocked.value) return;
  customer.busy.value = true;
  passkeyBusy.value = true;
  passwordPhase.value = "idle";
  passkeyPhase.value = "preparing";
  passkeyMessage.value = "";
  credentialFailure.value = false;
  failure.value = "";
  clearFieldErrors();
  const revision = customer.sessionRevision(),
    stored = localStorage.getItem("dop_customer_access_token");
  try {
    const { startAuthentication, WebAuthnAbortService } =
      await import("@simplewebauthn/browser");
    cancelPasskey = () => WebAuthnAbortService.cancelCeremony();
    const start = await customer.request<{
      requestId: string;
      options: Parameters<typeof startAuthentication>[0]["optionsJSON"];
    }>("/customer/auth-methods/passkeys/login/options", "POST");
    if (disposedPasskey || route.name !== "login") return;
    passkeyPhase.value = "waiting";
    const response = await startAuthentication({ optionsJSON: start.options });
    if (
      disposedPasskey ||
      route.name !== "login" ||
      customer.sessionRevision() !== revision ||
      localStorage.getItem("dop_customer_access_token") !== stored
    )
      return;
    passkeyPhase.value = "checking";
    const result = await customer.request<{ token: string }>(
      "/customer/auth-methods/passkeys/login/verify",
      "POST",
      { requestId: start.requestId, response },
    );
    if (
      disposedPasskey ||
      route.name !== "login" ||
      customer.sessionRevision() !== revision ||
      localStorage.getItem("dop_customer_access_token") !== stored
    )
      return;
    customer.acceptSession(result.token);
    await completeAuthentication();
  } catch (error) {
    if (disposedPasskey) return;
    const code = error as { name?: string; status?: number };
    const cancelled =
      code.name === "NotAllowedError" || code.name === "AbortError";
    passkeyMessageTone.value = cancelled ? "neutral"
      : code.status === 429 || (passkeyPhase.value === "checking" && (!code.status || code.status >= 500))
        ? "warning" : "error";
    passkeyMessage.value = cancelled
      ? "Đã đóng xác thực Passkey. Bạn có thể tiếp tục bằng mật khẩu."
      : code.status === 429
        ? "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút."
        : passkeyPhase.value === "checking" &&
            (!code.status || code.status >= 500)
          ? "Chưa xác nhận được kết quả Passkey. Kiểm tra kết nối rồi thử lại."
          : "Chưa xác thực được Passkey. Thử lại hoặc đăng nhập bằng mật khẩu.";
    passkeyPhase.value = "retry";
  } finally {
    if (["preparing", "waiting", "checking"].includes(passkeyPhase.value))
      passkeyPhase.value = "idle";
    cancelPasskey = undefined;
    passkeyBusy.value = false;
    customer.busy.value = false;
  }
}
async function submit(eventOrMode?: Event | AuthMode) {
  const stage =
    typeof eventOrMode === "string" ? stageForms[eventOrMode] : null;
  const register = stage ? eventOrMode === "signup" : isReg.value;
  if(stage && uiLocked.value)return;
  if (!stage) {
    if (uiLocked.value) return;
    if (register && passwordPhase.value === "recovery") {
      await replaceAuthMode(false);
      return;
    }
    // Lock synchronously before await/validation; repeated Enter cannot race the request.
    submitLatch.value = true;
    actualRedirectPath.value = null;
  }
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
  if (!stage) {
    failureTone.value = "error";
    passkeyMessage.value = "";
    passkeyPhase.value = "idle";
  }
  const emailText = form.contact.trim();
  const minPass = register ? 12 : 6;
  if (!stage) {
    // An intentional retry may submit the same valid syntax again; field-server
    // errors remain on edit/blur until a retry or corrected value.
    if (credentialFailure.value) {
      credentialFailure.value = false;
      validation.change("password");
    }
    try {
      if (
        !(await validation.validateAll(
          register ? authFields : ["contact", "password"],
        ))
      )
        return;
      if (
        disposedPasskey ||
        !["login", "register"].includes(String(route.name)) ||
        customer.busy.value
      )
        return;
      customer.busy.value = true;
      passwordPhase.value = "submitting";
    } finally {
      submitLatch.value = false;
    }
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
  if (stage) {
    if (customer.busy.value) return;
    customer.busy.value = true;
  }
  let registrationConfirmed = false;
  let loginAccepted = false;
  let pendingFieldFocus: AuthField | undefined;
  try {
    // V1 distinguishes a confirmed account creation from the subsequent
    // sign-in. A lost sign-in response must never send the registration again.
    if (!v2 && register) {
      await customer.register(
        form.contact.trim(),
        form.password,
        form.name.trim(),
      );
      registrationConfirmed = true;
      passwordPhase.value = "created";
    }
    await customer.login(
      form.contact.trim(),
      form.password,
      v2 && register ? form.name.trim() : undefined,
    );
    loginAccepted = true;
    await completeAuthentication(stage);
  } catch (error) {
    const status = (error as { status?: number })?.status;
    if (!v2 && registrationConfirmed) {
      const message =
        status === 429
          ? "Đã tạo tài khoản. Vui lòng đăng nhập lại sau ít phút."
          : "Đã tạo tài khoản. Chưa hoàn tất đăng nhập; vui lòng đăng nhập lại.";
      if (
        route.name === "register" ||
        (route.name === "login" && route.query.mode === "register")
      ) {
        await replaceAuthMode(false, message);
        failureTone.value = "success";
      } else {
        // Do not pull the customer back to auth if they left while waiting.
        actions.showToast(message, "info");
      }
      return;
    }
    if (!v2 && status === 429) {
      passwordPhase.value = "retry";
      failureTone.value = "warning";
      setFailure("Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.");
    } else if (!v2 && register && status === 409) {
      passwordPhase.value = "recovery";
      validation.setServerError(
        "contact",
        "Email đã được đăng ký. Hãy đăng nhập.",
      );
      pendingFieldFocus = "contact";
    } else if (!v2 && (!status || status >= 500)) {
      passwordPhase.value = register ? "recovery" : "retry";
      failureTone.value = "warning";
      setFailure(
        register
          ? "Chưa xác nhận được tài khoản. Kiểm tra kết nối và thử đăng nhập trước khi tạo lại."
          : "Chưa xác nhận được đăng nhập. Kiểm tra kết nối và thử lại.",
      );
    } else if (!v2 && !register && loginAccepted) {
      passwordPhase.value = "retry";
      setFailure("Phiên đăng nhập chưa khả dụng. Vui lòng đăng nhập lại.");
    } else if (!v2 && !register && status === 401) {
      passwordPhase.value = "retry";
      credentialFailure.value = true;
      validation.setServerError(
        "password",
        "Email hoặc mật khẩu không chính xác.",
      );
      pendingFieldFocus = "password";
    } else {
      if (!v2) passwordPhase.value = "retry";
      setFailure(
        register
          ? "Không thể tạo tài khoản. Kiểm tra email hoặc thử đăng nhập nếu đã có tài khoản."
          : "Email hoặc mật khẩu không chính xác. Vui lòng thử lại.",
      );
    }
  } finally {
    customer.busy.value = false;
    if (pendingFieldFocus) await validation.focus(pendingFieldFocus);
  }
}
async function replaceAuthMode(register: boolean, message = "") {
  releasePasskeySpace();
  isReg.value = register;
  resetAuthPresentation();
  failure.value = message;
  clearFieldErrors();
  password.value = "";
  visible.value = false;
  const nextQuery = { ...route.query };
  delete nextQuery.mode;
  await router.replace({
    name: register ? "register" : "login",
    query: nextQuery,
  });
  await nextTick();
  // Navigation can finish after the customer has already entered a field.
  if (!v2 && isReg.value === register && !authMain.value?.querySelector("input:focus"))
    authMain.value?.querySelector<HTMLElement>("#v1-auth-heading")?.focus({ preventScroll: true });
}
function changeMode(register = !isReg.value) {
  if (register === isReg.value || uiLocked.value) return;
  // Defer blur until the click lands. Its validation must run before the
  // mode reset, not after a heading focus in the newly selected form.
  const field = document.activeElement;
  if (field instanceof HTMLInputElement && authMain.value?.contains(field)) field.blur();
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
                <EyeOff v-if="stageForms[mode.key].visible" :size="18" aria-hidden="true" /><Eye
                  v-else
                  :size="18"
                  aria-hidden="true"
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
        <AuthSubmitButton class="v2-auth-submit" :mode="mode.register?'register':'login'"
          :state="customer.busy.value?'submitting':'idle'"
          :label-override="customer.busy.value?'Đang xử lý…':undefined" :disabled="uiLocked" />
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
      <span class="v1-auth-live-status" role="status" aria-live="polite">{{
        liveStatus
      }}</span>
      <div
        class="login-shell-card purchase-panel"
        :class="{ 'v1-store-facade': !v2 }"
      >
        <div class="login-grid" :class="{ 'v1-store-body': !v2, 'is-entering': entering }">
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
            <ul
              class="v1-showcase-grid"
              aria-label="Tiện ích DOP Mart"
              role="list"
            >
              <li class="v1-showcase-pill">
                <span class="v1-showcase-icon"
                  ><ShoppingBasket :size="22" aria-hidden="true"
                /></span>
                <strong>Món ngon giờ nghỉ</strong>
              </li>
              <li class="v1-showcase-pill">
                <span class="v1-showcase-icon"
                  ><UsersRound :size="22" aria-hidden="true"
                /></span>
                <strong>Đặt nhóm, giao tận bàn</strong>
              </li>
              <li class="v1-showcase-pill">
                <span class="v1-showcase-icon"
                  ><Store :size="22" aria-hidden="true"
                /></span>
                <strong>Gian hàng &amp; rao vặt</strong>
              </li>
              <li class="v1-showcase-pill">
                <span class="v1-showcase-icon"
                  ><Sparkles :size="22" aria-hidden="true"
                /></span>
                <strong>Đơn hàng &amp; ưu đãi</strong>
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
              @submit.capture="finishMotion"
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
                  aria-label="Small Money. Big Happiness."
                >
                  <span class="v1-cutout-word v1-cutout-light"
                    >Small Money.</span
                  >
                  <span class="v1-cutout-sep" aria-hidden="true">✦</span>
                  <span class="v1-cutout-word v1-cutout-gold"
                    >Big Happiness.</span
                  >
                </div>
                <p v-else class="login-brand-tagline">
                  Small Money. Big Happiness.
                </p>
              </div>
              <div
                ref="authMain"
                class="v1-login-main"
                :class="{ 'has-redirect': redirectPath, 'is-switching': switching }"
                @animationend.self="entering = false"
                @animationcancel.self="entering = false"
                @pointerdown.left="preserveTyping"
                @focusin="onFocus"
                @input="(switching || entering) && finishMotion()"
              >
                <h1
                  id="v1-auth-heading"
                  tabindex="-1"
                  class="commerce-page-title"
                >
                  {{ isReg ? "Tạo tài khoản" : "Đăng nhập" }}
                </h1>
                <p class="login-description">
                  <span :class="{ 'v1-auth-generic-description': !redirectPath }">{{ v1Description }}</span>
                </p>
                <div v-if="isReg || switching" class="v1-name-row" :inert="!isReg">
                  <DopFormField
                    id="auth-name"
                    label="Họ và tên"
                    class="v1-field-group"
                    label-class="commerce-auth-field"
                    control-class="v1-input-wrap"
                    :error="fieldErrors.name"
                    :state="customer.busy.value ? 'disabled' : 'idle'"
                  >
                    <template #default="{ attrs }">
                      <input
                        v-bind="attrs"
                        v-model="name"
                        class="login-input"
                        placeholder="Nguyễn Văn A"
                        :disabled="!isReg || customer.busy.value"
                        autocomplete="name"
                        maxlength="200"
                        required
                        enterkeyhint="next"
                        @blur="validation.blur('name')"
                        @input="fieldChanged('name')"
                        @keydown.enter="advanceField($event, 'name', 'contact')"
                      />
                    </template>
                  </DopFormField>
                </div>
                <div class="v1-login-fields">
                  <DopFormField
                    id="auth-contact"
                    label="Email"
                    class="v1-field-group"
                    label-class="commerce-auth-field"
                    control-class="v1-input-wrap"
                    :error="fieldErrors.contact"
                    :described-by="
                      credentialFailure ? 'auth-pass-error' : undefined
                    "
                    :state="customer.busy.value ? 'disabled' : 'idle'"
                  >
                    <template #default="{ attrs }">
                      <input
                        v-bind="attrs"
                        v-model="contact"
                        class="login-input"
                        placeholder="ten@congty.vn"
                        :disabled="customer.busy.value"
                        type="email"
                        :autocomplete="isReg ? 'email' : 'username webauthn'"
                        maxlength="254"
                        required
                        inputmode="email"
                        autocapitalize="none"
                        spellcheck="false"
                        enterkeyhint="next"
                        @blur="validation.blur('contact')"
                        @input="fieldChanged('contact')"
                        @keydown.enter="
                          advanceField($event, 'contact', 'password')
                        "
                      />
                    </template>
                  </DopFormField>
                  <DopPasswordField
                    id="auth-pass"
                    v-model="password"
                    v-model:visible="visible"
                    class="v1-field-group"
                    label-class="commerce-auth-field"
                    control-class="login-input-wrap v1-input-wrap v1-input-wrap-pass"
                    input-class="login-input"
                    eye-class="login-eye-btn"
                    :feedback-class="isReg ? 'v1-pass-hint-row' : undefined"
                    :mode="isReg ? 'new' : 'current'"
                    :minimum="isReg ? 12 : 6"
                    :placeholder="isReg ? undefined : 'Nhập mật khẩu của bạn'"
                    :error="fieldErrors.password"
                    hint-id="register-password-requirement"
                    :disabled="customer.busy.value"
                    @blur="validation.blur('password')"
                    @input="fieldChanged('password')"
                  />
                </div>
                <div class="v1-login-actions" @pointerleave="releasePasskeySpace">
                  <AuthSubmitButton
                    class="btn-pill-primary commerce-auth-submit"
                    :mode="isReg?'register':'login'" :state="passwordPhase"
                    :redirect-label="redirectDestinationLabel" :label-override="passwordButtonLabel"
                    :disabled="uiLocked"
                    :described-by="
                      failure || passwordSucceeded
                        ? 'v1-auth-action-message'
                        : undefined
                    "
                  />
                  <p
                    v-if="failure || passwordSucceeded"
                    id="v1-auth-action-message"
                    class="commerce-auth-error dop-action-status"
                    :data-tone="
                      passwordSucceeded ? 'success' : failureTone
                    "
                    :role="
                      !passwordSucceeded && failureTone !== 'success'
                        ? 'alert'
                        : 'status'
                    "
                  >
                    {{
                      passwordSucceeded
                        ? redirectDestinationLabel
                        : failure
                    }}
                  </p>
                  <div
                    v-if="(reservePasskey || passkeyEnabled) && (!isReg || switching)"
                    class="v1-passkey-slot"
                    :inert="isReg"
                  >
                    <div v-if="passkeyEnabled" ref="passkeyRow" class="v1-passkey-row">
                      <div class="v1-passkey-divider" aria-hidden="true">
                        hoặc
                      </div>
                      <AuthSubmitButton
                        class="purchase-btn purchase-btn-outline v1-passkey-submit"
                        mode="passkey" :state="passkeyPhase==='preparing'?'submitting':passkeyPhase"
                        :redirect-label="redirectDestinationLabel" :label-override="passkeyButtonLabel"
                        :disabled="isReg || uiLocked"
                        :described-by="
                          passkeyMessage ||
                          passkeyPhase === 'waiting' ||
                          passkeySucceeded
                            ? 'v1-passkey-message'
                            : undefined
                        "
                        @click="finishMotion(); loginWithPasskey()"
                      />
                      <p
                        v-if="
                          passkeyMessage ||
                          passkeyPhase === 'waiting' ||
                          passkeySucceeded
                        "
                        id="v1-passkey-message"
                        class="dop-action-status"
                        :data-tone="
                          passkeySucceeded
                            ? 'success'
                            : passkeyPhase === 'waiting'
                              ? 'info'
                              : passkeyMessageTone
                        "
                        :role="
                          passkeyMessageTone !== 'neutral' &&
                          passkeyPhase === 'retry'
                            ? 'alert'
                            : 'status'
                        "
                      >
                        {{
                          passkeySucceeded
                            ? redirectDestinationLabel
                            : passkeyPhase === "waiting"
                              ? "Tiếp tục trên cửa sổ xác thực của thiết bị."
                              : passkeyMessage
                        }}
                      </p>
                    </div>
                  </div>
                  <div v-if="!v2" class="register-callout-box">
                    <span>{{
                      isReg ? "Đã có tài khoản?" : "Chưa có tài khoản?"
                    }}</span><button
                      type="button"
                      class="acc-action-link"
                      :disabled="uiLocked"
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
                    :to="walletLogin ? '/prepaid' : redirectPath"
                    class="commerce234-login-back purchase-text-link"
                    >Quay lại thẻ trả trước</RouterLink
                  ><RouterLink
                    v-else-if="
                      redirectPath && /^\/rao-vat(?:[?#]|$)/.test(redirectPath)
                    "
                    :to="redirectPath"
                    class="commerce234-login-back purchase-text-link"
                    >Quay lại bảng tin</RouterLink
                  ><RouterLink
                    v-else-if="
                      redirectPath &&
                      /^\/(?:partner-stores|community)(?:[?#]|$)/.test(
                        redirectPath,
                      )
                    "
                    :to="redirectPath"
                    class="commerce234-login-back purchase-text-link"
                    >Quay lại gian hàng</RouterLink
                  >
                </div>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  </main>
</template>
