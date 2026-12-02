<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { NavItemConfig } from '../../types/admin';
import { useResponsiveShell } from '../../composables/useResponsiveShell';
import { useKeyboardShortcuts } from '../../composables/useKeyboardShortcuts';
import { useToast } from '../../composables/useToast';

const props = withDefaults(
  defineProps<{
    navItems: NavItemConfig[];
    searchPlaceholder?: string;
    vModelSearchValue?: string;
    terminalCode?: string;
    cashierName?: string;
    cashierRole?: string;
  }>(),
  {
    searchPlaceholder: 'Tìm mã đơn #DM, sản phẩm, khách hàng...',
    vModelSearchValue: '',
    terminalCode: 'POS_01 // ADMIN',
    cashierName: 'Cường',
    cashierRole: 'ADMIN_01'
  }
);

const emit = defineEmits<{
  (e: 'update:searchValue', val: string): void;
  (e: 'quickAction'): void;
}>();

const router = useRouter();
const route = useRoute();
const searchInputRef = ref<HTMLInputElement | null>(null);
const { isMobile, isAutoRail, isCollapsedManual, isDrawerOpen, openDrawer, closeDrawer, toggleSidebar } =
  useResponsiveShell();

const { showToast } = useToast();

useKeyboardShortcuts({
  onFocusSearch: () => searchInputRef.value?.focus(),
  onEscape: () => closeDrawer()
});

watch(
  () => route.path,
  (newPath) => {
    closeDrawer();
    const w = typeof window !== 'undefined' ? window.innerWidth : 0;
    if (w > 860 && w < 1260) {
      isCollapsedManual.value = true;
    } else if (w >= 1260) {
      isCollapsedManual.value = false;
    }
  }
);

function navigateTo(to: string) {
  closeDrawer();
  router.push(to);
}
</script>
<template>
  <div
    class="pos-shell"
    :class="{
      'pos-shell--rail': !isMobile && (isAutoRail || isCollapsedManual),
      'pos-shell--mobile': isMobile
    }"
  >
    <!-- Mobile Drawer Backdrop -->
    <div
      v-if="isMobile && isDrawerOpen"
      class="pos-backdrop"
      @click="closeDrawer"
    />

    <!-- Sidebar / Mobile Drawer -->
    <aside
      class="pos-sidebar"
      :class="{
        'pos-sidebar--rail': !isMobile && (isAutoRail || isCollapsedManual),
        'pos-sidebar--drawer-open': isMobile && isDrawerOpen
      }"
      aria-label="Điều hướng Admin DOP Mart"
    >
      <div class="pos-brand">
        <div class="pos-brand-mark mono">D</div>
        <div class="pos-brand-text">
          <b>DOP Mart</b>
          <small class="mono">{{ terminalCode }}</small>
        </div>
        <button
          v-if="isMobile"
          type="button"
          class="pos-close-x mono"
          aria-label="Đóng menu"
          @click="closeDrawer"
        >
          ✕
        </button>
      </div>

      <nav class="pos-nav">
        <button
          v-for="item in navItems"
          :key="item.key"
          type="button"
          class="pos-nav-link"
          :class="{ active: route.path === item.to }"
          @click="navigateTo(item.to)"
        >
          <span class="pos-nav-dot mono">•</span>
          <span class="pos-nav-label">{{ item.label }}</span>
          <span
            v-if="item.badge !== undefined && Number(item.badge) > 0"
            class="pos-nav-badge mono"
          >
            {{ item.badge }}
          </span>
        </button>
      </nav>

      <div class="pos-side-foot">
        <b>DOP Mart • Small Money, Big Happy</b>
        <span>Auto-Rail & Drawer đồng bộ</span>
      </div>
    </aside>

    <!-- Main Area -->
    <div class="pos-main">
      <header class="pos-topbar">
        <div class="pos-topbar-left">
          <button
            type="button"
            class="pos-shell-btn"
            aria-label="Mở hoặc thu gọn điều hướng"
            @click="isMobile ? openDrawer() : toggleSidebar()"
          >
            ☰
          </button>

          <div class="pos-search-box">
            <input
              ref="searchInputRef"
              type="text"
              class="pos-search"
              :value="vModelSearchValue"
              :placeholder="searchPlaceholder"
              @input="$emit('update:searchValue', ($event.target as HTMLInputElement).value)"
            />
            <span class="pos-kbd mono">/</span>
          </div>
        </div>

        <div class="pos-topbar-right">
          <slot name="topbar-actions">
            <button type="button" class="pos-action-primary" @click="emit('quickAction')">
              + Tạo đơn POS
            </button>
          </slot>

          <div class="pos-cashier">
            <div class="pos-cashier-av mono">{{ cashierName.charAt(0) }}</div>
            <div class="pos-cashier-meta">
              <b>{{ cashierName }}</b>
              <span class="mono">{{ cashierRole }}</span>
            </div>
          </div>
        </div>
      </header>

      <main class="pos-content">
        <slot />
      </main>

      <!-- Mobile Bottom Navigation -->
      <nav v-if="isMobile" class="pos-bottom-nav" aria-label="Điều hướng nhanh di động">
        <button
          v-for="item in navItems.slice(0, 4)"
          :key="item.key"
          type="button"
          class="pos-bnav-btn"
          :class="{ active: route.path === item.to }"
          @click="navigateTo(item.to)"
        >
          <span>{{ item.label }}</span>
        </button>
        <button type="button" class="pos-bnav-btn" @click="openDrawer">
          <span>Menu</span>
        </button>
      </nav>
    </div>
  </div>
<style scoped>
</style>
</template>