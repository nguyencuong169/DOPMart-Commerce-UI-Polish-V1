<script setup lang="ts">
import { useToast } from './composables/useToast';
import { useRoute } from 'vue-router';
import AdminShell from './components/common/AdminShell.vue';

const route = useRoute();
const { toastState } = useToast();

const isLogin = route.path === '/login';

const navItems = [
  { key: '/', label: 'Tổng quan', to: '/' },
  { key: '/products', label: 'Sản phẩm & Kho', to: '/products' },
  { key: '/orders', label: 'Đơn hàng', to: '/orders' },
  { key: '/customers', label: 'Khách hàng', to: '/customers' },
  { key: '/reports', label: 'Báo cáo', to: '/reports' },
];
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
    search-placeholder="Tìm mã #DM, khách hàng, sản phẩm & tồn kho…"
    terminal-code="POS_01 // 80MM"
    cashier-name="Cường"
    cashier-role="ADMIN_01"
  >
    <template #topbar-actions>
      <span class="pos-status-chip">
        <span class="pos-status-dot"></span>
        POS ONLINE • 02/12/2026
      </span>
    </template>
    <router-view v-slot="{ Component }">
      <component :is="Component" />
    </router-view>
  </AdminShell>

  <div v-if="toastState" class="global-toast mono">
    {{ toastState.text }}
  </div>
</template>

<style scoped>
.global-toast {
  position: fixed;
  bottom: 20px;
  right: 20px;
  z-index: var(--z-toast);
  background: var(--surface-elev);
  border-top: 1.5px dashed var(--line-neon);
  border-right: 1.5px dashed var(--line-neon);
  border-bottom: 1.5px dashed var(--line-neon);
  border-left: 4px solid var(--neon);
  border-radius: 9px;
  padding: 10px 15px;
  color: var(--text-ink);
  font-size: var(--fs-xs);
  font-weight: 700;
}
</style>
