import { ref, onMounted, onUnmounted } from 'vue';

type LayoutBand = 'mobile' | 'compact' | 'wide';

function getBand(width: number): LayoutBand {
  if (width <= 860) return 'mobile';
  if (width < 1260) return 'compact';
  return 'wide';
}

export function useResponsiveShell() {
  const initialWidth = typeof window !== 'undefined' ? window.innerWidth : 1440;
  let lastBand: LayoutBand = getBand(initialWidth);

  const isMobile = ref<boolean>(lastBand === 'mobile');
  const isSidebarRail = ref<boolean>(lastBand === 'compact');
  const isDrawerOpen = ref<boolean>(false);

  function syncLayout() {
    if (typeof window === 'undefined') return;
    const nextBand = getBand(window.innerWidth);
    isMobile.value = nextBand === 'mobile';

    if (nextBand === 'mobile') {
      isSidebarRail.value = false;
    } else {
      isDrawerOpen.value = false;
      if (nextBand !== lastBand) {
        isSidebarRail.value = nextBand === 'compact';
      }
    }
    lastBand = nextBand;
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
    isSidebarRail.value = !isSidebarRail.value;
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
    isSidebarRail,
    isDrawerOpen,
    openDrawer,
    closeDrawer,
    toggleSidebar,
  };
}
