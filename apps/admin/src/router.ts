import { checkSession, staff } from './auth';
import { canManageAnnouncements } from './utils/announcementCampaign';
import { createMemoryHistory, createRouter, createWebHistory } from 'vue-router';

export const sections = [
  { path: '/', name: 'Tổng quan' },
  { path: '/products', name: 'Sản phẩm' },
  { path: '/partner-stores', name: 'Gian hàng' },
  { path: '/combos', name: 'Combo' },
  { path: '/categories', name: 'Danh mục' },
  { path: '/inventory', name: 'Tồn kho' },
  { path: '/receipts', name: 'Phiếu nhập kho' },
  { path: '/orders', name: 'Đơn hàng' },
  { path: '/customers', name: 'Khách hàng' },
  { path: '/promotions', name: 'Khuyến mãi' },
  { path: '/reports', name: 'Báo cáo' },
  { path: '/staff', name: 'Nhân viên' },
  { path: '/announcements', name: 'Tin DOP Mart' },
  { path: '/classifieds', name: 'Rao vặt' },
  { path: '/prepaid', name: 'Thẻ trả trước' },
  { path: '/settings', name: 'Cài đặt' },
];

const router = createRouter({
  history: typeof window === 'undefined' ? createMemoryHistory() : createWebHistory(),
  routes: [
    { path: '/login', component: () => import('./pages/Login.vue') },
    ...sections.map((s, i) => ({
      path: s.path,
      meta: { title: s.name },
      component: [
        () => import('./pages/Dashboard.vue'),
        () => import('./pages/Products.vue'),
        () => import('./pages/PartnerStores.vue'),
        () => import('./pages/Combos.vue'),
        () => import('./pages/Categories.vue'),
        () => import('./pages/Inventory.vue'),
        () => import('./pages/Receipts.vue'),
        () => import('./pages/Orders.vue'),
        () => import('./pages/Customers.vue'),
        () => import('./pages/Promotions.vue'),
        () => import('./pages/Reports.vue'),
        () => import('./pages/Staff.vue'),
        () => import('./pages/Announcements.vue'),
        () => import('./pages/Classifieds.vue'),
        () => import('./pages/PrepaidCards.vue'),
        () => import('./pages/StorefrontSettings.vue'),
      ][i],
    })),
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
});

const permissions: Record<string, string[]> = {
  PRODUCT_MANAGER: ['/', '/products', '/partner-stores', '/combos', '/categories', '/promotions'],
  WAREHOUSE_STAFF: ['/', '/inventory', '/receipts', '/products'],
  SALES_STAFF: ['/', '/orders', '/customers'],
  STORE_MANAGER: ['/', '/products', '/partner-stores', '/combos', '/categories', '/inventory', '/receipts', '/orders', '/customers', '/promotions', '/reports', '/classifieds', '/prepaid'],
  STAFF: ['/'],
};

export function safeRedirectTarget(raw: unknown): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string') return '/';
  const trimmed = value.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) return '/';
  const pathname = trimmed.split(/[?#]/, 1)[0];
  if (!sections.some(section => section.path === pathname)) return '/';
  return trimmed;
}

export function canVisit(path: string) {
  if (path === '/announcements') return canManageAnnouncements(staff.value?.role);
  return staff.value?.role === 'SUPER_ADMIN' || (permissions[staff.value?.role || ''] || []).includes(path);
}

router.beforeEach(async (to) => {
  if (to.path === '/login') {
    if (staff.value && await checkSession()) {
      const target = safeRedirectTarget(to.query.redirect);
      const pathname = target.split(/[?#]/, 1)[0];
      return canVisit(pathname) ? target : '/';
    }
    return true;
  }
  if (!await checkSession()) {
    return to.fullPath && to.fullPath !== '/'
      ? { path: '/login', query: { redirect: to.fullPath } }
      : '/login';
  }
  return canVisit(to.path) ? true : '/';
});

export default router;
