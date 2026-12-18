<script setup lang="ts">
import PosToast from './components/common/PosToast.vue';
import { useRoute } from 'vue-router';
import { computed, provide, ref, watch } from 'vue';
import { provideHeaderRoot } from './composables/useHeaderActions';
import AdminShell, { type NavItemConfig } from './components/common/AdminShell.vue';
import { canVisit } from './router';
import { staff } from './auth';

const route = useRoute();
provideHeaderRoot();

const globalSearch = ref('');
watch(()=>route.path,()=>{globalSearch.value='';});
provide('adminHeaderSearch', globalSearch);
function updateGlobalSearch(value: string) { globalSearch.value = value; }

const isLogin = computed(() => route.path === '/login');

const searchPlaceholder = computed(() => {
  if (route.path === '/reports' && route.query.tab !== 'inventory') return '';
  const placeholders: Record<string, string> = {
    '/': 'Tìm đơn hàng gần đây hoặc SKU cần nhập…',
    '/products': 'Tìm tên, mã SKU, thương hiệu, danh mục…',
    '/combos': 'Tìm mã, tên Combo, SKU hoặc sản phẩm trong Combo…',
    '/orders': 'Tìm mã đơn, khách hàng, sản phẩm, kênh…',
    '/customers': 'Tìm mã khách, tên, email, số điện thoại…',
    '/categories': 'Tìm mã, tên hoặc ảnh danh mục…',
    '/inventory': 'Tìm SKU, sản phẩm, lý do hoặc nhân viên…',
    '/receipts': 'Tìm mã phiếu, nhà cung cấp hoặc sản phẩm…',
    '/promotions': 'Tìm mã, chương trình, phạm vi hoặc sản phẩm…',
    '/reports': 'Tìm danh mục trong báo cáo tồn kho…',
    '/staff': 'Tìm tên, email hoặc vai trò nhân viên…',
  };
  return placeholders[route.path] ?? 'Tìm trên màn hình hiện tại…';
});

const pageSubtitle = computed(() => {
  const subtitles: Record<string, string> = {
    '/orders': 'Duyệt đơn giao nhanh & in biên lai tại POS_01 (80MM)',
    '/products': 'Quản lý sản phẩm & tồn kho tại quầy',
    '/combos': 'Bộ combo & gói món đã thiết lập sẵn',
    '/customers': 'Danh sách khách hàng & lịch sử mua hàng',
    '/categories': 'Quản lý danh mục và phân loại sản phẩm',
    '/inventory': 'Theo dõi tồn kho và lịch sử nhập xuất',
    '/receipts': 'Lập phiếu nhập kho & xác nhận cộng tồn',
    '/reports': 'Đối soát doanh thu theo kỳ và giá trị tồn kho',
    '/promotions': 'Quản lý khuyến mãi & gói combo',
    '/staff': 'Quản lý tài khoản nhân viên & phân quyền trạm POS',
    '/': 'Tổng quan hoạt động trạm POS hôm nay',
  };
  return subtitles[route.path] || '';
});

const allNavItems: NavItemConfig[] = [
  { key: '/', label: 'Tổng quan', mobileLabel: 'Tổng quan', to: '/' },
  { key: '/products', label: 'Sản phẩm & Kho', mobileLabel: 'Sản phẩm', to: '/products' },
  { key: '/combos', label: 'Combo', mobileLabel: 'Combo', to: '/combos' },
  { key: '/orders', label: 'Đơn hàng', mobileLabel: 'Đơn hàng', to: '/orders' },
  { key: '/customers', label: 'Khách hàng', mobileLabel: 'Khách hàng', to: '/customers' },
  { key: '/categories', label: 'Danh mục', mobileLabel: 'Danh mục', to: '/categories' },
  { key: '/inventory', label: 'Tồn kho', mobileLabel: 'Tồn kho', to: '/inventory' },
  { key: '/receipts', label: 'Phiếu nhập kho', mobileLabel: 'Nhập kho', to: '/receipts' },
  { key: '/promotions', label: 'Khuyến mãi', mobileLabel: 'Khuyến mãi', to: '/promotions' },
  { key: '/reports', label: 'Báo cáo', mobileLabel: 'Báo cáo', to: '/reports' },
  { key: '/staff', label: 'Nhân viên', mobileLabel: 'Nhân viên', to: '/staff' },
];

const navItems = computed(() =>
  allNavItems.filter((item) => !staff.value || canVisit(item.to))
);

const todayLabel = computed(() =>
  new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date())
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
    @update:search-value="updateGlobalSearch"
    :search-placeholder="searchPlaceholder"
    terminal-code="POS_01 // 80MM"
    cashier-name="Cường"
    cashier-role="ADMIN_01"
    :page-title="String(route.meta?.title || '')"
    :page-subtitle="pageSubtitle"
  >
    <template #topbar-actions>
      <span class="pos-status-chip">
        <span class="pos-status-dot"></span>
        POS ONLINE • {{ todayLabel }}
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
