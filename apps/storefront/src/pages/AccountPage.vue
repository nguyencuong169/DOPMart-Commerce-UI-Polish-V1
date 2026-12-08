<script setup lang="ts">
import DopSelect from "../components/common/DopSelect.vue";
import EmptyState from "../components/common/EmptyState.vue";
import CommercePageHeading from "../components/common/CommercePageHeading.vue";
import * as customer from "../services/customer";
import {
  clearRemoteCart,
  actions,
  reloadRemoteWishlist,
} from "../runtime/storefront";
import { computed, ref, reactive, watch, onMounted } from "vue";
import { RouterLink, useRouter } from "vue-router";
import {
  ArrowRight,
  ChevronRight,
  Package,
  Heart,
  MapPin,
  UserRound,
  LogOut,
  ShoppingBag,
  Plus,
  Banknote,
  Bell,
  Search,
  Check,
  Ticket,
  RefreshCw,
} from "@lucide/vue";
import { auth } from "../stores/auth";
import {
  orderState,
  loadOrders,
  ordersLoading,
  ordersError,
} from "../stores/orders";
import { commerce } from "../stores/commerce";
import {
  products,
  loading as catalogLoading,
  initialLoading,
  hasCatalogSnapshot,
  error as catalogError,
  loadProducts,
  normalizeSearch,
} from "../stores/catalog";
import { validateDelivery } from "../utils/checkoutValidation";
import { formatMoney } from "../utils/formatMoney";
import { createId } from "../utils/createId";
import type { Address } from "../types";
import ProductGrid from "../components/ProductGrid.vue";
import { discovery, clearViewed, clearDiscovery } from "../stores/discovery";
import { recommendations, resolveRecent } from "../utils/recommendations";
import DiscoveryShelf from "../components/common/DiscoveryShelf.vue";
import CustomerNav from "../components/common/CustomerNav.vue";
import ProductCard from "../components/ProductCard.vue";
import OrderTracking from "../components/common/OrderTracking.vue";
import { isActiveOrder } from "../utils/customerOrders";
import {
  filterWishProducts,
  planWishlistSelection,
  type WishlistFilter,
} from "../utils/wishlistSelection";
import { dealsState } from "../stores/deals";
import { checkoutDraft } from "../stores/checkoutDraft";
const router = useRouter();
const isSignedIn = computed(() => customer.remote ? customer.connected.value : auth.signedIn);
import snackArtwork from "../assets/banner/compact/premium-snack-mobile.webp";
const titles: Record<string, string> = {
  overview: "Tài khoản của tôi",
  wishlist: "Sản phẩm yêu thích",
  vouchers: "Ưu đãi đã lưu",
  addresses: "Sổ địa chỉ",
  profile: "Thông tin cá nhân",
  payments: "Phương thức thanh toán",
  settings: "Cài đặt tài khoản",
  notifications: "Thông báo",
};
const tab = computed(() =>
  Object.prototype.hasOwnProperty.call(titles, auth.tab) &&
  (!customer.remote || !["settings", "notifications"].includes(auth.tab))
    ? auth.tab
    : "overview",
);
const wishes = computed(() =>
  products.filter((p) => commerce.wishlist.includes(p.id)),
);
const search = ref(""),
  sort = ref("saved"),
  wishFilter = ref<WishlistFilter>("all");
const wishFilters: [WishlistFilter, string][] = [
  ["all", "Tất cả"],
  ["available", "Có thể mua"],
  ["sale", "Đang giảm giá"],
];
const selecting = ref(false),
  selectedIds = ref<string[]>([]),
  bulkBusy = ref(false),
  bulkMessage = ref(""),
  wishLoading = ref(false),
  wishError = ref("");
const selectedPlan = computed(() =>
  planWishlistSelection(selectedIds.value, wishes.value, commerce.cart),
);
const eligible = (id: string) =>
  planWishlistSelection([id], wishes.value, commerce.cart).eligible.length > 0;
function selectWish(id: string, checked: boolean) {
  if (checked && eligible(id)) {
    selectedIds.value = [...new Set([...selectedIds.value, id])];
  } else selectedIds.value = selectedIds.value.filter((i) => i !== id);
}
function stopSelecting() {
  selecting.value = false;
  selectedIds.value = [];
  bulkMessage.value = "";
}
watch(wishes, (rows) => {
  selectedIds.value = selectedIds.value.filter((id) =>
    rows.some((p) => p.id === id),
  );
});
async function refreshWishes() {
  if (!customer.remote || wishLoading.value) return;
  wishLoading.value = true;
  wishError.value = "";
  try {
    await reloadRemoteWishlist();
  } catch {
    wishError.value = "Chưa tải được danh sách đã lưu.";
  } finally {
    wishLoading.value = false;
  }
}
async function addSelected() {
  if (
    bulkBusy.value ||
    customer.busy.value ||
    !selectedPlan.value.eligible.length
  )
    return;
  const ids = [...selectedIds.value],
    plan = selectedPlan.value;
  bulkBusy.value = true;
  bulkMessage.value = "";
  const added: string[] = [];
  try {
    for (const p of plan.eligible) {
      if (customer.remote && !customer.connected.value) break;
      if (await actions.addToCart(p.id, 1)) added.push(p.id);
    }
    selectedIds.value = ids.filter((id) => !added.includes(id));
    bulkMessage.value =
      added.length === ids.length
        ? "Đã thêm " + added.length + " món vào giỏ hàng."
        : "Đã thêm " +
          added.length +
          "/" +
          ids.length +
          " món. Một số món không thể thêm do tồn kho hoặc kết nối.";
  } finally {
    bulkBusy.value = false;
  }
}
function removeVoucher(code: string) {
  dealsState.saved = dealsState.saved.filter((c) => c !== code);
  if (checkoutDraft.voucher === code) checkoutDraft.voucher = null;
  actions.showToast("Đã bỏ lưu mã " + code);
}
function chooseVoucher(code: string) {
  checkoutDraft.voucher = code;
  void router.push("/cart");
}

const filteredWishes = computed(() => {
  const rows = filterWishProducts(
    wishes.value,
    wishFilter.value,
    commerce.cart,
  ).filter((p) =>
    normalizeSearch(p.name + " " + p.brand).includes(
      normalizeSearch(search.value.trim()),
    ),
  );
  return sort.value === "price-asc"
    ? rows.sort((a, b) => a.price - b.price)
    : sort.value === "price-desc"
      ? rows.sort((a, b) => b.price - a.price)
      : rows.sort(
          (a, b) =>
            commerce.wishlist.indexOf(b.id) - commerce.wishlist.indexOf(a.id),
        );
});
const recent = computed(() =>
  [...orderState.orders]
    .sort((a, b) => b.isoDate.localeCompare(a.isoDate))
    .slice(0, 3),
);
const latestDelivered = computed(
  () =>
    [...orderState.orders]
      .filter((o) => o.statusKey === "delivered" || o.statusKey === "completed")
      .sort((a, b) => b.isoDate.localeCompare(a.isoDate))[0],
);
const activeOrders = computed(() =>
  [...orderState.orders]
    .filter((o) => isActiveOrder(o.statusKey))
    .sort((a, b) => b.isoDate.localeCompare(a.isoDate)),
);
const suggestions = computed(() =>
  recommendations(products, {
    mode: "personal",
    viewed: discovery.viewed,
    wishlist: commerce.wishlist,
    cart: commerce.cart,
    limit: 4,
  }),
);
const recentlyViewed = computed(() =>
  resolveRecent(products, discovery.viewed, "", 4),
);
const busy = ref(false),
  addressLoading = ref(false),
  addressError = ref(""),
  formError = ref(""),
  profileError = ref(""),
  profileNotice = ref("");
const editing = ref(""),
  showAddressForm = ref(false),
  confirmDelete = ref("");
const address = reactive({ label: "", name: "", phone: "", street: "" });
const draft = reactive({ name: "", phone: "", email: "", dob: "" });
function syncProfile() {
  Object.assign(draft, {
    name: auth.profile.name,
    phone: auth.profile.phone,
    email: auth.profile.email,
    dob: auth.profile.dob,
  });
}
watch(tab, () => {
  syncProfile();
  formError.value = "";
  profileError.value = "";
  profileNotice.value = "";
  showAddressForm.value = false;
  confirmDelete.value = "";
  stopSelecting();
  if (tab.value === "wishlist") void refreshWishes();
});
async function loadAddresses() {
  if (!customer.remote) return;
  addressLoading.value = true;
  addressError.value = "";
  try {
    const rows = await customer.request<
      { id: string; recipient: string; phone: string; address: string }[]
    >("/commerce/addresses");
    if (!customer.connected.value) return;
    auth.addresses.splice(
      0,
      auth.addresses.length,
      ...rows.map((a) => ({
        id: a.id,
        label: a.recipient,
        recipient: a.recipient,
        phone: a.phone,
        detail: a.address,
        isDefault: false,
        type: "home",
      })),
    );
  } catch {
    addressError.value = "Chưa tải được địa chỉ. Vui lòng thử lại.";
  } finally {
    addressLoading.value = false;
  }
}
function openAddress(a?: Address) {
  editing.value = a?.id || "";
  Object.assign(address, {
    label: a?.label || "",
    name: a?.recipient || auth.profile.name,
    phone: a?.phone || auth.profile.phone,
    street: a?.detail || "",
  });
  formError.value = "";
  showAddressForm.value = true;
}
function closeAddress() {
  showAddressForm.value = false;
  editing.value = "";
  formError.value = "";
}
function persistAddresses() {
  localStorage.setItem("dop_v2_addr", JSON.stringify(auth.addresses));
}
async function saveAddress() {
  if (busy.value) return;
  formError.value = "";
  const errors = validateDelivery(address);
  if (Object.keys(errors).length) {
    formError.value = Object.values(errors)[0] || "";
    return;
  }
  busy.value = true;
  try {
    if (customer.remote) {
      const fields = {
        recipient: address.name.trim(),
        phone: address.phone.trim(),
        address: address.street.trim(),
      };
      const id = editing.value;
      const saved = await customer.request<{ id?: string }>(
        "/commerce/addresses" + (id ? "/" + encodeURIComponent(id) : ""),
        id ? "PATCH" : "POST",
        fields,
      );
      if (!customer.connected.value) return;
      const row = auth.addresses.find((a) => a.id === id);
      const updated = {
        label: fields.recipient,
        recipient: fields.recipient,
        phone: fields.phone,
        detail: fields.address,
      };
      if (row) Object.assign(row, updated);
      else if (saved.id)
        auth.addresses.push({
          id: saved.id,
          ...updated,
          type: "home",
          isDefault: false,
        });
      await loadAddresses();
    } else {
      const existing = auth.addresses.find((a) => a.id === editing.value);
      const fields = {
        label: address.label.trim() || "Địa chỉ nhận hàng",
        recipient: address.name.trim(),
        phone: address.phone.trim(),
        detail: address.street.trim(),
      };
      if (existing) Object.assign(existing, fields);
      else
        auth.addresses.push({
          id: createId(),
          ...fields,
          type: "home",
          isDefault: !auth.addresses.length,
        });
      persistAddresses();
    }
    closeAddress();
    actions.showToast("Đã lưu địa chỉ");
  } catch {
    formError.value = "Không thể lưu địa chỉ. Vui lòng thử lại.";
  } finally {
    busy.value = false;
  }
}
async function removeAddress(id: string) {
  if (busy.value) return;
  busy.value = true;
  addressError.value = "";
  try {
    if (customer.remote) {
      await customer.request(
        "/commerce/addresses/" + encodeURIComponent(id),
        "DELETE",
      );
      auth.addresses.splice(
        0,
        auth.addresses.length,
        ...auth.addresses.filter((a) => a.id !== id),
      );
      await loadAddresses();
    } else {
      actions.deleteAddress(id);
      if (auth.addresses.length && !auth.addresses.some((a) => a.isDefault))
        actions.setDefaultAddress(auth.addresses[0].id);
    }
    confirmDelete.value = "";
    actions.showToast("Đã xóa địa chỉ");
  } catch {
    addressError.value = "Không thể xóa địa chỉ. Vui lòng thử lại.";
  } finally {
    busy.value = false;
  }
}
async function saveProfile() {
  if (busy.value) return;
  profileNotice.value = "";
  profileError.value = "";
  if (!draft.name.trim() || draft.name.trim().length > 200) {
    profileError.value = "Nhập họ và tên hợp lệ.";
    return;
  }
  if (
    draft.phone.trim() &&
    validateDelivery({
      name: draft.name,
      phone: draft.phone,
      street: "Địa chỉ",
    }).phone
  ) {
    profileError.value = "Nhập số điện thoại hợp lệ.";
    return;
  }
  busy.value = true;
  try {
    const update = { name: draft.name.trim(), phone: draft.phone.trim() };
    if (customer.remote) {
      const saved = await customer.request<{
        name: string;
        email: string;
        phone: string | null;
      }>("/commerce/profile", "PATCH", {
        ...update,
        phone: update.phone || null,
      });
      Object.assign(auth.profile, {
        name: saved.name,
        phone: saved.phone || "",
        email: saved.email,
      });
    } else
      Object.assign(auth.profile, {
        ...update,
        email: draft.email.trim(),
        dob: draft.dob,
      });
    syncProfile();
    profileNotice.value = "Đã lưu thông tin cá nhân.";
  } catch {
    profileError.value = "Không thể lưu thông tin. Vui lòng thử lại.";
  } finally {
    busy.value = false;
  }
}
async function logout() {
  if (busy.value) return;
  busy.value = true;
  try {
    if (customer.remote) {
      try {
        await customer.logout();
      } catch {
        actions.showToast(
          "Đã thoát phiên trên thiết bị. Không xác nhận được đăng xuất máy chủ.",
        );
      }
      clearRemoteCart();
      orderState.orders.splice(0);
      auth.addresses.splice(0);
      Object.assign(auth.profile, {
        name: "",
        phone: "",
        email: "",
        dob: "",
        tier: "",
        points: 0,
      });
    }
    clearDiscovery();
    auth.signedIn = false;
    actions.switchView("login");
  } finally {
    busy.value = false;
  }
}
onMounted(() => {
  syncProfile();
  void loadOrders();
  void loadAddresses();
  if (tab.value === "wishlist") void refreshWishes();
  if (!products.length && !catalogLoading.value) void loadProducts();
});
</script>
<template>
  <main id="account-view" class="account-view active customer26 purchase-page">
    <div class="container">
      <section class="page-header-surface">
      <nav class="customer26-breadcrumb" aria-label="Đường dẫn">
        <RouterLink to="/">Trang chủ</RouterLink
        ><ChevronRight :size="14" /><RouterLink
          v-if="tab !== 'overview'"
          to="/account"
          >Tài khoản</RouterLink
        ><ChevronRight v-if="tab !== 'overview'" :size="14" /><span>{{
          tab === "overview" ? "Tài khoản" : titles[tab]
        }}</span>
      </nav>
      <CommercePageHeading
        kicker="DOP MART · YOUR SPACE"
        :title="titles[tab]"
        description="Đơn hàng, món yêu thích và thông tin nhận hàng."
      >
        <template #action
          ><button
            v-if="isSignedIn"
            class="purchase-btn purchase-btn-outline"
            type="button"
            :disabled="busy"
            :aria-busy="busy"
            @click="logout"
          >
            <LogOut :size="17" /> {{ busy ? "Đang đăng xuất…" : "Đăng xuất" }}</button
          ><RouterLink
            v-else
            class="purchase-btn purchase-btn-outline"
            to="/login"
            ><UserRound :size="17" /> Đăng nhập</RouterLink
          ></template
        >
      </CommercePageHeading>
      </section>
      <div class="customer26-layout">
        <CustomerNav :current="tab" />
        <div class="customer26-content">
          <template v-if="tab === 'overview'">
            <section class="customer26-welcome">
              <div>
                <p>GÓC RIÊNG CỦA BẠN</p>
                <h2>
                  {{
                    isSignedIn
                      ? "Xin chào, " + auth.profile.name + "!"
                      : "Chào mừng đến DOP Mart!"
                  }}
                </h2>
                <p>Ở nhà có vợ – Ở công ty có DOP.</p>
                <p
                  v-if="!customer.remote && auth.signedIn"
                  class="customer26-demo-tier"
                >
                  {{ auth.profile.tier }} · {{ auth.profile.points }} điểm
                  (demo)
                </p>
                <RouterLink
                  class="purchase-btn customer26-welcome-cta"
                  to="/products"
                  >Khám phá món ngon <ArrowRight :size="17"
                /></RouterLink>
              </div>
              <img
                class="customer212-welcome-art"
                :src="snackArtwork"
                alt=""
                width="768"
                height="576"
                decoding="async"
              />
            </section>
            <div class="customer26-stats">
              <RouterLink to="/orders?status=active"
                ><Package :size="25" /><strong>{{
                  ordersLoading ? "…" : ordersError ? "—" : activeOrders.length
                }}</strong
                ><span>Đơn đang xử lý</span><ChevronRight :size="16"
              /></RouterLink>
              <RouterLink :to="{ name: 'account', query: { tab: 'wishlist' } }"
                ><Heart :size="25" /><strong>{{
                  commerce.wishlist.length
                }}</strong
                ><span>Món yêu thích</span><ChevronRight :size="16"
              /></RouterLink>
              <RouterLink :to="{ name: 'account', query: { tab: 'addresses' } }"
                ><MapPin :size="25" /><strong>{{
                  addressLoading
                    ? "…"
                    : addressError
                      ? "—"
                      : auth.addresses.length
                }}</strong
                ><span>Địa chỉ đã lưu</span><ChevronRight :size="16"
              /></RouterLink>
              <RouterLink :to="{ name: 'account', query: { tab: 'vouchers' } }"
                ><Ticket :size="25" /><strong>{{
                  dealsState.saved.length
                }}</strong
                ><span>Mã ưu đãi đã lưu</span><ChevronRight :size="16"
              /></RouterLink>
            </div>
            <section
              v-if="!ordersLoading && !ordersError && activeOrders.length"
              class="purchase-panel customer212-active-order"
            >
              <div class="customer26-section-heading">
                <div>
                  <p class="purchase-kicker">ĐANG XỬ LÝ</p>
                  <h2>Đơn hàng của bạn</h2>
                  <p>
                    #{{ activeOrders[0].id }} · {{ activeOrders[0].dateLabel }}
                  </p>
                </div>
                <span
                  class="customer26-status"
                  :data-status="activeOrders[0].statusKey"
                  >{{ activeOrders[0].status }}</span
                >
              </div>
              <OrderTracking :status="activeOrders[0].statusKey" />
              <RouterLink
                :to="{ name: 'orders', query: { order: activeOrders[0].id } }"
                class="purchase-text-link"
                >Xem chi tiết đơn hàng <ArrowRight :size="16"
              /></RouterLink>
            </section>
            <section
              v-if="!ordersLoading && !ordersError && latestDelivered"
              class="purchase-panel customer216-repeat-card"
            >
              <div class="customer216-repeat-icon">
                <ShoppingBag :size="26" aria-hidden="true" />
              </div>
              <div>
                <h2>Món quen, đặt lại nhanh</h2>
                <p>
                  Chọn lại món từ đơn #{{ latestDelivered.id }} với giá và tồn
                  kho hiện tại.
                </p>
              </div>
              <RouterLink
                :to="{
                  name: 'orders',
                  query: { order: latestDelivered.id, rebuy: '1' },
                }"
                class="purchase-btn purchase-btn-primary"
                >Chọn món mua lại <ArrowRight :size="16"
              /></RouterLink>
            </section>
            <section class="purchase-panel">
              <div class="customer26-section-heading">
                <div>
                  <h2>Đơn hàng gần đây</h2>
                  
                </div>
                <RouterLink class="purchase-text-link" to="/orders"
                  >Xem tất cả <ArrowRight :size="16"
                /></RouterLink>
              </div>
              <p v-if="ordersLoading" class="customer26-muted">
                Đang tải đơn hàng…
              </p>
              <p v-else-if="ordersError" class="customer26-error">
                {{ ordersError }}
                <button class="purchase-text-link" @click="loadOrders">
                  Thử lại
                </button>
              </p>
              <div v-else-if="!recent.length" class="customer26-inline-empty">
                <Package :size="27" /><span>Chưa có đơn hàng.</span
                ><RouterLink to="/products" class="purchase-text-link"
                  >Mua sắm ngay</RouterLink
                >
              </div>
              <RouterLink
                v-for="o in recent"
                :key="o.id"
                :to="{ name: 'orders', query: { order: o.id } }"
                class="customer26-recent"
                ><span class="customer26-recent-icon"
                  ><Package :size="20"
                /></span>
                <div>
                  <strong>#{{ o.id }}</strong
                  ><small>{{ o.dateLabel }}</small>
                </div>
                <span class="customer26-status" :data-status="o.statusKey">{{
                  o.status
                }}</span
                ><strong>{{ formatMoney(o.total) }}</strong></RouterLink
              >
            </section>
            <section class="purchase-panel">
              <div class="customer26-section-heading">
                <div>
                  <h2>Món dành cho bạn</h2>
                  <p>
                    {{
                      wishes.length ||
                      discovery.viewed.length ||
                      commerce.cart.length
                        ? "Gợi ý từ lịch sử xem, yêu thích và giỏ hàng."
                        : "Khám phá các sản phẩm nổi bật tại DOP Mart."
                    }}
                  </p>
                </div>
                <RouterLink to="/products" class="purchase-text-link"
                  >Xem cửa hàng <ArrowRight :size="16"
                /></RouterLink>
              </div>
              <div
                class="product-grid customer26-grid"
                :aria-busy="catalogLoading"
              >
                <ProductGrid
                  :items="suggestions"
                  :loading="initialLoading"
                  :error="hasCatalogSnapshot ? null : catalogError"
                  @retry="loadProducts"
                  empty-message="Chưa có gợi ý phù hợp."
                  @wish="actions.toggleWish"
                />
              </div>
            </section>
            <DiscoveryShelf
              v-if="recentlyViewed.length"
              :items="recentlyViewed"
              title="Sản phẩm đã xem gần đây"
              description="Lịch sử xem trong phiên trình duyệt này."
              kind="recent"
              clearable
              @clear="clearViewed"
            />
          </template>
          <section v-else-if="tab === 'wishlist'" class="purchase-panel">
            <div class="customer26-section-heading">
              <div>
                <h2>Danh sách đã lưu</h2>
                <p>
                  {{ commerce.wishlist.length }} sản phẩm yêu thích · thêm vào
                  giỏ bất cứ lúc nào.
                </p>
              </div>
              <div class="customer212-actions">
                <button
                  v-if="customer.remote"
                  class="purchase-btn purchase-btn-outline"
                  :disabled="wishLoading"
                  :aria-busy="wishLoading"
                  @click="refreshWishes"
                >
                  <RefreshCw :size="16" /> Làm mới</button
                ><button
                  v-if="wishes.length"
                  class="purchase-btn purchase-btn-outline"
                  :disabled="bulkBusy"
                  @click="selecting ? stopSelecting() : (selecting = true)"
                >
                  {{ selecting ? "Hủy chọn" : "Chọn món" }}
                </button>
              </div>
            </div>
            <p
              v-if="catalogError && hasCatalogSnapshot"
              class="commerce214-stale"
              role="status"
            >
              Chưa cập nhật được tồn kho.
              <button class="purchase-text-link" @click="loadProducts">
                Thử lại
              </button>
            </p>
            <p v-if="wishError" class="customer26-error" role="alert">
              {{ wishError }}
            </p>
            <div
              v-if="wishes.length"
              class="customer26-filters"
              aria-label="Lọc món yêu thích"
            >
              <button
                v-for="[key, label] in wishFilters"
                :key="key"
                :aria-pressed="wishFilter === key"
                @click="wishFilter = key"
              >
                {{ label }}
              </button>
            </div>
            <div v-if="commerce.wishlist.length" class="customer26-search-row">
              <label class="customer26-search"
                ><Search :size="18" /><input
                  v-model="search"
                  aria-label="Tìm sản phẩm yêu thích"
                  placeholder="Tìm món yêu thích..." /></label
              ><DopSelect class="customer-sort-select" label="Sắp xếp yêu thích" :show-label="false" :model-value="sort" :options="[{value:'saved',label:'Lưu gần nhất'},{value:'price-asc',label:'Giá thấp đến cao'},{value:'price-desc',label:'Giá cao đến thấp'}]" @change="sort=String($event)"/>
            </div>
            <div
              v-if="initialLoading"
              class="product-grid customer26-grid"
              aria-busy="true"
            >
              <ProductGrid :items="[]" loading />
            </div>
            <EmptyState
              v-else-if="catalogError && !hasCatalogSnapshot"
              class="purchase-empty"
              variant="error"
              heading-level="h3"
              title="Chưa tải được sản phẩm"
              message="Kiểm tra kết nối và thử lại."
              action-label="Thử lại"
              @action="loadProducts"
            />
            <EmptyState
              v-else-if="!filteredWishes.length"
              class="purchase-empty"
              icon="wishlist"
              heading-level="h3"
              :variant="wishes.length ? 'search' : 'empty'"
              :title="
                wishes.length
                  ? 'Không tìm thấy món phù hợp'
                  : 'Chưa có món yêu thích'
              "
              :message="
                wishes.length
                  ? 'Thử tìm với từ khóa khác.'
                  : 'Bấm trái tim trên sản phẩm để lưu lại cho lần sau.'
              "
            >
              <template #actions
                ><button
                  v-if="wishes.length"
                  type="button"
                  class="purchase-btn purchase-btn-outline"
                  @click="
                    search = '';
                    wishFilter = 'all';
                  "
                >
                  {{
                    wishFilter === "all" ? "Xóa từ khóa" : "Xóa bộ lọc"
                  }}</button
                ><RouterLink
                  v-else
                  to="/products"
                  class="purchase-btn purchase-btn-primary"
                  >Khám phá sản phẩm
                  <ArrowRight :size="17" aria-hidden="true" /></RouterLink
              ></template>
            </EmptyState>
            <div v-else class="product-grid customer26-grid">
              <div
                v-for="p in filteredWishes"
                :key="p.id"
                class="customer212-wish-card"
                :class="{ selected: selectedIds.includes(p.id) }"
              >
                <label v-if="selecting" class="customer212-select"
                  ><input
                    type="checkbox"
                    :aria-label="'Chọn ' + p.name"
                    :checked="selectedIds.includes(p.id)"
                    :disabled="
                      bulkBusy ||
                      (!eligible(p.id) && !selectedIds.includes(p.id))
                    "
                    @change="
                      selectWish(
                        p.id,
                        ($event.target as HTMLInputElement).checked,
                      )
                    "
                  />{{ eligible(p.id) ? "Chọn món" : "Không thể thêm" }}</label
                ><ProductCard :product="p" @wish="actions.toggleWish" />
              </div>
            </div>
            <div v-if="selecting" class="customer212-selection">
              <div>
                <strong>Đã chọn {{ selectedIds.length }} món</strong
                ><small
                  >{{ selectedPlan.eligible.length }} món có thể thêm ·
                  {{ formatMoney(selectedPlan.total) }}</small
                >
              </div>
              <button
                class="purchase-btn purchase-btn-primary"
                :disabled="
                  bulkBusy ||
                  customer.busy.value ||
                  !selectedPlan.eligible.length
                "
                @click="addSelected"
              >
                {{ bulkBusy ? "Đang thêm…" : "Thêm đã chọn" }}
              </button>
            </div>
            <div v-if="bulkMessage" class="customer212-feedback" role="status">
              {{ bulkMessage }}
              <RouterLink to="/cart" class="purchase-text-link"
                >Xem giỏ hàng <ArrowRight :size="16"
              /></RouterLink>
            </div>
            <p
              v-if="
                !catalogLoading &&
                !catalogError &&
                commerce.wishlist.length > wishes.length
              "
              class="purchase-note"
            >
              Một số sản phẩm đã lưu không còn trong danh mục hiện tại.
            </p>
          </section>
          <section v-else-if="tab === 'vouchers'" class="purchase-panel">
            <div class="customer26-section-heading">
              <div>
                <h2>Kho mã ưu đãi</h2>
                <p>
                  Mã đã lưu trên thiết bị. Điều kiện và hiệu lực được kiểm tra
                  khi thanh toán.
                </p>
              </div>
              <RouterLink to="/deals" class="purchase-text-link"
                >Khám phá ưu đãi <ArrowRight :size="16"
              /></RouterLink>
            </div>
            <EmptyState
              v-if="!dealsState.saved.length"
              class="purchase-empty"
              icon="voucher"
              heading-level="h3"
              title="Chưa có mã đã lưu"
              message="Lưu mã yêu thích tại trang ưu đãi để dùng khi đặt hàng."
            >
              <template #actions
                ><RouterLink
                  to="/deals"
                  class="purchase-btn purchase-btn-primary"
                  >Xem ưu đãi</RouterLink
                ></template
              >
            </EmptyState>
            <div v-else class="customer212-vouchers">
              <article
                v-for="code in dealsState.saved"
                :key="code"
                class="customer212-voucher"
              >
                <Ticket :size="24" />
                <div>
                  <small>MÃ ĐÃ LƯU</small><strong>{{ code }}</strong>
                </div>
                <div class="customer216-voucher-actions">
                  <button
                    class="purchase-btn purchase-btn-primary"
                    type="button"
                    :aria-label="'Chọn mã ' + code"
                    @click="chooseVoucher(code)"
                  >
                    Chọn mã</button
                  ><button
                    class="purchase-text-link"
                    :aria-label="'Bỏ lưu ' + code"
                    @click="removeVoucher(code)"
                  >
                    Bỏ lưu
                  </button>
                </div>
              </article>
            </div>
            <p v-if="dealsState.saved.length" class="purchase-note">
              Bạn có thể chọn các mã đã lưu tại bước thanh toán.
              <RouterLink to="/cart" class="purchase-text-link"
                >Xem giỏ hàng</RouterLink
              >
            </p>
          </section>
          <section v-else-if="tab === 'addresses'" class="purchase-panel">
            <div class="customer26-section-heading">
              <div>
                <h2>Địa chỉ nhận hàng</h2>
                <p>Lưu thông tin văn phòng hoặc nơi nhận hàng thường dùng.</p>
              </div>
              <button
                v-if="!showAddressForm"
                class="purchase-btn purchase-btn-primary"
                @click="openAddress()"
              >
                <Plus :size="17" /> Thêm địa chỉ
              </button>
            </div>
            <p v-if="addressLoading">Đang tải địa chỉ…</p>
            <p v-if="addressError" class="customer26-error">
              {{ addressError }}
              <button
                v-if="customer.remote"
                class="purchase-text-link"
                @click="loadAddresses"
              >
                Thử lại
              </button>
            </p>
            <div
              v-for="a in auth.addresses"
              :key="a.id"
              class="customer26-address"
            >
              <MapPin :size="23" />
              <div>
                <div class="customer26-address-title">
                  <strong>{{ a.label }}</strong
                  ><span
                    v-if="a.isDefault"
                    class="customer26-status"
                    data-status="delivered"
                    >Mặc định</span
                  >
                </div>
                <p v-if="a.recipient || a.phone">
                  {{ [a.recipient, a.phone].filter(Boolean).join(" · ") }}
                </p>
                <p>{{ a.detail }}</p>
                <div class="customer26-address-actions">
                  <button
                    v-if="!customer.remote && !a.isDefault"
                    class="purchase-text-link"
                    :disabled="busy"
                    @click="actions.setDefaultAddress(a.id)"
                  >
                    Đặt mặc định</button
                  ><button
                    class="purchase-text-link"
                    :disabled="busy"
                    @click="openAddress(a)"
                  >
                    Chỉnh sửa</button
                  ><button
                    class="purchase-text-link"
                    :disabled="busy"
                    @click="confirmDelete = a.id"
                  >
                    Xóa
                  </button>
                </div>
                <div v-if="confirmDelete === a.id" class="customer26-confirm">
                  <span>Xóa địa chỉ này?</span
                  ><button
                    class="purchase-btn purchase-btn-primary"
                    :disabled="busy"
                    @click="removeAddress(a.id)"
                  >
                    Xác nhận</button
                  ><button
                    class="purchase-btn purchase-btn-outline"
                    @click="confirmDelete = ''"
                  >
                    Hủy
                  </button>
                </div>
              </div>
            </div>
            <div
              v-if="
                !auth.addresses.length && !addressLoading && !showAddressForm
              "
              class="customer26-inline-empty"
            >
              <MapPin :size="27" /><span>Chưa lưu địa chỉ nào.</span>
            </div>
            <form
              v-if="showAddressForm"
              class="customer26-form"
              @submit.prevent="saveAddress"
            >
              <h3>{{ editing ? "Chỉnh sửa địa chỉ" : "Thêm địa chỉ mới" }}</h3>
              <div class="customer26-fields">
                <label v-if="!customer.remote"
                  >Tên địa chỉ<input
                    class="checkout-input"
                    v-model="address.label"
                    maxlength="100"
                    placeholder="Ví dụ: Văn phòng"
                /></label>
                <label
                  >Người nhận<input
                    class="checkout-input"
                    v-model="address.name"
                    autocomplete="name"
                    required
                    maxlength="200"
                /></label>
                <label
                  >Điện thoại<input
                    class="checkout-input"
                    v-model="address.phone"
                    autocomplete="tel"
                    type="tel"
                    required
                    maxlength="30"
                /></label>
                <label class="full"
                  >Địa chỉ chi tiết<textarea
                    class="checkout-input"
                    v-model="address.street"
                    autocomplete="street-address"
                    rows="3"
                    required
                    maxlength="500"
                  />
                </label>
              </div>
              <p v-if="formError" class="customer26-error" role="alert">
                {{ formError }}
              </p>
              <div class="customer26-form-actions">
                <button
                  class="purchase-btn purchase-btn-primary"
                  :disabled="busy"
                >
                  {{ busy ? "Đang lưu…" : "Lưu địa chỉ" }}</button
                ><button
                  type="button"
                  class="purchase-btn purchase-btn-outline"
                  :disabled="busy"
                  @click="closeAddress"
                >
                  Hủy
                </button>
              </div>
            </form>
          </section>
          <section v-else-if="tab === 'profile'" class="purchase-panel">
            <div class="customer26-section-heading">
              <div>
                <h2>Hồ sơ của bạn</h2>
                <p>Thông tin dùng để liên hệ và nhận hàng.</p>
              </div>
              <UserRound :size="25" class="customer26-accent" />
            </div>
            <form class="customer26-form" @submit.prevent="saveProfile">
              <div class="customer26-fields">
                <label
                  >Họ và tên<input
                    class="checkout-input"
                    v-model="draft.name"
                    autocomplete="name"
                    required
                    maxlength="200" /></label
                ><label
                  >Điện thoại<input
                    class="checkout-input"
                    v-model="draft.phone"
                    type="tel"
                    autocomplete="tel"
                    maxlength="30" /></label
                ><label
                  >Email<input
                    class="checkout-input"
                    v-model="draft.email"
                    type="email"
                    autocomplete="email"
                    :readonly="customer.remote" /></label
                ><label v-if="!customer.remote"
                  >Ngày sinh<input
                    class="checkout-input"
                    v-model="draft.dob"
                    placeholder="DD/MM/YYYY"
                    autocomplete="bday"
                /></label>
              </div>
              <p v-if="profileError" class="customer26-error" role="alert">
                {{ profileError }}
              </p>
              <p v-if="profileNotice" class="customer26-success" role="status">
                <Check :size="18" /> {{ profileNotice }}
              </p>
              <div class="customer26-form-actions">
                <button
                  type="submit"
                  class="purchase-btn purchase-btn-primary"
                  :disabled="busy"
                >
                  {{ busy ? "Đang lưu…" : "Lưu thay đổi" }}
                </button>
              </div>
            </form>
          </section>
          <section v-else-if="tab === 'payments'" class="purchase-panel">
            <div class="customer26-section-heading">
              <div>
                <h2>Thanh toán</h2>
                <p>Phương thức hiện có tại cửa hàng.</p>
              </div>
            </div>
            <div class="customer26-address">
              <Banknote :size="28" />
              <div>
                <strong>Thanh toán khi nhận hàng (COD)</strong>
                <p>
                  Thanh toán cho đơn hàng khi nhận sản phẩm. Không cần lưu thông
                  tin thẻ.
                </p>
              </div>
            </div>
          </section>
          <section v-else-if="tab === 'settings'" class="purchase-panel">
            <div class="customer26-section-heading"><h2>Cài đặt</h2></div>
            <label class="customer26-setting"
              ><input type="checkbox" v-model="auth.offers" /> Nhận thông báo ưu
              đãi mỗi tuần</label
            >
            <p class="customer26-muted">
              Tùy chọn lưu trên thiết bị trong chế độ demo; chưa gửi thông báo
              thật.
            </p>
          </section>
          <section v-else class="purchase-panel">
            <div class="customer26-section-heading">
              <h2>Thông báo</h2>
              <Bell :size="24" />
            </div>
            <p v-if="!activeOrders.length" class="customer26-muted">
              Chưa có cập nhật đơn hàng.
            </p>
            <RouterLink
              v-for="o in activeOrders"
              :key="o.id"
              :to="{ name: 'orders', query: { order: o.id } }"
              class="customer26-recent"
              ><Package :size="20" />
              <div>
                <strong>#{{ o.id }}</strong
                ><small>{{ o.status }}</small>
              </div>
              <ChevronRight :size="16"
            /></RouterLink>
          </section>
        </div>
      </div>
      <p v-if="!customer.remote" class="customer26-demo">
        Chế độ demo · dữ liệu chỉ lưu trên thiết bị này.
      </p>
    </div>
  </main>
</template>

<style scoped>
.customer26-content,.customer26-section-heading>div,.customer212-wish-card,.customer26-recent>div,.customer26-address>div{min-width:0}
.customer26-welcome h2,.customer26-recent strong,.customer26-address p,.customer212-voucher strong{overflow-wrap:anywhere}
.customer26-section-heading,.customer212-actions,.customer212-selection,.customer26-address-actions{flex-wrap:wrap}
.customer26-search-row .customer26-search{min-width:0;flex:1 1 180px}
.customer26-search-row input{min-width:0}
.customer26-filters button:focus-visible,.customer26-recent:focus-visible{outline:2px solid var(--commerce-focus);outline-offset:2px}
@media(max-width:767px){.customer26-search-row{flex-wrap:wrap}.customer26-filters button,.customer26-address-actions button{min-height:44px}.customer212-selection .purchase-btn{flex:1 1 180px}.customer26-recent{grid-template-columns:auto minmax(0,1fr);gap:8px}.customer26-recent>.customer26-status{justify-self:start}}
.customer-sort-select{width:auto;min-width:136px;max-width:100%}
</style>
