<script setup lang="ts">
import PosToast from './components/common/PosToast.vue';
import { useRoute } from 'vue-router';
import { computed, provide, ref, watch } from 'vue';
import { staff } from './auth';
import { canVisit } from './router';
import { provideHeaderRoot } from './composables/useHeaderActions';
import AdminShell from './components/common/AdminShell.vue';

const route = useRoute();
provideHeaderRoot();

const globalSearch = ref('');
watch(()=>route.path,()=>{globalSearch.value='';});
provide('adminHeaderSearch', globalSearch);
function updateGlobalSearch(value: string) { globalSearch.value = value; }

const isLogin = computed(() => route.path === '/login');

const pageSubtitle = computed(() => {
  const subtitles: Record<string, string> = {
    '/orders': 'Duyệt đơn giao nhanh & in biên lai tại POS_01 (80MM)',
    '/products': 'Quản lý sản phẩm & tồn kho tại quầy',
    '/combos': 'Bộ combo & gói món đã thiết lập sẵn',
    '/customers': 'Danh sách khách hàng & lịch sử mua hàng',
    '/categories': 'Quản lý danh mục và phân loại sản phẩm',
    '/inventory': 'Theo dõi tồn kho và lịch sử nhập xuất',
    '/reports': 'Phân tích tồn kho theo danh mục và giá trị hàng hóa',
    '/promotions': 'Quản lý khuyến mãi & gói combo',
    '/': 'Tổng quan hoạt động trạm POS hôm nay',
  };
  return subtitles[route.path] || '';
});

const allNavItems = [
  { key: '/', label: 'Tổng quan', to: '/' },
  { key: '/products', label: 'Sản phẩm & Kho', to: '/products' },
  { key: '/combos', label: 'Combo', to: '/combos' },
  { key: '/orders', label: 'Đơn hàng', to: '/orders' },
  { key: '/customers', label: 'Khách hàng', to: '/customers' },
  { key: '/categories', label: 'Danh mục', to: '/categories' },
  { key: '/inventory', label: 'Tồn kho', to: '/inventory' },
  { key: '/promotions', label: 'Khuyến mãi', to: '/promotions' },
  { key: '/receipts', label: 'Phiếu nhập kho', to: '/receipts' },
  { key: '/content', label: 'Nội dung', to: '/content' },
  { key: '/reports', label: 'Báo cáo', to: '/reports' },
  { key: '/staff', label: 'Nhân viên', to: '/staff' },
];

const navItems = computed(() => allNavItems.filter(item => canVisit(item.to)));
const searchPlaceholders: Record<string, string> = {
  '/products': 'Tìm mã SKU, tên sản phẩm hoặc thương hiệu…',
  '/combos': 'Tìm mã hoặc tên Combo…',
  '/orders': 'Tìm mã đơn, khách hàng hoặc sản phẩm…',
  '/customers': 'Tìm tên, số điện thoại hoặc email khách hàng…',
  '/promotions': 'Tìm mã hoặc tên khuyến mãi, Combo…',
};
const searchPlaceholder = computed(() => searchPlaceholders[route.path] || '');
const cashierName = computed(() => staff.value?.name || staff.value?.email || 'Tài khoản');
const cashierRole = computed(() => {
  const roles: Record<string, string> = { SUPER_ADMIN: 'Quản trị hệ thống', STORE_MANAGER: 'Quản lý cửa hàng', PRODUCT_MANAGER: 'Quản lý sản phẩm', WAREHOUSE_STAFF: 'Nhân viên kho', SALES_STAFF: 'Nhân viên bán hàng', STAFF: 'Nhân viên' };
  return roles[staff.value?.role || ''] || 'Chưa xác định vai trò';
});
const currentDate = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium' }).format(new Date());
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
    @update:search-value="updateGlobalSearch"
     :search-placeholder="searchPlaceholder"
    terminal-code="ADMIN CONSOLE"
    :cashier-name="cashierName"
    :cashier-role="cashierRole"
    :page-title="String(route.meta?.title || '')"
    :page-subtitle="pageSubtitle"
  >
    <template #topbar-actions>
      <span class="pos-status-chip">
        {{ currentDate }}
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
