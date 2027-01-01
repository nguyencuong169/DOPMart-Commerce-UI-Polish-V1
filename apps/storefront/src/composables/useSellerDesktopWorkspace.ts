import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { sellerSections, type useSellerConsole } from './useSellerConsole';

type Console = Pick<ReturnType<typeof useSellerConsole>,
  'tab' | 'data' | 'canOperate' | 'loading' | 'saving' | 'discardAction' |
  'needsRefresh' | 'productDraft' | 'stockProduct' | 'selectSection' | 'editProduct' | 'editStock' | 'saveStock'>;

/** Shared behavior only. Each storefront owns its editor markup, buttons and stylesheet. */
export function useSellerDesktopWorkspace(console: Console, options: {
  preferenceKey: () => string | null;
  hasOrderLink: () => boolean;
  reloadButtonId: string;
  commonEditor?: boolean;
}) {
  const media = window.matchMedia('(min-width: 1024px)');
  const desktop = ref(media.matches);
  const measure = () => { desktop.value = media.matches; };
  let mounted = true;
  onMounted(() => media.addEventListener('change', measure));
  onBeforeUnmount(() => { mounted = false; media.removeEventListener('change', measure); });

  const { tab, data, canOperate, loading, saving, discardAction, needsRefresh,
    productDraft, stockProduct, selectSection, editProduct, editStock } = console;
  let initialTabResolved = false;
  watch([loading, canOperate, data], ([busy, operating, view]) => {
    if (busy || !view || initialTabResolved) return;
    initialTabResolved = true;
    if (!desktop.value || !operating || options.hasOrderLink() || tab.value !== 'profile') return;
    let preferred: string | null = null;
    try {
      const key = options.preferenceKey();
      if (key) preferred = localStorage.getItem(key);
    } catch { /* Optional display preference. */ }
    selectSection(sellerSections.find(section => section.id === preferred)?.id ?? 'products');
  }, { flush: 'post' });
  watch(tab, section => {
    if (!desktop.value || !canOperate.value || options.hasOrderLink()) return;
    try {
      const key = options.preferenceKey();
      if (key) localStorage.setItem(key, section);
    } catch { /* Optional display preference. */ }
  });

  const editorActive = computed(() => Boolean(productDraft.value || stockProduct.value));
  const editorSurface = ref<HTMLElement | null>(null);
  const desktopEditor = computed(() => desktop.value && editorActive.value);
  let returnFocus: HTMLElement | null = null;

  function rememberTrigger() {
    const trigger = document.activeElement;
    returnFocus = trigger instanceof HTMLElement
      ? (trigger.closest('.seller-action-pop')?.closest('details')?.querySelector('summary') ?? trigger)
      : null;
  }
  function openProduct(row?: Parameters<typeof editProduct>[0]) {
    rememberTrigger();
    editProduct(row);
  }
  function openStock(row: Parameters<typeof editStock>[0]) {
    rememberTrigger();
    editStock(row);
  }
  function submitStock() {
    return console.saveStock({ restoreFilterFocus: !desktopEditor.value });
  }
  watch(editorSurface, surface => {
    if (!options.commonEditor && surface instanceof HTMLDialogElement && !surface.open) surface.showModal();
  }, { flush: 'post' });
  const commonEditorClosed=ref(false);
  watch(editorActive,active=>{if(active)commonEditorClosed.value=false;},{flush:'sync'});
  function editorClosed(){commonEditorClosed.value=true;}
  watch([editorActive, saving, loading, discardAction, commonEditorClosed], async ([active, writing, busy, confirming, closed]) => {
    if (active || writing || busy || confirming || !returnFocus || (options.commonEditor && desktop.value && !closed)) return;
    const trigger = returnFocus;
    returnFocus = null;
    // Wait for both the editor and the discard prompt to leave the top layer.
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    if (!mounted || !desktop.value || tab.value !== 'products' || editorActive.value || discardAction.value) return;
    const visible = trigger !== document.body && trigger.isConnected && trigger.getClientRects().length
      && !trigger.matches(':disabled,[aria-disabled="true"]');
    const fallback = document.getElementById(needsRefresh.value ? options.reloadButtonId : 'seller-stock-filter')
      ?? document.querySelector<HTMLElement>('.seller-product-toolbar .seller-primary');
    // If the updated row leaves the filter, scroll the fallback into view.
    if (visible && !needsRefresh.value) trigger.focus({ preventScroll: true });
    else fallback?.focus();
  }, { flush: 'post' });

  return { desktop, editorActive, editorSurface, desktopEditor, openProduct, openStock, submitStock, editorClosed };
}
