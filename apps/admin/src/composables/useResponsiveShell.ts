import { ref, onMounted, onUnmounted } from 'vue';

export function useResponsiveShell() {
  const isMobile = ref<boolean>(typeof window !== 'undefined' ? window.innerWidth <= 860 : false);
  const isAutoRail = ref<boolean>(
    typeof window !== 'undefined' ? window.innerWidth > 860 && window.innerWidth < 1260 : false
  );
  const isCollapsedManual = ref<boolean>(false);
  const isDrawerOpen = ref<boolean>(false);

  function syncLayout() {
    if (typeof window === 'undefined') return;
    const w = window.innerWidth;
    isMobile.value = w <= 860;
    if (!isMobile.value) {
      isDrawerOpen.value = false;
      isAutoRail.value = !isCollapsedManual.value && w < 1260;
    } else {
      isAutoRail.value = false;
    }
  }

  function openDrawer() {
    isDrawerOpen.value = true;
  }

  function closeDrawer() {
    isDrawerOpen.value = false;
  }

  function toggleSidebar() {
    if (isMobile.value) {
      isDrawerOpen.value = !isDrawerOpen.value;
      return;
    }
    isCollapsedManual.value = !isCollapsedManual.value;
    syncLayout();
  }

  onMounted(() => {
    syncLayout();
    window.addEventListener('resize', syncLayout);
  });

  onUnmounted(() => {
    window.removeEventListener('resize', syncLayout);
  });

  return {
    isMobile,
    isAutoRail,
    isCollapsedManual,
    isDrawerOpen,
    openDrawer,
    closeDrawer,
    toggleSidebar
  };
}
