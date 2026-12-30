<script setup lang="ts">
import AdminNotifications from './components/common/AdminNotifications.vue';
import PosToast from './components/common/PosToast.vue';
import { useRoute } from 'vue-router';
import { computed, onMounted, onUnmounted, provide, ref, watch } from 'vue';
import { provideAdminEvents } from './composables/useAdminEvents';
import { provideHeaderRoot } from './composables/useHeaderActions';
import AdminShell, { type NavItemConfig } from './components/common/AdminShell.vue';
import { canVisit } from './router';
import { staff } from './auth';
import { staffRoleLabels } from './utils/staffRole';

const route = useRoute();
provideHeaderRoot();

const globalSearch = ref('');
watch(()=>route.path,()=>{globalSearch.value='';});
watch(()=>route.path==='/reports'?route.query.tab:undefined,()=>{if(route.path==='/reports')globalSearch.value='';});
provide('adminHeaderSearch', globalSearch);
function updateGlobalSearch(value: string) { globalSearch.value = value; }

const isLogin = computed(() => route.path === '/login');
const notificationStaffId = computed(() => canVisit('/orders') ? staff.value?.id : undefined);
provideAdminEvents(() => !isLogin.value && (canVisit('/orders') ||
  (route.path === '/' && canVisit('/inventory'))) ? staff.value : null);
const cashierName = computed(() => staff.value?.name?.trim() || staff.value?.email || 'Tài khoản');
const cashierRole = computed(() => staff.value?.role ? (staffRoleLabels[staff.value.role] ?? 'Nhân viên') : '');

const searchPlaceholder = computed(() => {
  if (route.path === '/announcements' || route.path === '/classifieds' || route.path === '/settings') return '';
  if (route.path === '/') {
    const orders = canVisit('/orders');
    const inventory = canVisit('/inventory');
    return orders && inventory ? 'Tìm đơn cần xử lý hoặc SKU…'
      : orders ? 'Tìm đơn cần xử lý…' : inventory ? 'Tìm SKU cần chú ý…' : '';
  }
  if (route.path === '/reports' && route.query.tab === 'sku') return 'Tìm tên sản phẩm hoặc mã SKU…';
  if (route.path === '/reports' && route.query.tab !== 'inventory') return '';
  const placeholders: Record<string, string> = {
    '/products': 'Tìm tên, mã SKU, thương hiệu, danh mục…',
    '/partner-stores': 'Tìm mã, tên gian hàng, chủ quầy, liên hệ…',
    '/combos': 'Tìm combo, sản phẩm hoặc SKU…',
    '/orders': 'Tìm mã đơn, khách hàng, sản phẩm, kênh…',
    '/customers': 'Tìm mã khách, tên, email, số điện thoại…',
    '/categories': 'Tìm mã, tên hoặc ảnh danh mục…',
    '/inventory': 'Tìm SKU, sản phẩm, lý do hoặc nhân viên…',
    '/receipts': 'Tìm mã phiếu, nhà cung cấp hoặc sản phẩm…',
    '/promotions': 'Tìm mã, combo, sản phẩm…',
    '/prepaid': 'Tìm mã hoặc tên trong danh sách đang xem…',
    '/reports': 'Tìm danh mục trong báo cáo tồn kho…',
    '/staff': 'Tìm tên, email hoặc vai trò nhân viên…',
  };
  return placeholders[route.path] ?? 'Tìm trên màn hình hiện tại…';
});

const pageSubtitle = computed(() => {
  if(route.path==='/reports'&&route.query.tab==='sku')return 'Đối soát doanh thu, giá vốn và lợi nhuận theo SKU';
  const subtitles: Record<string, string> = {
    '/orders': 'Duyệt đơn, theo dõi giao hàng và in biên lai',
    '/products': 'Quản lý sản phẩm & tồn kho tại quầy',
    '/partner-stores': 'Duyệt hồ sơ và theo dõi doanh thu gian hàng',
    '/combos': 'Quản lý combo bán như một sản phẩm',
    '/customers': 'Danh sách khách hàng & lịch sử mua hàng',
    '/categories': 'Quản lý danh mục và phân loại sản phẩm',
    '/inventory': 'Theo dõi tồn kho và lịch sử nhập xuất',
    '/receipts': 'Lập phiếu nhập kho & xác nhận cộng tồn',
    '/reports': 'Đối soát doanh thu theo kỳ và giá trị tồn kho',
    '/promotions': 'Quản lý voucher và chương trình ưu đãi',
    '/prepaid': 'Đối soát tiền mua thẻ, phát hành và theo dõi số dư',
    '/announcements': 'Soạn và gửi thông báo trong ứng dụng',
    '/classifieds': 'Xem báo cáo và gỡ tin rao vặt của đồng nghiệp',
    '/staff': 'Quản lý tài khoản nhân viên & phân quyền trạm POS',
    '/settings': 'Cài đặt giao diện hiển thị cho Storefront V1',
    '/': 'Việc cần xử lý tại quầy',
  };
  return subtitles[route.path] || '';
});

const allNavItems: NavItemConfig[] = [
  { key: '/', label: 'Tổng quan', mobileLabel: 'Tổng quan', to: '/' },
  { key: '/products', label: 'Sản phẩm & Kho', mobileLabel: 'Sản phẩm', to: '/products' },
  { key: '/partner-stores', label: 'Gian hàng', mobileLabel: 'Gian hàng', to: '/partner-stores' },
  { key: '/combos', label: 'Combo', mobileLabel: 'Combo', to: '/combos' },
  { key: '/orders', label: 'Đơn hàng', mobileLabel: 'Đơn hàng', to: '/orders' },
  { key: '/customers', label: 'Khách hàng', mobileLabel: 'Khách hàng', to: '/customers' },
  { key: '/categories', label: 'Danh mục', mobileLabel: 'Danh mục', to: '/categories' },
  { key: '/inventory', label: 'Tồn kho', mobileLabel: 'Tồn kho', to: '/inventory' },
  { key: '/receipts', label: 'Phiếu nhập kho', mobileLabel: 'Nhập kho', to: '/receipts' },
  { key: '/promotions', label: 'Khuyến mãi', mobileLabel: 'Khuyến mãi', to: '/promotions' },
  { key: '/prepaid', label: 'Thẻ trả trước', mobileLabel: 'Thẻ trả trước', to: '/prepaid' },
  { key: '/announcements', label: 'Tin DOP Mart', to: '/announcements' },
  { key: '/classifieds', label: 'Rao vặt', mobileLabel: 'Rao vặt', to: '/classifieds' },
  { key: '/reports', label: 'Báo cáo', mobileLabel: 'Báo cáo', to: '/reports' },
  { key: '/staff', label: 'Nhân viên', mobileLabel: 'Nhân viên', to: '/staff' },
  { key: '/settings', label: 'Cài đặt', to: '/settings' },
];

const navItems = computed(() =>
  allNavItems.filter((item) => ['/announcements', '/classifieds', '/prepaid', '/settings'].includes(item.to) ? canVisit(item.to) : !staff.value || canVisit(item.to))
);

const todayTick = ref(Date.now());
let todayTimer: ReturnType<typeof setInterval> | undefined;
const syncTodayTick = () => { if (!document.hidden) todayTick.value = Date.now(); };
onMounted(() => {
  todayTimer = setInterval(syncTodayTick, 60_000);
  document.addEventListener('visibilitychange', syncTodayTick);
});
onUnmounted(() => {
  clearInterval(todayTimer);
  document.removeEventListener('visibilitychange', syncTodayTick);
});

const todayLabel = computed(() =>
  new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(todayTick.value))
);
</script>

<template>
  <div v-if="isLogin">
    <router-view v-slot="{ Component }">
      <component :is="Component" />
    </router-view>
  </div>
  <AdminShell
    v-else
    :nav-items="navItems"
    :search-value="globalSearch"
    :search-clearable="route.path === '/' || route.path === '/orders' || (route.path === '/reports' && route.query.tab === 'sku')"
    :search-clear-label="route.path === '/orders' ? 'Xóa từ khóa tìm đơn' : undefined"
    @update:search-value="updateGlobalSearch"
    :search-placeholder="searchPlaceholder"
    :cashier-name="cashierName"
    :cashier-role="cashierRole"
    :page-title="String(route.meta?.title || '')"
    :page-subtitle="pageSubtitle"
  >
    <template v-if="notificationStaffId" #notifications>
      <AdminNotifications :key="notificationStaffId" :staff-id="notificationStaffId" />
    </template>
    <template #topbar-actions>
      <span class="pos-status-chip">
        <span class="pos-status-dot"></span>
        Ngày làm việc · {{ todayLabel }}
      </span>
    </template>
    <div class="pos-route-frame">
      <router-view v-slot="{ Component }">
        <component :is="Component" />
      </router-view>
    </div>
  </AdminShell>

  <PosToast />
</template>

<style scoped>


/* Login page — full screen, no sidebar/header reserved space */
:not(.admin-shell) > .pos-auth-shell,
[class*="login-page"] {
  width: 100%;
  min-height: 100vh;
  padding: 0;
  margin: 0;
  overflow-x: hidden;
  background: var(--bg-auth, #0d1219);
}

/* Hide any layout chrome that might leak on login route */
.login-page .sidebar,
.login-page .header,
.login-page .app-header,
.login-page .app-sidebar,
.login-page [role="navigation"],
.login-page .admin-layout,
.login-page .main-layout {
  display: none !important;
}
</style>
