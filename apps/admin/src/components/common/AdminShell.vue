<script setup lang="ts">
import { ref, watch, computed, nextTick, onMounted, onUnmounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { useResponsiveShell } from '../../composables/useResponsiveShell';
import { useKeyboardShortcuts } from '../../composables/useKeyboardShortcuts';
import { logout } from '../../auth';
import { canRestoreAdminFocus, restoreAdminFocus, useHeaderActions, type ModuleAction } from '../../composables/useHeaderActions';
import PosModalSheet from './PosModalSheet.vue';
import PosNavIcon from './PosNavIcon.vue';

export interface NavItemConfig {
  key: string;
  label: string;
  mobileLabel?: string;
  to: string;
  badge?: number | string;
  badgeTone?: 'amber' | 'coral' | 'neon';
}

const props = withDefaults(
  defineProps<{
    navItems: NavItemConfig[];
    searchPlaceholder?: string;
    searchValue?: string;
    searchClearable?: boolean;
    searchClearLabel?: string;
    terminalCode?: string;
    cashierName?: string;
    cashierRole?: string;
    pageTitle?: string;
    pageSubtitle?: string;
  }>(),
  {
    searchPlaceholder: 'Tìm mã #DM, khách hàng, sản phẩm & tồn kho…',
    searchValue: '',
    searchClearLabel: 'Xóa từ khóa tìm kiếm',
    terminalCode: 'Quầy vận hành',
    cashierName: 'Tài khoản',
    cashierRole: '',
    pageTitle: '',
    pageSubtitle: ''
  }
);

const emit = defineEmits<{
  (e: 'update:searchValue', val: string): void;
  (e: 'quickAction'): void;
}>();

const router = useRouter();
const route = useRoute();
const searchInputRef = ref<HTMLInputElement | null>(null);
function clearSearch() {
  emit('update:searchValue', '');
  searchInputRef.value?.focus();
}
const { isMobile, isSidebarRail, isDrawerOpen, openDrawer, closeDrawer, toggleSidebar } =
  useResponsiveShell();

const confirmDialogOpen = ref(false);
const logoutBusy = ref(false);
const userMenuOpen = ref(false);
const suppressRailHover = ref(false);

useKeyboardShortcuts({
  onFocusSearch: () => searchInputRef.value?.focus(),
  onEscape: () => {
    userMenuOpen.value = false;
    closeDrawer();
  }
});

watch(
  () => route.path,
  () => {
    closeDrawer();
    userMenuOpen.value = false;
    moduleSheetOpen.value = false;
  }
);

const { actions: headerActions } = useHeaderActions();
const moduleActions = computed(() => headerActions.value.filter(action => action.type === 'module'));
const moduleSheetOpen = ref(false);
const moduleTrigger = ref<HTMLButtonElement | null>(null);
const sidebarNav = ref<HTMLElement | null>(null);
const pageHeading = ref<HTMLElement | null>(null);
const mobileDrawerOpen = computed(() => isMobile.value && isDrawerOpen.value);
const drawerPanel = ref<HTMLElement | null>(null);
const drawerCloseControl = ref<HTMLButtonElement | null>(null);
const drawerLauncher = ref<HTMLButtonElement | null>(null);

watch(mobileDrawerOpen, async open => {
  if (!open) userMenuOpen.value = false;
  await nextTick();
  if (mobileDrawerOpen.value !== open) return;
  if (open) {
    drawerCloseControl.value?.focus({ preventScroll: true });
  } else {
    restoreAdminFocus(drawerLauncher.value, () => pageHeading.value);
  }
});

function onDrawerKeydown(event: KeyboardEvent) {
  if (!mobileDrawerOpen.value || event.defaultPrevented) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    closeDrawer();
    return;
  }
  if (event.key !== 'Tab') return;
  const controls = Array.from(drawerPanel.value?.querySelectorAll<HTMLElement>(
    'button, a[href], [tabindex]',
  ) ?? []).filter(control => control.tabIndex >= 0 && canRestoreAdminFocus(control));
  const first = controls[0];
  const last = controls[controls.length - 1];
  if (!first || !last) {
    event.preventDefault();
  } else if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

const moduleSheetTitle = computed(() => `Tác vụ: ${props.pageTitle}`);
const showModuleTrigger = computed(() =>
  (isMobile.value || isSidebarRail.value) && moduleActions.value.length > 0);
const dataActions = computed(() => headerActions.value.filter(action => action.type !== 'module'));
const inlineListButton = computed(() => {
  const [action] = dataActions.value;
  return isMobile.value && props.searchPlaceholder && dataActions.value.length === 1 &&
    action?.type === 'button' && action.variant === 'filter' ? action : undefined;
});
const hasHeaderActions = computed(() => dataActions.value.length > 0 && !inlineListButton.value);
watch([isMobile, isSidebarRail, showModuleTrigger], async () => {
  if (!moduleSheetOpen.value) return;
  const path = route.path;
  const focusedAction = (document.activeElement as HTMLElement | null)?.dataset.moduleActionId;
  moduleSheetOpen.value = false;
  await nextTick();
  await nextTick(); // Wait for the sheet's own focus restoration before choosing a visible fallback.
  if (route.path !== path || moduleSheetOpen.value ||
      document.activeElement?.closest('[aria-modal="true"]')) return;

  const sidebarItem = !isMobile.value
    ? sidebarNav.value?.querySelector<HTMLButtonElement>('.pos-nav-link[aria-current="page"]')
    : null;
  const submenu = sidebarItem?.parentElement?.querySelector('.pos-module-nav');
  const matchingAction = focusedAction ? document.getElementById(`pos-module-action-${focusedAction}`) : null;
  const nextAction = matchingAction instanceof HTMLButtonElement && !matchingAction.disabled &&
    submenu?.contains(matchingAction) ? matchingAction : submenu?.querySelector<HTMLButtonElement>('button:not(:disabled)');
  for (const target of [moduleTrigger.value, nextAction, sidebarItem, pageHeading.value]) {
    if (!target?.getClientRects().length) continue;
    target.focus({ preventScroll: true });
    if (document.activeElement === target) break;
  }
});

function openModuleSheet() {
  if (moduleTrigger.value) delete moduleTrigger.value.dataset.moduleActionId;
  moduleSheetOpen.value = true;
}

async function selectModuleAction(action: ModuleAction) {
  if (!moduleSheetOpen.value || action.disabled) return;
  const path = route.path;
  moduleSheetOpen.value = false;
  await nextTick();
  await nextTick(); // Finish closing the sheet before the destination captures focus.
  if (route.path !== path || !showModuleTrigger.value) return;
  const current = moduleActions.value.find(item => item.id === action.id);
  if (!current || current.disabled) return;
  if (moduleTrigger.value) {
    moduleTrigger.value.dataset.moduleActionId = current.id;
    moduleTrigger.value.focus({ preventScroll: true });
  }
  current.onClick();
}

const periodGroupActions = computed(() => 
  headerActions.value.filter(a => a.type === 'period-group') as { type: 'period-group'; periods: { label: string; value: string }[]; activeValue: string; onChange: (value: string) => void }[]
);
const chipActions = computed(() => 
  headerActions.value.filter(a => a.type === 'chip') as { type: 'chip'; label: string; variant?: 'filter' | 'action' | 'primary'; active?: boolean; onClick: () => void; class?: string; disabled?: boolean }[]
);
const buttonActions = computed(() => 
  headerActions.value.filter(a => a.type === 'button') as { type: 'button'; label: string; variant?: 'filter' | 'action' | 'primary'; onClick: () => void; class?: string; disabled?: boolean }[]
);

const bottomNavItems = computed(() => props.navItems.slice(0, 4));
const isSecondaryRouteActive = computed(
  () => !bottomNavItems.value.some((item) => item.to === route.path)
);
const isMenuActive = computed(() => isDrawerOpen.value || isSecondaryRouteActive.value);

async function navigateTo(to: string) {
  const fromDrawer = mobileDrawerOpen.value;
  const from = route.path;
  closeDrawer();
  if (fromDrawer) {
    await nextTick();
    await nextTick(); // Give keyboard focus back before any navigation guard opens a confirmation.
  }
  await router.push(to);
  if (fromDrawer && route.path !== from) {
    await nextTick();
    restoreAdminFocus(pageHeading.value);
  }
}

function toggleSide(e?: MouseEvent) {
  if (isMobile.value) {
    if (isDrawerOpen.value) closeDrawer();
    else openDrawer();
    return;
  }
  toggleSidebar();
  if (isSidebarRail.value) {
    suppressRailHover.value = true;
    (e?.currentTarget as HTMLElement | null)?.blur?.();
  } else {
    suppressRailHover.value = false;
  }
}

function toggleUserMenu() {
  userMenuOpen.value = !userMenuOpen.value;
}

async function openLogout() {
  userMenuOpen.value = false;
  if (mobileDrawerOpen.value) {
    closeDrawer();
    await nextTick();
    await nextTick();
  }
  confirmDialogOpen.value = true;
}

async function confirmLogout() {
  if (logoutBusy.value) return;
  logoutBusy.value = true;
  try { await logout(); } catch { /* auth.logout clears local credentials even if remote logout fails */ }
  finally { confirmDialogOpen.value = false; logoutBusy.value = false; await router.replace('/login'); }
}

const userMenuRef = ref<HTMLElement | null>(null);
const userTriggerRef = ref<HTMLElement | null>(null);

function handleClickOutside(e: MouseEvent) {
  if (
    userMenuOpen.value &&
    userMenuRef.value &&
    userTriggerRef.value &&
    !userMenuRef.value.contains(e.target as Node) &&
    !userTriggerRef.value.contains(e.target as Node)
  ) {
    userMenuOpen.value = false;
  }
}

onMounted(() => {
  document.addEventListener('click', handleClickOutside);
});

onUnmounted(() => {
  document.removeEventListener('click', handleClickOutside);
});
</script>
<template>
  <div
    class="pos-shell"
    :class="{
      'pos-shell--rail': !isMobile && isSidebarRail,
      'pos-shell--mobile': isMobile
    }"
  >
    <!-- Mobile Drawer Backdrop -->
    <div
      v-if="isMobile && isDrawerOpen"
      class="pos-backdrop"
      aria-hidden="true"
      @click="closeDrawer"
    />

    <!-- Sidebar / Mobile Drawer -->
    <aside
      id="pos-mobile-admin-navigation"
      ref="drawerPanel"
      class="pos-sidebar"
      :class="{
        'pos-sidebar--rail': !isMobile && isSidebarRail,
        'pos-sidebar--suppress-hover': !isMobile && isSidebarRail && suppressRailHover,
        'pos-sidebar--drawer-open': isMobile && isDrawerOpen
      }"
      aria-label="Điều hướng Admin DOP Mart"
      :role="mobileDrawerOpen ? 'dialog' : undefined"
      :aria-modal="mobileDrawerOpen || undefined"
      :aria-hidden="(isMobile && !isDrawerOpen) || undefined"
      :inert="isMobile && !isDrawerOpen"
      @keydown="onDrawerKeydown"
      @mouseleave="suppressRailHover = false"
    >
      <div class="pos-sidebar-head">
        <button
          type="button"
          class="pos-brand"
          aria-label="Đóng / mở menu trái"
          :aria-expanded="isMobile ? isDrawerOpen : !isSidebarRail"
          title="Đóng / mở menu"
          @click="toggleSide"
        >
          <span class="pos-brand-mark mono">D</span>
          <span class="pos-brand-text">
            <b>DOP Mart</b>
            <small class="mono">{{ terminalCode }}</small>
          </span>
          <span v-if="!isMobile" class="pos-brand-toggle mono" aria-hidden="true">{{ isSidebarRail ? '»' : '«' }}</span>
        </button>
        <button
          v-if="isMobile"
          ref="drawerCloseControl"
          type="button"
          class="pos-drawer-close mono"
          aria-label="Đóng menu"
          @click="closeDrawer"
        >
          ✕
        </button>
      </div>

      <nav ref="sidebarNav" class="pos-nav">
        <div v-for="item in navItems" :key="item.key" class="pos-nav-item">
          <button
            type="button"
            class="pos-nav-link"
            :class="{ active: route.path === item.to }"
            :aria-current="route.path === item.to ? 'page' : undefined"
            :aria-label="item.label"
            @click="navigateTo(item.to)"
          >
            <span class="pos-nav-icon" :class="`pos-nav-icon--${item.key}`">
              <PosNavIcon :route-key="item.key" />
            </span>
            <span class="nav-label">{{ item.label }}</span>
            <span
              v-if="item.badge !== undefined && Number(item.badge) > 0"
              class="nav-badge mono"
            >
              {{ item.badge }}
            </span>
          </button>
          <div
            v-if="!isMobile && !isSidebarRail && route.path === item.to && moduleActions.length"
            class="pos-module-nav"
            role="group"
            :aria-label="`Tác vụ: ${item.label}`"
          >
            <button
              v-for="action in moduleActions"
              :id="`pos-module-action-${action.id}`"
              :data-module-action-id="action.id"
              :key="action.id"
              type="button"
              class="pos-btn pos-btn--ghost pos-module-nav-action"
              :disabled="action.disabled"
              @click="action.onClick"
            >{{ action.label }}</button>
          </div>
        </div>
      </nav>

      <div class="pos-side-foot">
        <b>DOP Mart • Small Money, Big Happiness</b>
      </div>
      <div class="pos-user-wrap">
        <button
          type="button"
          class="pos-sidebar-user"
          :class="{ open: userMenuOpen }"
          aria-haspopup="menu"
          :aria-expanded="userMenuOpen"
          aria-label="Mở menu tài khoản"
          :title="cashierRole ? `${cashierName} · ${cashierRole}` : cashierName"
          @click="toggleUserMenu"
          ref="userTriggerRef"
        >
          <span class="pos-admin-avatar mono">{{ cashierName.charAt(0) }}</span>
          <span class="pos-admin-meta">
            <b>{{ cashierName }}</b>
            <span class="mono">{{ cashierRole }}</span>
          </span>
          <span class="pos-caret mono">▾</span>
        </button>

        <!-- User dropdown menu -->
        <div v-if="userMenuOpen" class="pos-user-menu" ref="userMenuRef" role="menu">
        <div class="pos-user-menu-header">
          <div class="pos-admin-avatar mono">{{ cashierName.charAt(0) }}</div>
          <div class="pos-user-info">
            <b>{{ cashierName }}</b>
            <span class="mono">{{ cashierRole }}</span>
          </div>
        </div>
        <div class="pos-user-menu-divider"></div>
        <button type="button" class="pos-user-menu-item pos-user-menu-item--danger" role="menuitem" @click="openLogout">
          <svg class="pos-user-menu-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
            <polyline points="16 17 21 12 16 7"></polyline>
            <line x1="21" y1="12" x2="9" y2="12"></line>
          </svg>
          <span class="pos-user-menu-label">Đăng xuất</span>
        </button>
        </div>
      </div>
    </aside>

    <!-- Main Area -->
    <div class="pos-main" :inert="mobileDrawerOpen">
      <header class="pos-topbar" :class="{ 'pos-topbar--notifications': $slots.notifications, 'pos-topbar--module-trigger': showModuleTrigger }">
        <div class="pos-topbar-left">
          <h1 ref="pageHeading" class="pos-page-title" tabindex="-1">{{ pageTitle }}</h1>
          <p v-if="pageSubtitle" class="pos-page-subtitle">{{ pageSubtitle }}</p>
        </div>
        <button
          v-if="showModuleTrigger"
          id="pos-module-actions-trigger"
          ref="moduleTrigger"
          type="button"
          class="pos-btn pos-btn--ghost pos-module-trigger"
          aria-haspopup="dialog"
          :aria-expanded="moduleSheetOpen"
          @click="openModuleSheet"
        >Tác vụ</button>
        <div v-if="searchPlaceholder" class="pos-topbar-center" :class="{ 'pos-topbar-center--inline-action': inlineListButton }">
          <div class="pos-search-box" :class="{ 'has-clear': searchClearable && searchValue }">
            <input
              ref="searchInputRef"
              type="text"
              class="pos-search"
              :aria-label="searchPlaceholder"
              :value="searchValue"
              :placeholder="searchPlaceholder"
              @input="$emit('update:searchValue', ($event.target as HTMLInputElement).value)"
            />
            <button v-if="searchClearable && searchValue" type="button" class="act-btn search-clear"
              :aria-label="searchClearLabel" @click="clearSearch">×</button>
            <span v-else class="pos-kbd mono">/</span>
          </div>
          <button
            v-if="inlineListButton"
            type="button"
            class="pos-btn pos-btn--ghost pos-shell-action pos-data-refresh"
            :class="inlineListButton.class"
            :disabled="inlineListButton.disabled"
            @click="inlineListButton.onClick"
          >{{ inlineListButton.label }}</button>
        </div>
        <div class="pos-topbar-right">
          <div v-if="!inlineListButton" class="pos-topbar-action-content">
            <!-- Dynamic header actions from pages -->
            <div v-if="hasHeaderActions" class="pos-header-actions" role="group" aria-label="Điều khiển dữ liệu">
              <!-- Period group (Dashboard, Orders) -->
              <div v-for="action in periodGroupActions" :key="action.periods.map(p => p.value).join('-')" class="pos-period-group">
                <button
                  v-for="period in action.periods"
                  :key="period.value"
                  type="button"
                  class="pos-period-btn"
                  :class="{ active: action.activeValue === period.value }" :aria-pressed="action.activeValue === period.value"
                  @click="action.onChange(period.value)"
                >
                  {{ period.label }}
                </button>
              </div>
              <!-- Filter/action chips -->
              <button
                v-for="action in chipActions"
                :key="action.label"
                type="button"
                class="pos-chip"
                :class="[
                  'pos-chip--' + (action.variant || 'filter'),
                  { 'pos-chip--active': action.active },
                  action.class
                ]"
                @click="action.onClick"
              >
                {{ action.label }}
              </button>
              <!-- Primary action buttons -->
              <button
                v-for="action in buttonActions"
                :key="action.label"
                type="button"
                class="pos-btn pos-shell-action"
                :class="[action.variant === 'primary' ? 'pos-action-primary pos-btn--primary' : 'pos-btn--ghost', action.class]" :disabled="action.disabled"
                @click="action.onClick"
              >
                {{ action.label }}
              </button>
            </div>
            <!-- Fallback to slot for backward compatibility -->
            <div v-else>
              <slot name="topbar-actions">
                <button type="button" class="pos-btn pos-action-primary pos-btn--primary" @click="emit('quickAction')">
                  + Tạo đơn POS
                </button>
              </slot>
            </div>
          </div>
          <slot name="notifications" />
        </div>
      </header>

      <main class="pos-content">
        <slot />
      </main>

      <!-- Mobile Bottom Navigation -->
      <nav v-if="isMobile" class="pos-bottom-nav" aria-label="Điều hướng nhanh di động">
        <button
          v-for="item in bottomNavItems"
          :key="item.key"
          type="button"
          class="pos-bnav-btn"
          :class="{ active: route.path === item.to }"
          :aria-current="route.path === item.to ? 'page' : undefined"
          @click="navigateTo(item.to)"
        >
          <span class="pos-bnav-icon">
            <PosNavIcon :route-key="item.key" />
            <span
              v-if="item.badge !== undefined && Number(item.badge) > 0"
              class="pos-bnav-badge mono"
            >
              {{ item.badge }}
            </span>
          </span>
          <span class="pos-bnav-label">{{ item.mobileLabel || item.label }}</span>
        </button>
        <button
          type="button"
          ref="drawerLauncher"
          class="pos-bnav-btn"
          :class="{ active: isMenuActive }"
          :aria-expanded="isDrawerOpen"
          aria-label="Mở menu điều hướng đầy đủ"
          aria-haspopup="dialog"
          aria-controls="pos-mobile-admin-navigation"
          @click="isDrawerOpen ? closeDrawer() : openDrawer()"
        >
          <span class="pos-bnav-icon">
            <PosNavIcon route-key="menu" />
            <span v-if="isSecondaryRouteActive && !isDrawerOpen" class="pos-bnav-dot" aria-hidden="true" />
          </span>
          <span class="pos-bnav-label">Menu</span>
        </button>
      </nav>
    </div>
  </div>

  <PosModalSheet v-model:is-open="moduleSheetOpen" :title="moduleSheetTitle" :footer-actions="false">
    <div class="pos-module-sheet-actions">
      <button
        v-for="action in moduleActions"
        :key="action.id"
        :data-module-action-id="action.id"
        type="button"
        class="pos-btn"
        :class="action.primary ? 'pos-btn--primary' : 'pos-btn--ghost'"
        :disabled="action.disabled"
        @click="selectModuleAction(action)"
      >{{ action.label }}</button>
    </div>
  </PosModalSheet>

  <!-- Logout confirmation dialog (PosModalSheet per design system) -->
  <PosModalSheet
    v-model:is-open="confirmDialogOpen" :busy="logoutBusy"
    title="Kết thúc phiên làm việc?"
    width="440px"
    tone="coral"
    @confirm="confirmLogout"
  >
    <template #body>
      <p class="pos-confirm-desc">Bạn có chắc chắn muốn đăng xuất khỏi hệ thống?</p>
    </template>
  </PosModalSheet>
</template>

<style scoped>
.pos-shell {
  display: grid;
  grid-template-columns: var(--sidebar-w) minmax(0, 1fr);
  min-height: 100vh;
  width: 100%;
  transition: grid-template-columns 0.2s ease;
}
.pos-shell--rail {
  grid-template-columns: var(--sidebar-rail-w) minmax(0, 1fr);
}
.pos-shell--mobile {
  grid-template-columns: minmax(0, 1fr);
}
.pos-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-backdrop);
  background: rgba(3, 5, 8, 0.78);
}
.pos-sidebar {
  background: rgba(11, 15, 21, 0.98);
  border-right: 1.5px dashed var(--line-bright);
  padding: 18px 12px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  position: sticky;
  position: relative;
  top: 0;
  height: 100vh;
  width: var(--sidebar-w);
  z-index: var(--z-sidebar);
  transition: opacity 0.2s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.2s ease;
  overflow: visible;
}
.pos-sidebar--rail {
  width: var(--sidebar-rail-w);
}
.pos-sidebar--rail:not(.pos-sidebar--suppress-hover):hover,
.pos-sidebar--rail:not(.pos-sidebar--suppress-hover):focus-within {
  position: fixed;
  left: 0;
  top: 0;
  width: var(--sidebar-w);
  box-shadow: 14px 0 36px rgba(0, 0, 0, 0.8);
}
.pos-sidebar--rail:not(:hover):not(:focus-within) .pos-brand-text,
.pos-sidebar--rail:not(:hover):not(:focus-within) .pos-brand-toggle,
.pos-sidebar--rail:not(:hover):not(:focus-within) .nav-label,
.pos-sidebar--rail:not(:hover):not(:focus-within) .nav-badge,
.pos-sidebar--rail:not(:hover):not(:focus-within) .pos-side-foot,
.pos-sidebar--rail:not(:hover):not(:focus-within) .pos-user-wrap,
.pos-sidebar--rail:not(:hover):not(:focus-within) .pos-sidebar-user,
.pos-sidebar--rail.pos-sidebar--suppress-hover .pos-brand-text,
.pos-sidebar--rail.pos-sidebar--suppress-hover .pos-brand-toggle,
.pos-sidebar--rail.pos-sidebar--suppress-hover .nav-label,
.pos-sidebar--rail.pos-sidebar--suppress-hover .nav-badge,
.pos-sidebar--rail.pos-sidebar--suppress-hover .pos-side-foot,
.pos-sidebar--rail.pos-sidebar--suppress-hover .pos-user-wrap,
.pos-sidebar--rail.pos-sidebar--suppress-hover .pos-sidebar-user {
  display: none;
}
.pos-sidebar--rail:not(:hover):not(:focus-within) .pos-brand,
.pos-sidebar--rail.pos-sidebar--suppress-hover .pos-brand {
  justify-content: center;
  padding: 6px 0 14px;
}
.pos-sidebar--rail:not(:hover):not(:focus-within) .pos-nav-link,
.pos-sidebar--rail.pos-sidebar--suppress-hover .pos-nav-link {
  justify-content: center;
  padding: 10px 0;
}
.pos-sidebar-head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.pos-drawer-close {
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  border-radius: 10px;
  border: 1.5px dashed var(--line-bright);
  background: var(--surface-pos);
  color: var(--text-ink);
  font-size: var(--fs-md);
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.pos-drawer-close:hover {
  border-color: var(--neon);
  color: var(--neon);
}
.pos-shell--mobile .pos-sidebar {
  position: fixed;
  left: 0;
  top: 0;
  bottom: 0;
  height: 100dvh;
  width: min(284px, 84vw);
  z-index: var(--z-overlay);
  transform: translateX(-104%);
  transition: transform 0.22s ease;
  padding: 14px 12px calc(16px + env(safe-area-inset-bottom, 0px));
  gap: 12px;
  overflow: hidden;
}
.pos-sidebar--drawer-open {
  transform: translateX(0) !important;
}
.pos-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--surface-pos);
  border: 1.5px dashed var(--line-crisp);
  width: 100%;
  min-width: 0;
  cursor: pointer;
  color: var(--text-ink);
  text-align: left;
  transition: border-color 0.14s ease, transform 0.12s ease;
}
.pos-brand:hover {
  border-color: var(--neon);
  transform: translateY(-1px);
}
.pos-brand-mark {
  width: 36px;
  height: 36px;
  border-radius: 8px;
  background: var(--neon-soft);
  border: 1.5px solid var(--neon);
  color: var(--neon);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-mono);
  font-weight: 800;
  font-size: var(--fs-lg);
  flex-shrink: 0;
}
.pos-brand-text {
  min-width: 0;
  flex: 1 1 auto;
}
.pos-brand-toggle {
  margin-left: auto;
  color: var(--text-dim);
  font-size: var(--fs-sm);
  font-weight: 800;
  line-height: 1;
  flex-shrink: 0;
}
.pos-brand:hover .pos-brand-toggle {
  color: var(--neon);
}
.pos-brand-text b {
  display: block;
  color: var(--text-ink);
  font-size: var(--fs-md);
  font-weight: 800;
  letter-spacing: -0.01em;
}
.pos-brand-text small {
  display: block;
  color: var(--neon);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  letter-spacing: 0.04em;
}
.pos-nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding-right: 2px;
  scrollbar-width: thin;
  scrollbar-color: var(--line-bright) transparent;
}
.pos-nav-item { min-width: 0; }
.pos-module-nav {
  margin: 4px 0 8px 22px;
  padding-inline-start: 10px;
  border-inline-start: 1px solid var(--line-bright);
  display: grid;
  gap: 4px;
}
.pos-module-nav-action {
  justify-content: flex-start;
  text-align: start;
  white-space: normal;
  min-width: 0;
}
.pos-module-trigger { flex: 0 0 auto; }
.pos-module-sheet-actions { display: grid; gap: 8px; }
.pos-module-sheet-actions .pos-btn { min-height: 44px; justify-content: flex-start; text-align: start; }
.pos-nav-link {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 11px;
  border-radius: 9px;
  border: 1.5px dashed transparent;
  background: transparent;
  color: var(--text-sub);
  font-family: var(--font-sans);
  font-size: var(--fs-sm);
  font-weight: 700;
  cursor: pointer;
  text-align: left;
  white-space: nowrap;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}
.pos-nav-link:hover {
  background: var(--surface-pos);
  color: var(--text-ink);
  border-color: var(--line-crisp);
}
.pos-nav-link.active {
  background: var(--surface-elev);
  color: var(--neon);
  border-style: solid;
  border-color: var(--line-neon-border);
  font-weight: 700;
}
.pos-nav-link.active .pos-nav-icon svg {
  color: var(--neon);
}
.pos-nav-icon {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}
.pos-nav-icon svg {
  width: 17px;
  height: 17px;
  flex-shrink: 0;
  color: var(--text-dim);
}
.pos-nav-link:hover .pos-nav-icon svg {
  color: var(--text-ink);
}
.nav-label {
  font-size: var(--fs-sm);
  font-weight: 600;
  font-family: var(--font-sans);
}
.nav-badge {
  margin-left: auto;
  padding: 1px 7px;
  border-radius: 5px;
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 800;
  background: var(--amber-soft);
  color: var(--amber);
  border: 1px solid var(--amber-border);
}
.pos-side-foot {
  margin-top: auto;
  padding: 14px 12px 12px;
  border-radius: 9px;
  background: var(--surface-pos);
  border: 1.5px dashed var(--line-crisp);
  font-size: var(--fs-xs);
  color: var(--text-dim);
  position: relative;
}
.pos-side-foot::before {
  content: "";
  position: absolute;
  top: -8px;
  left: 50%;
  transform: translateX(-50%);
  width: 70%;
  height: 3px;
  background: repeating-linear-gradient(
    90deg,
    var(--neon-soft) 0,
    var(--neon-soft) 2px,
    transparent 2px,
    transparent 4px
  );
  border-radius: 2px;
  opacity: 0.55;
  pointer-events: none;
}
.pos-side-foot b {
  display: block;
  color: var(--text-ink);
  margin-bottom: 2px;
}
.pos-logout-btn {
  width: 100%;
  padding: 8px 12px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--text-sub);
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  font-weight: 700;
  cursor: pointer;
  text-align: left;
  transition: background 0.14s ease, color 0.14s ease;
}
.pos-logout-btn:hover {
  background: var(--surface-pill);
  color: var(--coral);
}

/* Cashier profile moved to sidebar bottom (per design system) */
.pos-user-wrap {
  position: relative;
  width: 100%;
}

.pos-sidebar-user {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 11px;
  border-radius: 10px;
  background: var(--surface-elev);
  border: 1.5px dashed var(--line-bright);
  width: 100%;
  position: relative;
  cursor: pointer;
  z-index: 100;
  font-family: var(--font-sans);
  color: var(--text-ink);
  text-align: left;
  appearance: none;
  outline: none;
  transition: background-color 0.14s ease, border-color 0.14s ease;
}
.pos-sidebar-user:hover {
  background: var(--surface-pill);
  border-color: var(--line-neon);
}
.pos-sidebar-user:focus-visible {
  outline: 2px solid var(--neon);
  outline-offset: 2px;
}
.pos-sidebar-user.open {
  border-color: var(--neon);
}

.pos-admin-avatar {
  width: 30px;
  height: 30px;
  border-radius: 7px;
  background: var(--surface-pill);
  border: 1px solid var(--line-neon);
  color: var(--neon);
  font-family: var(--font-mono);
  font-weight: 800;
  font-size: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.pos-admin-meta {
  line-height: 1.25;
  min-width: 0;
}

.pos-admin-meta b {
  display: block;
  font-size: var(--fs-xs);
  font-weight: 800;
  color: var(--text-ink);
}

.pos-admin-meta span {
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  color: var(--text-dim);
}
.pos-sidebar-logout {
  margin-top: 8px;
  padding: 6px 10px;
  border-radius: 7px;
  border: 1.5px dashed var(--line-crisp);
  background: transparent;
  color: var(--text-sub);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  cursor: pointer;
  width: 100%;
  transition: background 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}
.pos-sidebar-logout:hover {
  background: var(--surface-pill);
  color: var(--coral);
  border-color: var(--line-coral);
}

.pos-user-menu-item:focus-visible {
  outline: 2px solid var(--neon);
  outline-offset: -2px;
  background: var(--surface-elev);
  color: var(--neon);
}

/* Sidebar user dropdown menu */
.pos-user-menu {
  position: absolute;
  bottom: 100%;
  left: 50%;
  transform: translatex(-50%) translatey(-8px);
  width: 200px;
  background: var(--surface-pos);
  border: 1.5px dashed var(--line-bright);
  border-radius: 10px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.6);
  z-index: 200;
  overflow: hidden;
  animation: posMenuFade 0.16s ease-out both;
}
.pos-caret {
  font-size: var(--fs-2xs);
  margin-left: 6px;
  opacity: 0.6;
  transition: transform 0.14s ease;
}
.pos-sidebar-user.open .pos-caret {
  transform: rotate(180deg);
}

@keyframes posMenuFade {
  from { opacity: 0; transform: translatex(-50%) translatey(-2px); }
  to   { opacity: 1; transform: translatex(-50%) translatey(-8px); }
}
.pos-user-menu-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-bottom: 1px dashed var(--line-crisp);
}
.pos-user-menu-header .pos-admin-avatar {
  width: 32px;
  height: 32px;
  border-radius: 7px;
  background: var(--neon-soft);
  border: 1.5px solid var(--neon);
  color: var(--neon);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-mono);
  font-weight: 800;
  font-size: var(--fs-xs);
  flex-shrink: 0;
}
.pos-user-info {
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.pos-user-info b {
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--text-ink);
}
.pos-user-info span {
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 600;
  color: var(--text-dim);
}
.pos-user-menu-divider {
  height: 1px;
  background: var(--line-crisp);
  margin: 4px 0;
}
.pos-user-menu-item {
  width: 100%;
  padding: 10px 14px;
  border: none;
  background: transparent;
  color: var(--text-sub);
  font-family: var(--font-sans);
  font-size: var(--fs-sm);
  font-weight: 600;
  cursor: pointer;
  text-align: left;
  display: flex;
  align-items: center;
  gap: 10px;
  transition: background 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}
.pos-user-menu-item:hover {
  background: var(--surface-elev);
  color: var(--neon);
}
.pos-user-menu-item:disabled { opacity: .45; cursor: not-allowed; }
.pos-user-menu-item:disabled:hover { background: transparent; color: var(--text-sub); }
.pos-user-menu-item--danger:hover {
  color: var(--coral);
}
.pos-user-menu-icon {
  width: 16px;
  height: 16px;
  stroke-width: 2;
  flex-shrink: 0;
  opacity: 0.7;
}
.pos-user-menu-badge {
  margin-left: auto;
  padding: 1px 6px;
  border-radius: 4px;
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  background: var(--amber-soft);
  color: var(--amber);
  border: 1px solid var(--amber-border);
}

.pos-main {
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.pos-topbar {
  position: sticky;
  top: 0;
  z-index: var(--z-topbar);
  flex-shrink: 0;
  background: rgba(11, 15, 21, 0.96);
  border-bottom: 1.5px solid var(--line-crisp);
  padding: 10px 22px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: nowrap;
}
.pos-topbar-left {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 0 1 auto;
}
.pos-page-title {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--fs-lg);
  font-weight: 800;
  color: var(--text-ink);
  letter-spacing: -0.01em;
  line-height: 1.25;
}
.pos-page-subtitle {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-dim);
  line-height: 1.35;
}
.pos-topbar-center {
  flex: 1 1 260px;
  max-width: 520px;
  min-width: 180px;
  display: flex;
  justify-content: center;
}
.pos-search-box {
  position: relative;
  width: 100%;
}
.pos-search {
  width: 100%;
  background: var(--surface-pos);
  border: 1.5px solid var(--line-crisp);
  border-radius: 8px;
  padding: 8px 34px 8px 12px;
  color: var(--text-ink);
  font-family: var(--font-sans);
  font-size: var(--fs-sm);
  outline: none;
}
.pos-search:focus {
  border-color: var(--neon);
}
.pos-kbd {
  position: absolute;
  right: 9px;
  top: 50%;
  transform: translateY(-50%);
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--surface-pill);
  border: 1px solid var(--line-bright);
  font-size: var(--fs-2xs);
  color: var(--text-sub);
}
.pos-topbar-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  min-width: 0;
}
.pos-topbar-action-content { min-width: 0; }
.pos-topbar--notifications .pos-topbar-right {
  margin-inline-start: auto;
  flex-wrap: nowrap;
}
.pos-action-primary {
  padding: 8px 13px;
  border-radius: 8px;
  border: 1.5px solid var(--neon);
  background: var(--neon);
  color: #07110A;
  font-family: var(--font-sans);
  font-size: var(--fs-xs);
  font-weight: 800;
  cursor: pointer;
}

/* Header filter/action chips (Orders page) */
.pos-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
}

/* Period group container — single dashed border wrapping all buttons (image 2) */
.pos-period-group {
  display: inline-flex;
  background: var(--surface-pos);
  border: 1.5px dashed var(--line-bright);
  border-radius: 9px;
  padding: 3px;
  gap: 3px;
}

.pos-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-radius: 7px;
  border: 1.5px solid var(--line-crisp);
  background: transparent;
  color: var(--text-sub);
  font-family: var(--font-sans);
  font-size: var(--fs-xs);
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}
.pos-chip:hover {
  background: var(--surface-pill);
  color: var(--text-ink);
  border-color: var(--line-bright);
}
.pos-chip--filter.pos-chip--active,
.pos-chip--action {
  background: var(--neon);
  color: #07100A;
  border-style: solid;
  border-color: var(--neon);
  font-weight: 800;
}
.pos-chip--action:hover {
  background: #6ee79b;
  border-color: #6ee79b;
}
.pos-content {
  padding: 18px 22px 24px;
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
  overflow: hidden;
}
.pos-shell--mobile .pos-content {
  padding: 12px 14px 0;
  overflow: hidden;
}
.pos-bottom-nav {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: var(--z-bottom-nav);
  min-height: var(--bottom-nav-h);
  padding: 6px 8px calc(6px + env(safe-area-inset-bottom, 0px));
  background: rgba(10, 14, 20, 0.94);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border-top: 1.5px dashed var(--line-neon-border);
  box-shadow: 0 -10px 28px rgba(0, 0, 0, 0.52);
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  align-items: stretch;
  gap: 4px;
}
.pos-bnav-btn {
  position: relative;
  min-width: 0;
  min-height: 50px;
  padding: 6px 3px 5px;
  border-radius: 10px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-dim);
  font-family: var(--font-sans);
  font-weight: 700;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, transform 0.1s ease;
}
.pos-bnav-btn:hover {
  color: var(--text-sub);
  background: rgba(255, 255, 255, 0.03);
}
.pos-bnav-btn:active {
  transform: scale(0.96);
}
.pos-bnav-btn:focus-visible {
  outline: 2px solid var(--sky);
  outline-offset: -2px;
}
.pos-bnav-btn.active {
  color: var(--neon);
  border-color: var(--line-neon);
  background: linear-gradient(180deg, rgba(74, 222, 128, 0.16) 0%, rgba(74, 222, 128, 0.05) 100%);
}
.pos-bnav-btn.active::before {
  content: "";
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 22px;
  height: 2.5px;
  border-radius: 0 0 3px 3px;
  background: var(--neon);
  box-shadow: 0 0 8px var(--neon);
}
.pos-bnav-icon {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  flex-shrink: 0;
}
.pos-bnav-icon svg {
  width: 18px;
  height: 18px;
  transition: transform 0.15s ease;
}
.pos-bnav-btn.active .pos-bnav-icon svg {
  stroke-width: 2.35;
  transform: translateY(-0.5px);
}
.pos-bnav-label {
  display: block;
  max-width: 100%;
  font-size: 10.5px;
  line-height: 1.15;
  letter-spacing: -0.01em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.pos-bnav-btn.active .pos-bnav-label {
  font-weight: 800;
}
.pos-bnav-dot {
  position: absolute;
  top: -1px;
  right: -3px;
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--neon);
  box-shadow: 0 0 6px var(--neon);
}
.pos-bnav-badge {
  position: absolute;
  top: -4px;
  right: -9px;
  min-width: 15px;
  height: 15px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--amber);
  color: #17130a;
  font-size: 9px;
  font-weight: 800;
  line-height: 15px;
  text-align: center;
}

/* Shared admin shell alignment + responsive safeguards */
.pos-shell, .pos-main, .pos-content, .pos-topbar,
.pos-topbar-left, .pos-topbar-center, .pos-topbar-right {
  min-width: 0;
  box-sizing: border-box;
}
.pos-main {
  /* Expanding the rail fixes the sidebar in place; the work area keeps its grid column. */
  grid-column: 2;
  grid-row: 1;
  width: 100%;
  max-width: 100%;
  height: 100dvh;
  min-height: 0;
  overflow: hidden;
}
.pos-shell {
  height: 100dvh;
  min-height: 100dvh;
  overflow: hidden;
}
.pos-topbar { min-height: 68px; padding: 12px 24px; align-items: center; }
.pos-content { width: 100%; min-width: 0; padding: 20px 24px 24px; gap: 16px; }
.pos-content :deep(.pos-route-frame) {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  scrollbar-width: auto;
  scrollbar-color: var(--line-bright) var(--bg-pos);
}
.pos-content :deep(.pos-route-frame::-webkit-scrollbar) { width: 10px; }
.pos-content :deep(.pos-route-frame::-webkit-scrollbar-track) { background: var(--bg-pos); }
.pos-content :deep(.pos-route-frame::-webkit-scrollbar-thumb) {
  background: var(--line-bright);
  border: 2px solid var(--bg-pos);
  border-radius: 8px;
}

.pos-period-group {
  display: inline-flex;
  background: var(--surface-pos);
  border: 1.5px dashed var(--line-bright);
  border-radius: 9px;
  padding: 3px;
  gap: 3px;
  max-width: 100%;
}
.pos-period-btn {
  border: none;
  background: transparent;
  color: var(--text-sub);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  padding: 6px 11px;
  border-radius: 6px;
  cursor: pointer;
  white-space: nowrap;
  min-height: 32px;
}
.pos-period-btn.active {
  background: var(--neon);
  color: #07100A;
  font-weight: 800;
}
.pos-header-actions {
  flex-wrap: wrap;
  justify-content: flex-end;
  min-width: 0;
}
.pos-shell-action {
  padding: 8px 13px;
  border-radius: 8px;
  border: 1.5px solid var(--line-bright);
  background: var(--surface-elev);
  color: var(--text-ink);
  font-family: var(--font-sans);
  font-size: var(--fs-xs);
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease, opacity 0.14s ease;
  white-space: nowrap;
}
.pos-shell-action:disabled { opacity: .5; cursor: not-allowed; }
.pos-shell-action.pos-action-primary {
  background: var(--neon);
  border-color: var(--neon);
  color: #07110A;
  font-weight: 800;
}
.pos-shell-action:not(:disabled):hover { border-color: var(--neon); }

@media (max-width: 1320px) {
  .pos-topbar {
    flex-wrap: wrap;
    padding-inline: 18px;
    gap: 10px 14px;
  }
  .pos-topbar-center {
    flex: 1 1 220px;
  }
  .pos-content {
    padding-inline: 18px;
  }
}
@media (max-width: 860px) {
  .pos-shell--mobile .pos-main { grid-column: 1; }
  .pos-shell--mobile,
  .pos-shell--mobile .pos-main {
    height: 100dvh;
    overflow-y: auto;
    overflow-x: hidden;
    -webkit-overflow-scrolling: touch;
  }
  .pos-topbar {
    position: static;
    flex-wrap: wrap;
    align-items: flex-start;
    padding: 10px 14px;
    gap: 8px 10px;
  }
  .pos-topbar-left { flex: 1 1 100%; }
  .pos-topbar--notifications .pos-topbar-left,
  .pos-topbar--module-trigger .pos-topbar-left { flex: 1 1 0; }
  .pos-topbar--module-trigger .pos-module-trigger { order: 1; min-height: 44px; }
  .pos-topbar--module-trigger:not(.pos-topbar--notifications) .pos-topbar-action-content { flex: 1 1 100%; }
  .pos-page-title, .pos-page-subtitle { white-space: normal; }
  .pos-topbar-center { flex: 1 1 100%; max-width: none; order: 2; }
  .pos-topbar-center--inline-action { display: flex; align-items: center; gap: 8px; }
  .pos-topbar-center--inline-action .pos-search-box { flex: 1 1 0; min-width: 0; }
  .pos-data-refresh { min-height: 44px; flex: 0 0 auto; }
  .pos-topbar .pos-kbd { display: none; }
  .pos-topbar .pos-search {
    min-height: 44px;
    font-size: 16px;
    padding: 8px 12px;
  }
  .pos-topbar-right { flex: 1 1 100%; order: 3; }
  .pos-topbar-right:empty { display: none; }
  .pos-topbar--notifications .pos-topbar-right { display: contents; }
  .pos-topbar--notifications .pos-topbar-action-content { flex: 1 1 100%; order: 3; }
  .pos-header-actions { width: 100%; justify-content: flex-start; }
  .pos-shell--mobile .pos-nav-link { min-height: 44px; }
  .pos-shell--mobile .pos-user-menu {
    left: 0;
    right: 0;
    width: 100%;
    transform: translateY(-8px);
  }
  .pos-shell--mobile .pos-content {
    overflow: visible;
    flex: 0 0 auto;
    padding: 12px 14px calc(var(--bottom-nav-h) + env(safe-area-inset-bottom, 0px) + 20px);
  }
  .pos-shell--mobile .pos-content :deep(.pos-route-frame) {
    overflow: visible;
    flex: 0 0 auto;
    padding-bottom: 0;
    overscroll-behavior-y: auto;
  }
}
@media (max-width: 640px) {
  .pos-chip {
    min-height: 44px;
  }
  .pos-header-actions { flex-direction: row; justify-content: flex-start; gap: 8px; }
  .pos-header-actions > .pos-shell-action { width: auto; min-height: 44px; flex: 1 1 auto; }
  .pos-period-group { max-width: 100%; overflow-x: auto; scrollbar-width: none; }
  .pos-period-group::-webkit-scrollbar { display: none; }
  .pos-period-btn { min-height: 44px; }
  .pos-shell-action { min-height: 44px; }
}
@media (max-width: 560px) {
  .pos-topbar { padding: 10px 12px; }
  .pos-page-title { font-size: var(--fs-md); line-height: 1.3; }
  .pos-page-subtitle { font-size: var(--fs-2xs); line-height: 1.45; }
  .pos-shell--mobile .pos-content {
    padding: 10px 12px calc(var(--bottom-nav-h) + env(safe-area-inset-bottom, 0px) + 20px);
  }
  .pos-bottom-nav { padding: 6px 6px calc(6px + env(safe-area-inset-bottom, 0px)); gap: 3px; }
  .pos-bnav-label { font-size: 10px; }
}
/* Clear stays next to the search field without consuming a second toolbar row. */
.pos-search-box.has-clear .pos-search { padding-inline-end: 42px; }
.search-clear {
  position: absolute;
  inset-inline-end: 4px;
  top: 50%;
  transform: translateY(-50%);
  width: 34px;
  min-height: 34px;
  padding: 0;
  font-size: 18px;
}
@media (max-width: 860px) {
  .pos-search-box.has-clear .pos-search { padding-inline-end: 49px; }
  .search-clear { inset-inline-end: 1px; width: 44px; min-height: 44px; }
}
</style>
