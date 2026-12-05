import { ref, type Ref, provide, inject, computed, type ComputedRef } from 'vue';

export interface HeaderAction {
  type: 'chip' | 'button' | 'period-group';
  label: string;
  variant?: 'filter' | 'action' | 'primary';
  active?: boolean;
  onClick: () => void;
  class?: string;
}

export interface PeriodGroupAction {
  type: 'period-group';
  periods: { label: string; value: string }[];
  activeValue: string;
  onChange: (value: string | 'today' | 'week' | 'month') => void;
}

export type HeaderActionItem = HeaderAction | PeriodGroupAction;

const headerActionsKey = Symbol('headerActions');

export function provideHeaderActions(initialActions: HeaderActionItem[] = []) {
  const actions = ref<HeaderActionItem[]>(initialActions);
  
  provide(headerActionsKey, {
    actions,
    setActions: (newActions: HeaderActionItem[]) => {
      actions.value = newActions;
    },
    clearActions: () => {
      actions.value = [];
    }
  });
  
  return {
    actions,
    setActions: (newActions: HeaderActionItem[]) => {
      actions.value = newActions;
    },
    clearActions: () => {
      actions.value = [];
    }
  };
}

export function useHeaderActions() {
  const context = inject(headerActionsKey, null);
  
  if (!context) {
    const emptyActions = ref<HeaderActionItem[]>([]);
    return {
      actions: computed(() => emptyActions.value),
      setActions: () => {},
      clearActions: () => {}
    };
  }
  
  return context;
}