import { computed, ref, provide, inject, onMounted, onBeforeUnmount, watch, type Ref } from 'vue';
import { useRoute } from 'vue-router';

export interface HeaderAction {
  type: 'chip' | 'button';
  label: string;
  variant?: 'filter' | 'action' | 'primary';
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  class?: string;
}

export interface ModuleAction {
  type: 'module';
  id: string;
  label: string;
  primary?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

export interface PeriodGroupAction {
  type: 'period-group';
  label?: string;
  periods: { label: string; value: string }[];
  activeValue: string;
  onChange: (value: string) => void;
}

export type HeaderActionItem = HeaderAction | PeriodGroupAction | ModuleAction;
const key = Symbol('headerActions');
type Root = { current: Ref<{ path: string; actions: HeaderActionItem[] } | null>; owner: symbol | null };

export function provideHeaderRoot() {
  const root: Root = { current: ref(null), owner: null };
  provide(key, root);
}

export function provideHeaderActions(initialActions: HeaderActionItem[] = []) {
  const root = inject<Root | null>(key, null);
  // The page owns its own callbacks; never expose them during another route's render.
  const path = useRoute().path;
  const owner = Symbol();
  const actions = ref(initialActions);
  const sync = () => {
    if (root?.owner === owner) root.current.value = { path, actions: actions.value };
  };
  onMounted(() => {
    if (root) { root.owner = owner; sync(); }
  });
  watch(actions, sync, { flush: 'sync' });
  const clearActions = () => {
    actions.value = [];
    if (root?.owner === owner) { root.owner = null; root.current.value = null; }
  };
  onBeforeUnmount(clearActions);
  return { actions, setActions: (a: HeaderActionItem[]) => { actions.value = a; }, clearActions };
}

export function useHeaderActions() {
  const route = useRoute();
  const root = inject<Root | null>(key, null);
  const actions = computed(() => {
    const current = root?.current.value;
    return current?.path === route.path ? current.actions : [];
  });
  return { actions };
}

/** Focus the current page's module entry after returning from a full-page task. */
export function moduleActionTrigger(id: string): HTMLElement | null {
  return document.getElementById(`pos-module-action-${id}`) ??
    document.getElementById('pos-module-actions-trigger');
}

/** Keep the action identity when the active layout replaces its original DOM node. */
export function captureAdminFocusFallback(
  trigger: HTMLElement | null,
  pageFallback?: () => HTMLElement | null | undefined,
) {
  const moduleId = trigger?.dataset.moduleActionId;
  const rowKey = trigger?.dataset.adminRowFocus;
  if (!moduleId && !rowKey) return pageFallback;

  const path = window.location.pathname;
  return () => {
    if (window.location.pathname !== path) return null;
    const next = rowKey
      ? Array.from(document.querySelectorAll<HTMLElement>('[data-admin-row-focus]'))
        .find(node => node.dataset.adminRowFocus === rowKey && canRestoreAdminFocus(node))
      : moduleId ? moduleActionTrigger(moduleId) : null;
    if (canRestoreAdminFocus(next)) return next;
    return pageFallback?.() ?? document.querySelector<HTMLElement>('.pos-topbar .pos-page-title');
  };
}

/** A click on a row background has no native focus target; use its corresponding action button. */
export function focusAdminRowAction(event: MouseEvent, key: string) {
  const row = event.currentTarget;
  if (!(row instanceof HTMLElement)) return;
  const action = Array.from(row.querySelectorAll<HTMLElement>('[data-admin-row-focus]'))
    .find(node => node.dataset.adminRowFocus === key && canRestoreAdminFocus(node));
  action?.focus({ preventScroll: true });
}

export function canRestoreAdminFocus(target: HTMLElement | null | undefined): target is HTMLElement {
  return !!target?.isConnected && target !== document.body && !target.closest('[inert], [hidden]') &&
    !target.matches(':disabled') && target.getClientRects().length > 0 &&
    getComputedStyle(target).visibility === 'visible';
}

export function restoreAdminFocus(
  original: HTMLElement | null,
  fallback?: () => HTMLElement | null | undefined,
) {
  const target = canRestoreAdminFocus(original) ? original : fallback?.();
  if (!canRestoreAdminFocus(target)) return;
  // A still-open parent modal can restore to one of its own controls, but a
  // different modal must not lose focus to content outside it.
  const activeDialog = document.activeElement?.closest('[aria-modal="true"]');
  if (activeDialog && !activeDialog.contains(target) &&
      !activeDialog.closest('[inert], [aria-hidden="true"]')) return;
  target.focus({ preventScroll: true });
  if (target !== original && target.dataset.adminRowFocus && document.activeElement === target) {
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}
